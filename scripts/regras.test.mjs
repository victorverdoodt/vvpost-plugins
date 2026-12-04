import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkOwners, collisions, dataPath, decide, distance, isOfficial, latest, officialEntry, REPO, widerPermissions } from './regras.mjs'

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
  assert.deepEqual(d, { errors: [], review: [], versions: [{ id: 'acme', version: '1.1.0' }], official: [] })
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

test('código oficial: o dono mexe sem revisão; outro autor e oficial novo pedem um mantenedor', () => {
  assert.deepEqual(dataPath('official/extrator-dotnet/src/index.js'), { kind: 'official', id: 'extrator-dotnet' })
  assert.equal(dataPath('official/../plugins/x.json'), null)
  const base = { 'owners/extrator-dotnet.json': { id: 'extrator-dotnet', maintainers: ['victorverdoodt'] } }
  const files = ['official/extrator-dotnet/vvpost-plugin.json', 'official/extrator-dotnet/index.js']
  const dono = decide({ files, read: tree(base, base), author: 'victorverdoodt' })
  assert.deepEqual(dono, { errors: [], review: [], versions: [], official: ['extrator-dotnet'] })
  assert.match(decide({ files, read: tree(base, base), author: 'outra-pessoa' }).review.join(), /outra-pessoa não está em owners/)
  assert.match(decide({ files: ['official/novo/vvpost-plugin.json'], read: tree({}, {}), author: 'victorverdoodt' }).review.join(), /plugin oficial novo/)
})

test('entrada deste repositório só como oficial, e um plugin de fora não vira oficial', () => {
  const oficial = entry([v('1.0.0', { path: 'official/acme' })], { repository: REPO })
  assert.equal(isOfficial(oficial), true)
  assert.equal(isOfficial(entry([v('1.0.0', { path: 'outro/acme' })], { repository: REPO })), false)
  assert.equal(isOfficial(entry([v('1.0.0', { path: 'official/acme' })])), false)
  const torto = decide({ files: ['plugins/acme.json', 'owners/acme.json'], read: tree({}, { 'plugins/acme.json': entry([v('1.0.0', { path: 'x' })], { repository: REPO }), 'owners/acme.json': owners }), author: 'acme-dev', allIds: ['acme'] })
  assert.match(torto.errors.join(), /precisa ter o código em official\/acme/)
  const base = { 'plugins/acme.json': entry([v('1.0.0')]), 'owners/acme.json': owners }
  const virou = decide({ files: ['plugins/acme.json'], read: tree(base, { ...base, 'plugins/acme.json': oficial }), author: 'acme-dev', allIds: ['acme'] })
  assert.match(virou.errors.join(), /não vira oficial/)
})

test('entrada de um plugin oficial a partir do manifesto e do catalogo.json', () => {
  const version = { ...v('1.0.0'), path: 'official/extrator' }
  const manifest = { id: 'extrator', name: 'Extrator', description: 'Lê o código' }
  const { entry, problems } = officialEntry({ id: 'extrator', manifest, meta: { categories: ['documentacao'] }, version, publicKey: 'k' })
  assert.deepEqual(problems, [])
  assert.equal(isOfficial(entry), true)
  assert.equal(entry.summary, 'Lê o código')
  assert.deepEqual(entry.categories, ['documentacao'])
  const deNovo = officialEntry({ id: 'extrator', manifest, previous: entry, version, publicKey: 'k' })
  assert.match(deNovo.problems.join(), /já está no índice/)
  const fora = officialEntry({ id: 'extrator', manifest: { ...manifest, id: 'outro' }, previous: entry, meta: { cor: 1 }, version: { ...version, version: '1.1.0', path: 'x' }, publicKey: 'k' })
  assert.match(fora.problems.join('\n'), /precisa ser o nome da pasta/)
  assert.match(fora.problems.join('\n'), /campo desconhecido cor/)
  assert.match(fora.problems.join('\n'), /montado de x/)
})
