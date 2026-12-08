import assert from 'node:assert/strict'
import { test } from 'node:test'
import { generatedReadme, readmeFor } from './readmes.mjs'

const v = (over = {}) => ({ version: '1.0.0', commit: 'a'.repeat(40), apiVersion: 1, artifactSha256: 'b'.repeat(64), ...over })

test('README do commit: oficial pelo git, de fora pelo GitHub, na pasta do plugin', async () => {
  const asked = []
  const show = (commit, file) => (asked.push(['git', file]), file === 'official/x/README.md' ? Buffer.from('# X oficial') : null)
  const raw = async (repo, commit, file) => (asked.push(['raw', repo, file]), file === 'README.md' ? Buffer.from('# Acme') : null)
  const official = await readmeFor({ id: 'x', name: 'X', summary: 's', repository: 'https://github.com/victorverdoodt/vvpost-plugins' }, v({ path: 'official/x' }), { show, raw })
  assert.equal(official.from, 'repositorio')
  assert.equal(official.bytes.toString(), '# X oficial')
  const outside = await readmeFor({ id: 'acme', name: 'Acme', summary: 's', repository: 'https://github.com/acme/p' }, v(), { show, raw })
  assert.equal(outside.bytes.toString(), '# Acme')
  assert.deepEqual(asked.filter((a) => a[0] === 'raw')[0], ['raw', 'https://github.com/acme/p', 'README.md'])
})

test('sem README, gera da entrada e da description do manifesto no commit', async () => {
  const show = (commit, file) => (file.endsWith('vvpost-plugin.json') ? Buffer.from(JSON.stringify({ description: 'A descrição inteira, sem o corte de 200 caracteres.' })) : null)
  const r = await readmeFor(
    { id: 'x', name: 'Extrator X', summary: 'corte', homepage: 'https://vvpost.dev/x', repository: 'https://github.com/victorverdoodt/vvpost-plugins' },
    v({ path: 'official/x', contributes: { extractors: ['x'] }, permissions: { network: ['connector'] } }),
    { show, raw: async () => null }
  )
  assert.equal(r.from, 'gerado')
  const text = r.bytes.toString()
  assert.match(text, /^# Extrator X\n\nA descrição inteira/)
  assert.match(text, /- extrator `x`/)
  assert.match(text, /- rede: `connector`/)
  assert.match(text, /Mais em \[vvpost\.dev\/x\]/)
  assert.match(generatedReadme({ name: 'Y', summary: 'S' }, v(), null).toString(), /- sem rede própria/)
})
