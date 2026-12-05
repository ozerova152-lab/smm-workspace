import { isAbsolute } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { z } from 'zod'
import { validDate } from '../src/lib/dates.ts'

const configEntry = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  label: z.string().trim().min(1).max(80),
  platform: z.string().trim().min(1).max(80),
  command: z.string().refine(isAbsolute),
  args: z.array(z.string().max(4096)).max(30).default([]),
  envNames: z.array(z.string().regex(/^[A-Z_][A-Z_0-9]*$/)).max(16).default([]),
})
const configuration = z.array(configEntry).max(12)
const date = z.string().refine(validDate)
const query = z.strictObject({
  id: configEntry.shape.id,
  from: date,
  to: date,
}).refine(item => item.from <= item.to)
const resultFormat = z.strictObject({
  measurements: z.array(z.strictObject({
    publicationId: z.string().max(500),
    metric: z.string().trim().min(1).max(80),
    value: z.number().min(0).max(Number.MAX_SAFE_INTEGER),
    from: date,
    to: z.union([date, z.literal('')]),
    windowType: z.enum(['point', 'calendar', 'age']),
  })).max(100),
})

function respond(response, status, payload) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  response.end(JSON.stringify(payload))
}

function readQuery(request) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let bytes = 0
    const timer = setTimeout(() => reject(new Error('Read timeout')), 2000)
    timer.unref()
    request.on('data', (chunk) => {
      bytes += chunk.length
      if (bytes <= 1024) chunks.push(chunk)
      else reject(new Error('Body exceeds limit'))
    })
    request.once('error', reject)
    request.once('end', () => {
      try { resolve(query.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')))) }
      catch (error) { reject(error) }
    })
    request.once('close', () => { clearTimeout(timer); reject(new Error('Request closed')) })
  })
}

async function readMeasurements(source, { from, to }) {
  const env = Object.fromEntries(source.envNames.flatMap(name => {
    const value = process.env[name]
    return value === undefined ? [] : [[name, value]]
  }))
  const transport = new StdioClientTransport({
    command: source.command, args: source.args, env, stderr: 'ignore', maxBufferSize: 256 * 1024,
  })
  const client = new Client({ name: 'smm-workspace', version: '1.0.0' })
  const timeout = { signal: AbortSignal.timeout(8000), timeout: 8000 }
  try {
    await client.connect(transport, timeout)
    const result = await client.callTool({ name: 'get_smm_metrics', arguments: { from, to } }, undefined, timeout)
    if (result.isError) throw new Error('Tool error')
    const rows = resultFormat.parse(result.structuredContent).measurements
    if (rows.some(row => row.from < from || row.from > to || (row.to && (row.to < row.from || row.to > to)))) {
      throw new Error('Unexpected measurement period')
    }
    return rows
  } finally {
    await client.close()
  }
}

export function localMcpAnalytics({ host, port, configured }) {
  const origin = 'http://' + host + ':' + port
  const expectedHost = host + ':' + port
  let sources = []
  let configError = false
  try {
    sources = configuration.parse(configured ? JSON.parse(configured) : [])
    if (new Set(sources.map(source => source.id)).size !== sources.length) throw new Error('Duplicate source')
  } catch {
    configError = true
    sources = []
  }
  let busy = false

  return {
    name: 'smm-local-mcp-analytics',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (!request.url?.startsWith('/api/mcp/')) return next()
        if (request.headers.host !== expectedHost ||
            (request.headers.origin !== undefined && request.headers.origin !== origin) ||
            request.headers['sec-fetch-site'] === 'cross-site') {
          return respond(response, 403, { error: 'forbidden' })
        }
        if (request.method === 'GET' && request.url === '/api/mcp/sources') {
          if (configError) return respond(response, 503, { error: 'config' })
          return respond(response, 200, { sources: sources.map(({ id, label, platform }) => ({ id, label, platform })) })
        }
        if (request.method !== 'POST' || request.url !== '/api/mcp/measurements') {
          return respond(response, 404, { error: 'not-found' })
        }
        if (request.headers.origin !== origin || request.headers['content-type'] !== 'application/json') {
          return respond(response, 403, { error: 'forbidden' })
        }
        if (busy) return respond(response, 429, { error: 'busy' })
        busy = true
        void (async () => {
          try {
            const filter = await readQuery(request).catch(() => null)
            if (!filter) return respond(response, 400, { error: 'input' })
            const source = sources.find(item => item.id === filter.id)
            if (!source) return respond(response, 404, { error: 'source' })
            return respond(response, 200, { measurements: await readMeasurements(source, filter) })
          } catch {
            return respond(response, 502, { error: 'connector' })
          } finally {
            busy = false
          }
        })()
      })
    },
  }
}
