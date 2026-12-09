import assert from 'node:assert/strict'
import { test } from 'node:test'
import { breaks, issueFor, mergeRuns, validRun } from './compat.mjs'

const run = (channel, vvpost, checkedAt, results) => ({ vvpost, channel, checkedAt, results })

test('fica a rodada mais nova de cada canal, e rodada inválida não apaga a anterior', () => {
  const old = { compatibility: [run('release', '0.5.6', '2026-12-01T04:00:00Z', { 'a@1.0.0': 'ok' }), run('next', '0.6.0', '2026-12-01T04:00:00Z', { 'a@1.0.0': 'ok' })] }
  const merged = mergeRuns(old, [run('release', '0.5.7', '2026-12-02T04:00:00Z', { 'a@1.0.0': 'ok' }), { channel: 'next' }])
  assert.deepEqual(merged.compatibility.map((c) => [c.channel, c.vvpost]), [['release', '0.5.7'], ['next', '0.6.0']])
  assert.equal(validRun({ channel: 'next' }), false)
})

test('quebra é o que a próxima não carrega e a release carrega (ou falha por outro motivo)', () => {
  const doc = {
    compatibility: [
      run('release', '0.5.7', 't', { 'a@1.0.0': 'ok', 'b@2.0.0': 'ok', 'c@1.0.0': 'já quebrado' }),
      run('next', '0.6.0', 't', { 'a@1.0.0': 'ok', 'b@2.0.0': 'o plugin não carregou', 'c@1.0.0': 'já quebrado', 'd@0.1.0': 'novo e quebrado' })
    ]
  }
  assert.deepEqual(breaks(doc), [
    { id: 'b', version: '2.0.0', vvpost: '0.6.0', reason: 'o plugin não carregou' },
    { id: 'd', version: '0.1.0', vvpost: '0.6.0', reason: 'novo e quebrado' }
  ])
  assert.deepEqual(breaks({}), [])
})

test('a issue cita o autor pelo GitHub e traz o motivo', () => {
  const { title, body } = issueFor({ id: 'b', version: '2.0.0', vvpost: '0.6.0', reason: 'o plugin não carregou' }, 'acme')
  assert.equal(title, 'Compatibilidade: b@2.0.0 quebra no VVPost 0.6.0')
  assert.match(body, /^@acme, a rodada noturna/)
  assert.match(body, /o plugin não carregou/)
  assert.match(issueFor({ id: 'b', version: '2.0.0', vvpost: '0.6.0', reason: 'x' }).body, /^A rodada noturna/)
})
