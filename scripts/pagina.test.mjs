import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compatOf, renderPage } from './pagina.mjs'

const entry = (over = {}) => ({
  id: 'acme-greeter',
  name: 'Acme <Greeter>',
  summary: 'Cumprimenta "todo mundo".',
  author: { name: 'Acme', github: 'acme' },
  repository: 'https://github.com/acme/greeter',
  license: 'MIT',
  categories: ['protocolo'],
  publicKey: 'k',
  versions: [{ version: '1.2.0', commit: 'a'.repeat(40), apiVersion: 1, artifactSha256: 'b'.repeat(64), permissions: { network: ['api.acme.test'] } }],
  ...over
})

test('a página lista cada plugin com o texto escapado, as marcas e o selo da matriz', () => {
  const compat = { compatibility: [{ vvpost: '0.5.8', channel: 'release', checkedAt: '2026-12-09T04:00:00Z', results: { 'acme-greeter@1.2.0': 'ok' } }, { vvpost: '0.6.0', channel: 'next', checkedAt: '2026-12-09T04:00:00Z', results: { 'acme-greeter@1.2.0': 'falhou' } }] }
  const page = renderPage([entry()], { lang: 'pt', compat })
  assert.match(page, /<html lang="pt-BR">/)
  assert.match(page, /Acme &lt;Greeter&gt;/)
  assert.match(page, /Cumprimenta &quot;todo mundo&quot;\./)
  assert.match(page, /testado com o VVPost 0\.5\.8/)
  assert.match(page, /quebra no VVPost 0\.6\.0/)
  assert.match(page, /autor assina/)
  assert.match(page, /conecta aos hosts que declara/)
  assert.doesNotMatch(page, /<script/)
  // Nada de outro host além de links: nenhum src= ou folha de estilo de fora.
  assert.doesNotMatch(page, /\ssrc="https?:/)
  assert.doesNotMatch(page, /<link /)
})

test('link que não é https vira texto, e a página vazia diz que não há plugins', () => {
  const page = renderPage([entry({ repository: 'javascript:alert(1)', homepage: undefined })], { lang: 'en' })
  assert.doesNotMatch(page, /javascript:/)
  assert.match(page, /<h2>Acme &lt;Greeter&gt;<\/h2>/)
  assert.match(renderPage([], { lang: 'en' }), /No plugins yet\./)
})

test('o selo vale a rodada mais nova de cada canal', () => {
  const compat = { compatibility: [{ vvpost: '0.5.7', channel: 'release', checkedAt: '2026-12-01', results: { 'a@1.0.0': 'ok' } }, { vvpost: '0.5.8', channel: 'release', checkedAt: '2026-12-02', results: { 'a@1.0.0': 'quebrou' } }] }
  assert.deepEqual(compatOf(compat, 'a@1.0.0'), {})
  assert.deepEqual(compatOf(null, 'a@1.0.0'), {})
})
