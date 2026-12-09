import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { test } from 'node:test'
import { canonical, coassinar, rawPublicKeys } from './reassinar.mjs'

let mlDsa = true
try {
  generateKeyPairSync('ml-dsa-65')
} catch {
  mlDsa = false
}

test('acrescenta a ML-DSA-65 só nas assinaturas da curadoria que conferem e ainda não a têm', { skip: !mlDsa && 'o node:crypto deste Node não tem ML-DSA (Node 24.6+)' }, () => {
  const ed = generateKeyPairSync('ed25519').privateKey
  const pq = generateKeyPairSync('ml-dsa-65').privateKey
  const keys = rawPublicKeys(ed, pq)
  const body = { version: 1, algorithm: 'ed25519', publicKey: keys.publicKey, plugin: { id: 'acme', version: '1.0.0' }, files: { 'index.js': 'a'.repeat(64), 'vvpost-plugin.json': 'b'.repeat(64) } }
  const sig = { ...body, signature: sign(null, canonical(body), ed).toString('base64') }

  const { sig: out } = coassinar(sig, pq, keys)
  assert.equal(out.pq.algorithm, 'ml-dsa-65')
  assert.equal(out.pq.publicKey, keys.publicKeyPq)
  assert.equal(Buffer.from(out.pq.signature, 'base64').length, 3309)
  // A Ed25519 e os hashes não mudam: o VVPost antigo segue conferindo o mesmo arquivo.
  assert.deepEqual({ ...out, pq: undefined }, { ...sig, pq: undefined })

  assert.deepEqual(coassinar(out, pq, keys), { skip: 'já tem a pós-quântica' })
  assert.deepEqual(coassinar({ ...sig, publicKey: rawPublicKeys(generateKeyPairSync('ed25519').privateKey, pq).publicKey }, pq, keys), { skip: 'de outra chave' })
  assert.deepEqual(coassinar({ ...sig, files: { ...sig.files, 'index.js': 'c'.repeat(64) } }, pq, keys), { skip: 'a Ed25519 não confere', error: true })
})
