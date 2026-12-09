#!/usr/bin/env node
// Assinatura pós-quântica das versões oficiais que já estão no índice: para cada signatures/<id>/<versão>.sig.json
// assinado pela Ed25519 da curadoria e ainda sem o campo pq, confere a Ed25519 e acrescenta a ML-DSA-65 da curadoria
// sobre os mesmos hashes (o formato do vvpost plugin sign: CONTEXT_PQ + JSON de plugin, files, publicKey e
// publicKeyPq). Não precisa montar o plugin de novo: os hashes já estão no arquivo assinado. Precisa do node:crypto
// com ML-DSA (Node 24.6+). Uso: node scripts/reassinar.mjs --key <ed25519.pem> --key-pq <ml-dsa-65.pem>
import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const CONTEXT = 'vvpost-plugin-signature:v1\n'
const CONTEXT_PQ = 'vvpost-plugin-signature:ml-dsa-65:v1\n'
const ED_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')

const sortedFiles = (files) => Object.fromEntries(Object.keys(files).sort().map((k) => [k, files[k]]))

/** A mensagem que a Ed25519 assina (a do vvpost plugin sign). */
export function canonical(sig) {
  const body = { version: sig.version, algorithm: sig.algorithm, publicKey: sig.publicKey, plugin: { id: sig.plugin.id, version: sig.plugin.version }, files: sortedFiles(sig.files) }
  return Buffer.from(CONTEXT + JSON.stringify(body), 'utf8')
}

/** A mensagem que a ML-DSA-65 assina. */
export function canonicalPq(sig, publicKeyPq) {
  return Buffer.from(CONTEXT_PQ + JSON.stringify({ plugin: { id: sig.plugin.id, version: sig.plugin.version }, files: sortedFiles(sig.files), publicKey: sig.publicKey, publicKeyPq }), 'utf8')
}

export function rawPublicKeys(edKey, pqKey) {
  return {
    publicKey: createPublicKey(edKey).export({ format: 'der', type: 'spki' }).subarray(12).toString('base64'),
    publicKeyPq: createPublicKey(pqKey).export({ format: 'der', type: 'spki' }).subarray(22).toString('base64')
  }
}

/**
 * O arquivo de assinatura com o pq da curadoria, ou o motivo de não mexer: de outra chave, já com pq, ou com a
 * Ed25519 que não confere (aí ninguém co-assina).
 */
export function coassinar(sig, pqKey, keys) {
  if (sig?.version !== 1 || sig.algorithm !== 'ed25519' || !sig.plugin || !sig.files) return { skip: 'formato desconhecido' }
  if (sig.publicKey !== keys.publicKey) return { skip: 'de outra chave' }
  if (sig.pq) return { skip: sig.pq.publicKey === keys.publicKeyPq ? 'já tem a pós-quântica' : 'tem a pós-quântica de outra chave' }
  const ed = createPublicKey({ key: Buffer.concat([ED_SPKI_PREFIX, Buffer.from(sig.publicKey, 'base64')]), format: 'der', type: 'spki' })
  if (!verify(null, canonical(sig), ed, Buffer.from(sig.signature, 'base64'))) return { skip: 'a Ed25519 não confere', error: true }
  const signature = sign(null, canonicalPq(sig, keys.publicKeyPq), pqKey).toString('base64')
  return { sig: { ...sig, pq: { algorithm: 'ml-dsa-65', publicKey: keys.publicKeyPq, signature } } }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { key: { type: 'string' }, 'key-pq': { type: 'string' }, dir: { type: 'string', default: 'signatures' } } })
  if (!values.key || !values['key-pq']) {
    console.error('uso: reassinar.mjs --key <ed25519.pem> --key-pq <ml-dsa-65.pem>')
    process.exit(2)
  }
  const edKey = createPrivateKey(readFileSync(values.key, 'utf8'))
  const pqKey = createPrivateKey(readFileSync(values['key-pq'], 'utf8'))
  if (edKey.asymmetricKeyType !== 'ed25519' || pqKey.asymmetricKeyType !== 'ml-dsa-65') throw new Error('as chaves precisam ser Ed25519 e ML-DSA-65')
  const keys = rawPublicKeys(edKey, pqKey)
  const done = []
  const errors = []
  const ids = existsSync(values.dir) ? readdirSync(values.dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort() : []
  for (const id of ids) {
    for (const file of readdirSync(join(values.dir, id)).filter((f) => f.endsWith('.sig.json')).sort()) {
      const path = join(values.dir, id, file)
      const result = coassinar(JSON.parse(readFileSync(path, 'utf8')), pqKey, keys)
      if (result.error) errors.push(`${id}/${file}: ${result.skip}`)
      if (!result.sig) continue
      writeFileSync(path, `${JSON.stringify(result.sig, null, 2)}\n`)
      done.push(`${id}@${file.replace(/\.sig\.json$/, '')}`)
    }
  }
  console.log(done.length ? `Com a ML-DSA-65 da curadoria: ${done.join(', ')}` : 'Nenhuma assinatura oficial sem a pós-quântica.')
  for (const e of errors) console.error(e)
  if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `resigned=${done.length}\n`, { flag: 'a' })
  process.exit(errors.length ? 1 : 0)
}
