import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, copyFileSync, mkdtempSync, mkdirSync, rmSync, readdirSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { searches, decide, parse } from './cases.mjs';
import { withServer } from './mcp.mjs';

const record = process.argv.includes('--record');
const work = mkdtempSync(join(tmpdir(), 'last-service-'));
const target = record ? 'evidence' : join(work, 'fresh');
const read = file => readFileSync(file,'utf8');
const json = file => JSON.parse(read(file));
const write = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
const cli = (pkg, ...args) => JSON.parse(execFileSync(process.execPath,
  ['node_modules/@knolo/' + pkg + '/bin/knolo' + (pkg === 'box' ? '-box' : '') + '.mjs', ...args],
  {encoding:'utf8', timeout:15000, stdio:['ignore','pipe','pipe']}));
const receipt = (...args) => cli('cli','receipt',...args);
const sha = value => createHash('sha256').update(value).digest('hex');
const cases = Object.values(searches).flatMap(([, ids]) => ids);
const bundle = (path, key) => join(path, key + '.json');

function build() {
  // Copy the named regular files only. No home folders or inherited scopes.
  const cards = join(work, 'cards');
  mkdirSync(cards);
  assert.deepEqual(readdirSync('cards').sort(), cases.map(id => id + '.md').sort());
  for (const id of cases) {
    const file = join('cards',id + '.md');
    assert.ok(lstatSync(file).isFile());
    copyFileSync(file, join(work,file));
  }
  const config = join(work,'box.json'), output = join(work,'box');
  write(config, { output, grokHome:work, agentId:'box', autoRebuild:false,
    scopes:{ skills:{roots:[]}, memory:{roots:[]}, transcripts:{roots:[]}, files:{roots:[cards]} } });
  const [status] = cli('box','build','--config',config);
  assert.ok(status.pinMatches && !status.stale);
  const report = cli('box','export','--config',config,'--scope','files','--out',join(work,'export'),'--license','Apache-2.0');
  assert.ok(report.ok && !report.findings.length && report.images.length === 1);
  const { sha256, stateRoot, chunks, path } = report.images[0];
  assert.equal(chunks, cases.length);
  assert.equal(sha(readFileSync(path)), sha256);
  assert.equal(status.stateRoot,stateRoot);
  const pin = {sha256, stateRoot};
  if (record) {
    mkdirSync('evidence',{recursive:true});
    copyFileSync(path,'evidence/files.v5');
    copyFileSync(join(output,'policy.json'),'evidence/policy.json');
    write('evidence/pin.json',pin);
  }
  assert.deepEqual(pin,json('evidence/pin.json'));
  assert.deepEqual(json(join(output,'policy.json')),json('evidence/policy.json'));
  assert.ok(readFileSync(path).equals(readFileSync('evidence/files.v5')), 'Pack changed');
  return pin;
}

function check(path, key, image, hit, ids) {
  const file = bundle(path,key), b = json(file);
  const verify = receipt('verify',file,'--pack',image);
  const cite = receipt('cite',file,'--pack',image);
  assert.ok(verify.ok && verify.redactedCaller && verify.decision === 'allow');
  assert.equal(cite.bundleSha256,'sha256-' + sha(readFileSync(file)));
  assert.deepEqual(cite.pack, b.pack);
  assert.equal(b.receipt.query,searches[key][0]);
  assert.equal(b.receipt.queryResult.planRoot,hit.planRoot);
  assert.equal(b.receipt.queryResult.resultRoot,hit.resultRoot);
  assert.deepEqual(b.receipt.queryResult.hits.map(h => h.objectId), ids);
  return {verify,cite};
}

async function replay(pin) {
  const dir = join(work,'receiver');
  mkdirSync(dir);
  mkdirSync(target,{recursive:true});
  const config = join(dir,'mcp.json'), image = join(dir,'files.v5'), policyPath = join(dir,'policy.json');
  copyFileSync('evidence/files.v5', image);
  copyFileSync('evidence/policy.json', policyPath);
  write(config, { agentId:'box', auditDir:join(dir,'audit'), mounts:[
    { id:'files',path:image, ...pin, policyPath, agents:['box'], principal:'box:reader' }
  ] });
  const report = {};
  await withServer(config,async call => {
    const {results:[r]} = await call('knolo_verify');
    assert.ok(r.valid && r.stateRoot === pin.stateRoot && r.byteSha256 === pin.sha256);
    for (const [key,[query,expected]] of Object.entries(searches)) {
      const {hits,receipts:[hit]} = await call('knolo_search',{query,limit:cases.length});
      assert.equal(hit.match,'all');
      assert.equal(hits.length,expected.length);
      const rows = [];
      for (const {imageId,objectId,stateRoot} of hits) {
        assert.equal(stateRoot,pin.stateRoot);
        const obj = await call('knolo_get',{ imageId,objectId,stateRoot });
        assert.equal(obj.objectId,objectId);
        const id = /^source: cards\/([a-z]+)\.md\r?\n/.exec(obj.content)?.[1];
        assert.ok(expected.includes(id));
        const body = obj.content.slice(obj.content.indexOf('\n\n') + 2);
        assert.equal(body,read('cards/' + id + '.md').trim());
        rows.push({ id, input:parse(body) });
      }
      assert.deepEqual(rows.map(x=>x.id).sort(),[...expected].sort());
      const file = bundle(target,key);
      receipt('export',hit.receiptId,'--config',config,'--out',file,'--redact');
      const ids = hits.map(h => h.objectId);
      const current = check(target,key,image,hit,ids);
      const saved = record ? current : check('evidence',key,image,hit,ids);
      const decisions = rows.map(row => decide(key,rows,row.input.departure.date));
      assert.ok(decisions.every(r => r.id && r.reason !== 'input'));
      if (key === 'quay') {
        assert.equal(decide(key,rows).reason,'identify-departure');
        assert.equal(decide(key,rows,'20261031').status,'no');
        assert.equal(decide(key,rows,'20261101').status,'yes');
      }
      report[key] = {...saved, decisions};
      console.log(query,'→',decisions.map(r => r.id + ' ' + r.status + ' (' + r.gap/60 + ' min)').join(', '));
    }
  });
  if (record) write('evidence/results.json',report);
  assert.deepEqual(report,json('evidence/results.json'));
  // The altered copy lives outside the pack and audit directories.
  const damaged = readFileSync(image);
  damaged[damaged.length-1] ^= 1;
  const bad = join(work,'damaged.v5');
  writeFileSync(bad,damaged);
  assert.throws(() => receipt('verify',bundle(target,'quay'),'--pack',bad), error => error.status > 0);
  console.log('Verified 8 cards, 7 redacted searches, a byte-identical rebuild and rejection of a damaged copy.');
}

try {
  await replay(build());
} catch (e) {
  if (e.stderr) console.error(e.stderr);
  throw e;
} finally {
  rmSync(work,{recursive:true, force:true});
}
