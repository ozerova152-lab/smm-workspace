import { isAbsolute } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'

const validDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const input = { from: validDate, to: validDate }
const output = z.object({ measurements: z.array(z.object({
  publicationId: z.string(), metric: z.string(), value: z.number(),
  from: z.string(), to: z.string(), windowType: z.literal('point'),
})) })

function settings() {
  const command = process.env.SMM_TELEGRAM_MCP_COMMAND ?? ''
  const chatId = process.env.SMM_TELEGRAM_CHANNEL ?? ''
  let args
  try { args = JSON.parse(process.env.SMM_TELEGRAM_MCP_ARGS ?? '[]') } catch { throw new Error('Invalid settings') }
  if (!isAbsolute(command) || !chatId.trim() || chatId.length > 200 || !Array.isArray(args) ||
      args.length > 20 || args.some(arg => typeof arg !== 'string' || arg.length > 4096)) throw new Error('Invalid settings')
  return { command, args, chatId: chatId.trim() }
}

async function getMeasurements({ from, to }) {
  const requestedToday = new Date().toLocaleDateString('sv-SE')
  if (from > to) throw new Error('Invalid period')
  if (requestedToday < from || requestedToday > to) return { measurements: [] }
  const { command, args, chatId } = settings()
  const env = process.env.PATHEXT ? { PATHEXT: process.env.PATHEXT } : {}
  const transport = new StdioClientTransport({ command, args, env, stderr: 'ignore', maxBufferSize: 256 * 1024 })
  const client = new Client({ name: 'smm-telegram-analytics', version: '1.0.0' })
  const options = { signal: AbortSignal.timeout(8000), timeout: 8000 }
  try {
    await client.connect(transport, options)
    const response = await client.callTool({ name: 'telegram-get-broadcast-stats', arguments: { chatId, includeGraphs: false } }, undefined, options)
    if (response.isError) throw new Error('Telegram analytics unavailable')
    const payload = response.structuredContent ?? JSON.parse(response.content?.find(item => item.type === 'text')?.text ?? '{}')
    const today = new Date().toLocaleDateString('sv-SE')
    if (today < from || today > to) return { measurements: [] }
    const followers = payload?.followers?.current
    if (typeof followers !== 'number' || !Number.isFinite(followers) || followers < 0 || followers > Number.MAX_SAFE_INTEGER) throw new Error('Invalid Telegram analytics')
    return { measurements: [{ publicationId: '', metric: 'Подписчики', value: followers, from: today, to: '', windowType: 'point' }] }
  } finally { await client.close() }
}

const server = new McpServer({ name: 'smm-telegram-analytics', version: '1.0.0' })
server.registerTool('get_smm_metrics', {
  description: 'Read current Telegram channel subscriber count for today if it falls in the selected period.',
  inputSchema: input,
  outputSchema: output,
}, async args => {
  try {
    const result = await getMeasurements(args)
    return { content: [], structuredContent: result }
  } catch {
    return { isError: true, content: [{ type: 'text', text: 'Не удалось получить статистику Telegram. Проверьте настройки и доступ к каналу.' }] }
  }
})
await server.connect(new StdioServerTransport())
