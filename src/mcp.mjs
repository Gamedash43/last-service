import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';

export async function withServer(config, use) {
  const child = spawn(process.execPath, ['node_modules/@knolo/mcp/bin/knolo-mcp.mjs', '--config', resolve(config)],
    { stdio: ['pipe', 'pipe', 'inherit'] });
  const closed = once(child, 'close');
  const timer = setTimeout(() => child.kill(), 180000);
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const send = fields => child.stdin.write(JSON.stringify({jsonrpc:'2.0', ...fields}) + '\n');
  let next = 0;
  async function request(method, params) {
    const id = ++next;
    send({ id, method, params });
    for (;;) {
      const line = await lines.next();
      if (line.done) throw new Error('MCP server closed before replying');
      const msg = JSON.parse(line.value);
      if (msg.id !== id) continue;
      if (msg.error) throw new Error(msg.error.message);
      return msg.result;
    }
  }
  try {
    await request('initialize', { protocolVersion:'2025-11-25', capabilities:{},
      clientInfo:{ name:'last-service', version:'1.0.0' } });
    send({ method:'notifications/initialized' });
    return await use(async (name, args={}) => {
      const r = await request('tools/call', { name, arguments:args });
      if (r.isError) throw new Error(r.content[0].text);
      return r.structuredContent ?? JSON.parse(r.content[0].text);
    });
  } finally {
    child.stdin.end();
    const [code] = await closed;
    clearTimeout(timer);
    if (code !== 0) throw new Error('MCP server exited abnormally');
  }
}
