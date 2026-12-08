// O README de cada versão, publicado ao lado do index.json (readmes/<id>/<versão>.md): o VVPost mostra no detalhe do
// plugin, sem clonar. Vem do repositório no commit da versão (o README.md da pasta do plugin); um plugin sem README
// ganha um gerado da entrada e do manifesto naquele commit, com o que ele traz e pede.
import { execFileSync } from 'node:child_process'
import { REPO } from './regras.mjs'

export const MAX_README_BYTES = 512 * 1024
const NAMES = ['README.md', 'readme.md', 'README.pt-BR.md']

/** O arquivo do commit neste repositório (plugins oficiais), ou null. */
export function gitShow(commit, file, cwd = process.cwd()) {
  try {
    return execFileSync('git', ['show', `${commit}:${file}`], { cwd, maxBuffer: MAX_README_BYTES * 2, stdio: ['ignore', 'pipe', 'ignore'] })
  } catch {
    return null
  }
}

/** O arquivo no GitHub naquele commit (raw.githubusercontent.com), ou null. */
export async function rawGithub(repository, commit, file) {
  const m = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/.exec(repository)
  if (!m) return null
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/${commit}/${file}`, { signal: AbortSignal.timeout(15_000) })
    if (!res.ok) return null
    const bytes = Buffer.from(await res.arrayBuffer())
    return bytes.length > MAX_README_BYTES ? null : bytes
  } catch {
    return null
  }
}

const KIND = { nodes: 'nó', adapters: 'protocolo', exporters: 'exportador', publishers: 'publicador', extractors: 'extrator', iconPacks: 'ícones', pages: 'página' }

/** README gerado para o plugin que não tem um: nome, resumo (a description inteira do manifesto), o que traz e pede. */
export function generatedReadme(entry, version, manifest) {
  const lines = [`# ${entry.name}`, '', manifest?.description || entry.summary, '']
  const brings = Object.entries(version.contributes ?? {}).flatMap(([k, names]) => names.map((n) => `- ${KIND[k] ?? k} \`${n}\``))
  if (brings.length) lines.push('## O que traz', '', ...brings, '')
  const net = version.permissions?.network ?? []
  lines.push('## Permissões', '', net.length ? `- rede: ${net.map((n) => `\`${n}\``).join(', ')}` : '- sem rede própria')
  if (version.permissions?.connectorCredentials) lines.push('- recebe as credenciais do conector')
  lines.push('')
  if (entry.homepage) lines.push(`Mais em [${entry.homepage.replace(/^https:\/\//, '')}](${entry.homepage}).`, '')
  lines.push(`_README gerado pelo índice: o plugin não tem um README no commit \`${version.commit.slice(0, 12)}\`._`, '')
  return Buffer.from(lines.join('\n'))
}

/** O README de uma versão: o do commit (oficial pelo git, os outros pelo GitHub) ou o gerado. */
export async function readmeFor(entry, version, { show = gitShow, raw = rawGithub } = {}) {
  const dir = version.path && version.path !== '.' ? `${version.path}/` : ''
  const self = entry.repository === REPO || entry.repository === `${REPO}.git`
  for (const name of NAMES) {
    const bytes = self ? show(version.commit, dir + name) : await raw(entry.repository, version.commit, dir + name)
    if (bytes && bytes.length <= MAX_README_BYTES) return { bytes, from: 'repositorio' }
  }
  const manifestBytes = self ? show(version.commit, `${dir}vvpost-plugin.json`) : await raw(entry.repository, version.commit, `${dir}vvpost-plugin.json`)
  let manifest = null
  try {
    manifest = manifestBytes ? JSON.parse(manifestBytes.toString('utf8')) : null
  } catch {
    manifest = null
  }
  return { bytes: generatedReadme(entry, version, manifest), from: 'gerado' }
}
