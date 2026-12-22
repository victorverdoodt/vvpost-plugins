// Regras do índice que não dependem de rede nem de montar o plugin: o que um PR pode mudar e quando
// ele entra sozinho. Usadas pelo validar.mjs (no PR, sem permissão de escrita) e de novo pelo
// rotular.mjs (no contexto confiável, antes do merge automático).

export const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/
/** Este repositório: os plugins oficiais moram em official/<id> e as entradas deles apontam para cá. */
export const REPO = 'https://github.com/victorverdoodt/vvpost-plugins'
const SELF = new Set([REPO, `${REPO}.git`, 'git@github.com:victorverdoodt/vvpost-plugins.git'])

/** A entrada é de um plugin oficial: o código está em official/<id> deste repositório. */
export function isOfficial(entry) {
  return !!entry && SELF.has(entry.repository) && (entry.versions ?? []).every((v) => v.path === `official/${entry.id}`)
}
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/

/** Caminhos que um PR de autor pode tocar. Qualquer outro pede um mantenedor. */
export function dataPath(path) {
  let m = /^plugins\/([a-z0-9-]+)\.json$/.exec(path)
  if (m) return { kind: 'entry', id: m[1] }
  m = /^owners\/([a-z0-9-]+)\.json$/.exec(path)
  if (m) return { kind: 'owners', id: m[1] }
  m = /^signatures\/([a-z0-9-]+)\/([0-9A-Za-z.+-]+)\.sig\.json$/.exec(path)
  if (m) return { kind: 'signature', id: m[1], version: m[2] }
  m = /^official\/([a-z0-9-]+)\/./.exec(path)
  if (m && !path.split('/').includes('..')) return { kind: 'official', id: m[1] }
  return null
}

/** owners/<id>.json: { "id": "...", "maintainers": ["login", ...] }. */
export function checkOwners(id, doc) {
  const problems = []
  if (!doc || typeof doc !== 'object') return [`owners/${id}.json: precisa ser um objeto`]
  if (doc.id !== id) problems.push(`owners/${id}.json: id "${doc.id}" diferente do nome do arquivo`)
  if (!Array.isArray(doc.maintainers) || doc.maintainers.length === 0) problems.push(`owners/${id}.json: maintainers precisa ter ao menos um login`)
  else for (const login of doc.maintainers) if (typeof login !== 'string' || !LOGIN.test(login)) problems.push(`owners/${id}.json: login inválido ${JSON.stringify(login)}`)
  const extra = Object.keys(doc).filter((k) => !['$schema', 'id', 'maintainers'].includes(k))
  if (extra.length) problems.push(`owners/${id}.json: campo desconhecido ${extra.join(', ')}`)
  return problems
}

/** Distância de edição, para pegar um id parecido com outro (acme-kafka × acme-kafak). */
export function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return row[b.length]
}

function compareVersions(a, b) {
  const parse = (v) => {
    const [core, pre] = v.split('-', 2)
    return { nums: core.split('.').map(Number), pre }
  }
  const x = parse(a)
  const y = parse(b)
  for (let i = 0; i < 3; i++) if (x.nums[i] !== y.nums[i]) return x.nums[i] - y.nums[i]
  if (x.pre === y.pre) return 0
  if (!x.pre) return 1
  if (!y.pre) return -1
  return x.pre < y.pre ? -1 : 1
}

/** A versão mais nova da entrada (não retirada), para comparar permissões e o que contribui. */
export function latest(entry) {
  const live = (entry?.versions ?? []).filter((v) => !v.yanked)
  return live.sort((a, b) => compareVersions(b.version, a.version))[0]
}

/** O que `next` pede a mais que `prev` (rede, credenciais do conector). Lista vazia: nada novo. */
export function widerPermissions(prev = {}, next = {}) {
  const wider = []
  const before = new Set(prev.network ?? [])
  for (const rule of next.network ?? []) if (!before.has(rule)) wider.push(rule === '*' ? 'rede livre (*)' : `rede: ${rule}`)
  if (next.connectorCredentials && !prev.connectorCredentials) wider.push('credenciais do conector')
  return wider
}

const KINDS = ['nodes', 'adapters', 'exporters', 'publishers', 'iconPacks']

/** Tipos de nó, protocolos, exportadores, publicadores ou prefixos de ícones que outro plugin já contribui. */
export function collisions(id, version, others) {
  const found = []
  for (const other of others) {
    if (other.id === id) continue
    const theirs = latest(other)?.contributes ?? {}
    for (const kind of KINDS) for (const value of version.contributes?.[kind] ?? []) if ((theirs[kind] ?? []).includes(value)) found.push(`${kind} ${value} já é de ${other.id}`)
  }
  return found
}

