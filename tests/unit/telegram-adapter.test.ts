import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

test('Telegram adapter reads only a current subscriber snapshot', async () => {
  const client = new Client({ name: 'telegram-adapter-test', version: '1' })
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [resolve('server/telegram-analytics-adapter.mjs')],
    env: {
      SMM_TELEGRAM_MCP_COMMAND: process.execPath,
      SMM_TELEGRAM_MCP_ARGS: JSON.stringify([resolve('tests/fixtures/telegram-broadcast.mjs')]),
      SMM_TELEGRAM_CHANNEL: '@fixture',
    },
    stderr: 'ignore',
  })
  await client.connect(transport)
  try {
    const today = new Date().toLocaleDateString('sv-SE')
    const result = await client.callTool({ name: 'get_smm_metrics', arguments: { from: today, to: today } })
    assert.equal(result.isError, undefined)
    assert.deepEqual(result.structuredContent, { measurements: [{ publicationId: '', metric: 'Подписчики', value: 42, from: today, to: '', windowType: 'point' }] })
    const old = await client.callTool({ name: 'get_smm_metrics', arguments: { from: '2000-01-01', to: '2000-01-02' } })
    assert.deepEqual(old.structuredContent, { measurements: [] })
  } finally { await client.close() }
})

test('Telegram adapter does not attribute a post-midnight snapshot to the previous day', async () => {
  const client = new Client({ name: 'telegram-midnight-test', version: '1' })
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [resolve('server/telegram-analytics-adapter.mjs')],
    env: {
      NODE_OPTIONS: '--import=' + pathToFileURL(resolve('tests/fixtures/telegram-midnight-clock.mjs')).href,
      SMM_TELEGRAM_MCP_COMMAND: process.execPath,
      SMM_TELEGRAM_MCP_ARGS: JSON.stringify([resolve('tests/fixtures/telegram-broadcast.mjs')]),
      SMM_TELEGRAM_CHANNEL: '@fixture',
    },
    stderr: 'ignore',
  })
  await client.connect(transport)
  try {
    const result = await client.callTool({ name: 'get_smm_metrics', arguments: { from: '2026-11-28', to: '2026-11-28' } })
    assert.deepEqual(result.structuredContent, { measurements: [] })
  } finally { await client.close() }
})
