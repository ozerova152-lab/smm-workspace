import { createInterface } from 'node:readline'

for await (const line of createInterface({ input: process.stdin })) {
  const request = JSON.parse(line)
  if (request.id === undefined) continue

  let result
  if (request.method === 'initialize') {
    result = { protocolVersion: request.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'fixture', version: '1' } }
  } else if (request.method === 'tools/call' && request.params.name === 'get_smm_metrics') {
    if (process.argv.includes('broken')) {
      result = { isError: true, content: [{ type: 'text', text: 'Do not expose this detail' }] }
    } else {
      result = { content: [], structuredContent: { measurements: [
        { publicationId: '', metric: 'Подписчики', value: 42, from: request.params.arguments.to, to: '', windowType: 'point' },
      ] } }
    }
  } else {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32601, message: 'Unexpected method' } }) + '\n')
    continue
  }
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }) + '\n')
}
