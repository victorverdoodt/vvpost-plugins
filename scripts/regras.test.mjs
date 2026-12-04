import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkOwners, collisions, dataPath, decide, distance, latest, widerPermissions } from './regras.mjs'

const v = (version, over = {}) => ({ version, commit: version.replace(/\./g, '').padEnd(40, 'a'), apiVersion: 1, artifactSha256: 'b'.repeat(64), permissions: { network: ['connector'] }, contributes: { adapters: ['acme'] }, ...over })
const entry = (versions, over = {}) => ({ id: 'acme', name: 'Acme', summary: 'S', author: { name: 'Acme' }, repository: 'https://github.com/acme/p', license: 'MIT', publicKey: 'k', versions, ...over })
const owners = { id: 'acme', maintainers: ['acme-dev'] }

/** Uma árvore base e uma head; read devolve o JSON de cada lado. */
function tree(base, head) {
  return (side, path) => (side === 'base' ? base : head)[path] ?? null
}

test('caminhos de dados do índice', () => {
  assert.deepEqual(dataPath('plugins/acme.json'), { kind: 'entry', id: 'acme' })
  assert.deepEqual(dataPath('signatures/acme/1.2.0.sig.json'), { kind: 'signature', id: 'acme', version: '1.2.0' })
  assert.equal(dataPath('scripts/validar.mjs'), null)
  assert.equal(dataPath('plugins/../x.json'), null)
})

test('versão nova de um dono, mesma chave, sem permissão nova: entra sozinha', () => {
  const base = { 'plugins/acme.json': entry([v('1.0.0')]), 'owners/acme.json': owners }
  const head = { 'plugins/acme.json': entry([v('1.0.0'), v('1.1.0')]), 'owners/acme.json': owners }
  const d = decide({ files: ['plugins/acme.json', 'signatures/acme/1.1.0.sig.json'], read: tree(base, head), author: 'acme-dev', allIds: ['acme'] })
  assert.deepEqual(d, { errors: [], review: [], versions: [{ id: 'acme', version: '1.1.0' }] })
})

test('primeira submissão, outro autor, permissão nova e arquivo fora dos dados pedem um mantenedor', () => {
  const novo = decide({ files: ['plugins/acme.json', 'owners/acme.json'], read: tree({}, { 'plugins/acme.json': entry([v('1.0.0')]), 'owners/acme.json': owners }), author: 'acme-dev', allIds: ['acme'] })
  assert.match(novo.review.join(), /primeira submissão/)
  const base = { 'plugins/acme.json': entry([v('1.0.0')]), 'owners/acme.json': owners }
  const head = { 'plugins/acme.json': entry([v('1.0.0'), v('1.1.0', { permissions: { network: ['connector', '*'] } })]), 'owners/acme.json': owners }
  const d = decide({ files: ['plugins/acme.json', '.github/workflows/validar.yml'], read: tree(base, head), author: 'outra-pessoa', allIds: ['acme'] })
  assert.equal(d.errors.length, 0)
  assert.match(d.review.join('\n'), /fora dos dados/)
  assert.match(d.review.join('\n'), /outra-pessoa não está em owners/)
  assert.match(d.review.join('\n'), /pede mais que a 1\.0\.0 \(rede livre \(\*\)\)/)
})

test('uma versão publicada não muda; trocar a chave pede revisão', () => {
  const base = { 'plugins/acme.json': entry([v('1.0.0')]), 'owners/acme.json': owners }
  const head = { 'plugins/acme.json': entry([v('1.0.0', { artifactSha256: 'c'.repeat(64) })], { publicKey: 'outra' }), 'owners/acme.json': owners }
  const d = decide({ files: ['plugins/acme.json'], read: tree(base, head), author: 'acme-dev', allIds: ['acme'] })
  assert.match(d.errors.join(), /uma versão publicada não muda \(artifactSha256\)/)
  assert.match(d.review.join(), /troca a chave do autor/)
})

test('id fora do nome do arquivo, sem owners, prefixo reservado e id parecido', () => {
  const head = { 'plugins/vvpost-acme.json': { ...entry([v('1.0.0')]), id: 'acme' } }
  const d = decide({ files: ['plugins/vvpost-acme.json'], read: tree({}, head), author: 'x', reserved: ['vvpost-'], allIds: ['vvpost-acme', 'vvpost-acmf'] })
  assert.match(d.errors.join('\n'), /precisa ser o nome do arquivo/)
  assert.match(d.errors.join('\n'), /falta owners\/vvpost-acme\.json/)
  assert.match(d.review.join('\n'), /prefixo reservado vvpost-/)
  assert.match(d.review.join('\n'), /parecido com vvpost-acmf/)
})

test('colisão de protocolo com outro plugin barra a versão', () => {
  const other = entry([v('1.0.0')], { id: 'outro' })
  const head = { 'plugins/acme.json': entry([v('1.0.0')]), 'owners/acme.json': owners, 'plugins/outro.json': other }
  const d = decide({ files: ['plugins/acme.json', 'owners/acme.json'], read: tree({ 'plugins/outro.json': other }, head), author: 'acme-dev', allIds: ['acme', 'outro'] })
  assert.match(d.errors.join(), /adapters acme já é de outro/)
  assert.deepEqual(collisions('acme', v('2.0.0', { contributes: { nodes: ['x.y'] } }), [other]), [])
})

test('auxiliares', () => {
  assert.equal(distance('acme-kafka', 'acme-kafak'), 2)
  assert.equal(latest(entry([v('1.0.0'), v('1.10.0'), v('1.2.0'), v('2.0.0', { yanked: 'quebrado' })])).version, '1.10.0')
  assert.deepEqual(widerPermissions({ network: ['connector'] }, { network: ['connector'], connectorCredentials: true }), ['credenciais do conector'])
  assert.deepEqual(checkOwners('acme', { id: 'acme', maintainers: [] }), ['owners/acme.json: maintainers precisa ter ao menos um login'])
})
