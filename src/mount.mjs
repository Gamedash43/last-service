import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const pin = JSON.parse(readFileSync('evidence/pin.json','utf8'));
const config = resolve('.run/knolo-mcp.json');
const auditDir = resolve('.run/audit');
mkdirSync(auditDir, { recursive:true });
writeFileSync(config, JSON.stringify({
  agentId:'box', auditDir, mounts:[{
    id:'files', path:resolve('evidence/files.v5'), sha256:pin.sha256, stateRoot:pin.stateRoot,
    policyPath:resolve('evidence/policy.json'), agents:['box'], principal:'box:reader',
  }],
},null,2) + '\n');
console.log(config);
