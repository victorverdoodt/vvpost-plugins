#!/usr/bin/env node
// Gera o site do índice: index.json (todas as entradas e as revogações), as assinaturas dos autores e,
// com INDEX_SIGNING_KEY (Ed25519 em PEM), o index.sig.json da curadoria. Uso: node scripts/publicar.mjs --out site
import { createPrivateKey, createPublicKey, sign } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { renderPage } from './pagina.mjs'
import { readmeFor } from './readmes.mjs'

const { values } = parseArgs({ options: { out: { type: 'string', default: 'site' }, name: { type: 'string', default: 'Comunidade' }, 'no-readmes': { type: 'boolean', default: false } } })
const out = values.out
const CONTEXT = 'vvpost-plugin-index:v1\n'

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))
const plugins = readdirSync('plugins')
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => {
    const { $schema: _schema, ...entry } = readJson(join('plugins', f))
    return entry
  })
const revoked = existsSync('revoked.json') ? readJson('revoked.json').revoked ?? [] : []
const index = {
  version: 2,
  name: values.name,
  generatedAt: new Date().toISOString(),
  ...(process.env.GITHUB_SHA && { commit: process.env.GITHUB_SHA }),
  plugins,
  ...(revoked.length && { revoked })
}
const bytes = Buffer.from(`${JSON.stringify(index, null, 2)}\n`)

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'index.json'), bytes)
if (existsSync('signatures')) cpSync('signatures', join(out, 'signatures'), { recursive: true })
writeFileSync(join(out, '.nojekyll'), '')
// A matriz noturna (compat.json, da compatibilidade.yml) vai ao lado do index.json, fora dele: o VVPost lê à parte
// para o selo "testado com", e o índice assinado segue valendo nas versões que não conhecem o campo.
if (existsSync('compat.json')) cpSync('compat.json', join(out, 'compat.json'))
// A página pública do catálogo, em inglês e em português, com o selo "testado com" da matriz.
const compat = existsSync('compat.json') ? readJson('compat.json') : null
writeFileSync(join(out, 'index.html'), renderPage(plugins, { lang: 'en', compat }))
mkdirSync(join(out, 'pt-BR'), { recursive: true })
writeFileSync(join(out, 'pt-BR', 'index.html'), renderPage(plugins, { lang: 'pt', compat }))

// O README de cada versão não retirada (readmes/<id>/<versão>.md), para o detalhe do plugin no app.
if (!values['no-readmes']) {
  const counts = { repositorio: 0, gerado: 0 }
  for (const entry of plugins) {
    for (const version of entry.versions.filter((v) => !v.yanked)) {
      const readme = await readmeFor(entry, version)
      mkdirSync(join(out, 'readmes', entry.id), { recursive: true })
      writeFileSync(join(out, 'readmes', entry.id, `${version.version}.md`), readme.bytes)
      counts[readme.from]++
    }
  }
  console.log(`READMEs: ${counts.repositorio} do repositório, ${counts.gerado} gerado(s)`)
}

const pem = process.env.INDEX_SIGNING_KEY
if (pem) {
  const key = createPrivateKey(pem)
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('INDEX_SIGNING_KEY precisa ser uma chave Ed25519')
  // Chave pública crua (os 32 bytes depois do prefixo SPKI de 12), como o vvpost plugin keygen mostra.
  const publicKey = createPublicKey(key).export({ format: 'der', type: 'spki' }).subarray(12).toString('base64')
  const signature = sign(null, Buffer.concat([Buffer.from(CONTEXT), bytes]), key).toString('base64')
  writeFileSync(join(out, 'index.sig.json'), `${JSON.stringify({ version: 1, algorithm: 'ed25519', publicKey, signature }, null, 2)}\n`)
  console.log(`index.json assinado (${publicKey})`)
} else {
  console.log('INDEX_SIGNING_KEY ausente: index.json publicado sem a assinatura da curadoria')
}
console.log(`${plugins.length} plugin(s), ${revoked.length} revogação(ões) em ${out}/`)
