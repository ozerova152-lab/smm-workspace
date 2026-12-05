import { createInterface } from 'node:readline'
for await (const line of createInterface({ input: process.stdin })) {
  const request = JSON.parse(line)
  if (request.id === undefined) continue
  let result
  if (request.method === 'initialize') {
    result = { protocolVersion: request.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'telegram-fixture', version: '1' } }
  } else if (request.method === 'tools/call' && request.params.name === 'telegram-get-broadcast-stats' && request.params.arguments.chatId === '@fixture') {
    result = { content: [{ type: 'text', text: JSON.stringify({ followers: { current: 42 } }) }] }
  } else {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32601, message: 'Unexpected method' } }) + '\n')
    continue
  }
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }) + '\n')
}