const IMMUTABLE = ['commit', 'path', 'build', 'apiVersion', 'vvpost', 'artifactSha256', 'permissions', 'contributes']
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/**
 * Decide o que um PR pode e se entra sozinho.
 * - files: caminhos mudados; read(ref, path): o JSON do arquivo em 'base' ou 'head' (null se não existe).
 * - Devolve { errors, review, versions } com as versões novas a montar ({ id, version }).
 *   errors barram o PR; review pede um mantenedor; sem nenhum dos dois, o merge é automático.
 */
export function decide({ files, read, author, reserved = [], allIds = [] }) {
  const errors = []
  const review = []
  const versions = []
  const ids = new Set()
  const official = new Set()
  for (const path of files) {
    const data = dataPath(path)
    if (!data) review.push(`${path}: fora dos dados do índice (plugins/, owners/, signatures/, official/)`)
    else if (data.kind === 'official') official.add(data.id)
    else ids.add(data.id)
  }
  // Código de um plugin oficial: só os donos dele mexem sem revisão; um oficial novo pede o mantenedor.
  // A versão nova entra no índice pelo workflow Oficiais, depois do merge, e não pelo PR.
  for (const id of official) {
    const ownersBefore = read('base', `owners/${id}.json`)
    if (!ID.test(id)) errors.push(`official/${id}: id inválido`)
    else if (!ownersBefore) review.push(`official/${id}: plugin oficial novo`)
    else if (!ownersBefore.maintainers?.includes(author)) review.push(`official/${id}: ${author} não está em owners/${id}.json`)
  }
  for (const id of ids) {
    const before = read('base', `plugins/${id}.json`)
    const entry = read('head', `plugins/${id}.json`)
    const ownersBefore = read('base', `owners/${id}.json`)
    const owners = read('head', `owners/${id}.json`)
    if (!entry) {
      if (before) review.push(`${id}: entrada removida`)
      else errors.push(`${id}: assinatura ou dono sem plugins/${id}.json`)
      continue
    }
    if (!ID.test(id) || entry.id !== id) errors.push(`plugins/${id}.json: o id da entrada (${entry.id}) precisa ser o nome do arquivo`)
    if (SELF.has(entry.repository) && !isOfficial(entry)) errors.push(`plugins/${id}.json: uma entrada deste repositório precisa ter o código em official/${id}`)
    if (isOfficial(entry) && !isOfficial(before) && before) errors.push(`plugins/${id}.json: um plugin de fora não vira oficial pela entrada`)
    if (!owners) errors.push(`${id}: falta owners/${id}.json`)
    else errors.push(...checkOwners(id, owners))
    const prefix = reserved.find((p) => id.startsWith(p))
    if (prefix) review.push(`${id}: prefixo reservado ${prefix}`)
    if (!before) {
      review.push(`${id}: plugin novo no índice (primeira submissão)`)
      const near = allIds.filter((other) => other !== id && distance(other, id) <= 2)
      if (near.length) review.push(`${id}: parecido com ${near.join(', ')}`)
    } else {
      if (!ownersBefore?.maintainers?.includes(author)) review.push(`${id}: ${author} não está em owners/${id}.json`)
      if (!same(ownersBefore, owners)) review.push(`${id}: muda os donos`)
      if (!same(before.publicKey, entry.publicKey)) review.push(`${id}: troca a chave do autor`)
      if (!same(before.repository, entry.repository)) review.push(`${id}: troca o repositório`)
      for (const field of ['name', 'summary', 'author', 'license', 'categories', 'homepage', 'unmaintained']) {
        if (!same(before[field], entry[field])) review.push(`${id}: muda ${field}`)
      }
    }
    const previous = new Map((before?.versions ?? []).map((v) => [v.version, v]))
    for (const v of entry.versions ?? []) {
      const old = previous.get(v.version)
      previous.delete(v.version)
      if (!old) {
        versions.push({ id, version: v.version })
        const base = latest(before)
        if (base) {
          const wider = widerPermissions(base.permissions, v.permissions)
          if (wider.length) review.push(`${id}@${v.version}: pede mais que a ${base.version} (${wider.join(', ')})`)
        } else if (v.permissions?.network?.includes('*') || v.permissions?.connectorCredentials) {
          review.push(`${id}@${v.version}: pede rede livre ou as credenciais do conector`)
        }
        errors.push(...collisions(id, v, allIds.map((other) => (other === id ? null : read('head', `plugins/${other}.json`))).filter(Boolean)).map((c) => `${id}@${v.version}: ${c}`))
        continue
      }
      const changed = IMMUTABLE.filter((f) => !same(old[f], v[f]))
      if (changed.length) errors.push(`${id}@${v.version}: uma versão publicada não muda (${changed.join(', ')}); publique uma versão nova`)
      else if (!same(old, v)) review.push(`${id}@${v.version}: muda yanked, approvedBy ou approvedAt`)
    }
    for (const gone of previous.keys()) review.push(`${id}@${gone}: versão removida (prefira yanked)`)
    for (const path of files) {
      const data = dataPath(path)
      if (data?.kind === 'signature' && data.id === id && !versions.some((v) => v.version === data.version)) review.push(`${path}: assinatura de uma versão que não é nova`)
    }
  }
  return { errors, review, versions, official: [...official] }
}

// As mesmas do plugin-index-entry.json do VVPost: ferramenta (um programa que o agente opera), kit (compõe ferramentas
// para um fluxo de trabalho), midia (áudio, vídeo e imagem) e agente (CLI de agente para o VVBuilder).
export const CATEGORIES = ['protocolo', 'no', 'documentacao', 'diagramas', 'banco-de-dados', 'ferramenta', 'kit', 'midia', 'agente', 'outro']
const META = ['summary', 'categories', 'license', 'homepage']

/**
 * A entrada do índice de um plugin oficial com mais uma versão. manifest: o vvpost-plugin.json;
 * meta: o official/<id>/catalogo.json (opcional: summary, categories, license, homepage);
 * version: a versão que o `vvpost plugin build --json -` devolve; publicKey: a chave da curadoria.
 * Devolve { entry, problems }: com problemas, a versão não entra.
 */
export function officialEntry({ id, manifest, meta = {}, previous = null, version, publicKey }) {
  const problems = []
  if (!ID.test(id)) problems.push(`official/${id}: id inválido`)
  if (manifest.id !== id) problems.push(`official/${id}: o id do manifesto (${manifest.id}) precisa ser o nome da pasta`)
  if (previous && !isOfficial(previous)) problems.push(`official/${id}: plugins/${id}.json já é de um plugin de fora`)
  if (previous?.versions?.some((v) => v.version === version.version)) problems.push(`official/${id}: a versão ${version.version} já está no índice`)
  if (version.path !== `official/${id}`) problems.push(`official/${id}: montado de ${version.path ?? 'outra pasta'}, não de official/${id}`)
  if (!/^[0-9a-f]{40}$/.test(version.commit ?? '')) problems.push(`official/${id}: montado sem commit (a pasta tinha mudanças fora do Git)`)
  const { fields, problems: metaProblems } = officialFields({ id, manifest, meta, previous })
  problems.push(...metaProblems)
  const entry = { ...fields, publicKey, versions: [...(previous?.versions ?? []), version] }
  return { entry, problems }
}

/** Os campos da entrada que vêm do manifesto e do catalogo.json, sem a chave nem as versões. */
function officialFields({ id, manifest, meta, previous }) {
  const problems = []
  const extra = Object.keys(meta).filter((k) => k !== '$schema' && !META.includes(k))
  if (extra.length) problems.push(`official/${id}/catalogo.json: campo desconhecido ${extra.join(', ')}`)
  const summary = meta.summary ?? manifest.description
  if (!summary) problems.push(`official/${id}: falta o resumo (summary no catalogo.json ou description no manifesto)`)
  else if (summary.length > 200) problems.push(`official/${id}: o resumo passa de 200 caracteres`)
  const categories = meta.categories ?? previous?.categories ?? []
  if (!Array.isArray(categories) || categories.length > 5 || categories.some((c) => !CATEGORIES.includes(c))) problems.push(`official/${id}/catalogo.json: categories aceita até 5 de ${CATEGORIES.join(', ')}`)
  const fields = {
    id,
    name: manifest.name,
    summary: summary ?? '',
    author: { name: 'VVPost', github: 'victorverdoodt' },
    repository: REPO,
    homepage: meta.homepage ?? `${REPO}/tree/main/official/${id}`,
    license: meta.license ?? previous?.license ?? 'MIT',
    ...(categories.length && { categories })
  }
  return { fields, problems }
}

/**
 * A entrada de um plugin oficial já no índice com o resumo, as categorias, a licença e a página do catalogo.json de hoje,
 * sem versão nova: esses campos ficam fora da assinatura de cada versão (o index.json inteiro é assinado ao publicar),
 * então a mudança vale sem montar de novo. O nome segue o manifesto da versão publicada.
 * Devolve { entry, problems }; entry é null quando nada muda.
 */
export function officialRefresh({ id, manifest, meta = {}, previous }) {
  if (!previous || !isOfficial(previous)) return { entry: null, problems: [] }
  const { fields, problems } = officialFields({ id, manifest, meta, previous })
  if (problems.length) return { entry: null, problems }
  const changed = ['summary', 'categories', 'license', 'homepage'].filter((k) => !same(previous[k], fields[k]))
  if (!changed.length) return { entry: null, problems: [] }
  const entry = { ...previous }
  for (const k of changed) {
    if (fields[k] === undefined) delete entry[k]
    else entry[k] = fields[k]
  }
  return { entry, problems: [], changed }
}
