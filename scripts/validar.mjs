#!/usr/bin/env node
// Confere um PR do índice. Uso:
//   node scripts/validar.mjs --base <ref> [--head <ref>] --author <login> [--cli <cli.js>] [--decision <arquivo>]
// Sem --cli, não monta os plugins (o rotular.mjs usa assim, no contexto confiável, só para decidir).
// Lê os arquivos por `git show <ref>:<caminho>`: nada do PR roda aqui além do `vvpost plugin check-entry`,
// que só busca, monta e confere.
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { decide, officialEntry, officialRefresh } from './regras.mjs'

const { values } = parseArgs({
  options: { base: { type: 'string' }, head: { type: 'string', default: 'HEAD' }, author: { type: 'string' }, cli: { type: 'string' }, decision: { type: 'string' } }
})
if (!values.base || !values.author) {
  console.error('uso: validar.mjs --base <ref> [--head <ref>] --author <login> [--cli <cli.js>] [--decision <arquivo>]')
  process.exit(2)
}
const refs = { base: values.base, head: values.head }
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })

const cache = new Map()
function read(side, path) {
  const key = `${side}:${path}`
  if (!cache.has(key)) {
    let text = null
    try {
      text = git('show', `${refs[side]}:${path}`)
    } catch {
      text = null
    }
    let doc = null
    if (text !== null) {
      try {
        doc = JSON.parse(text)
      } catch (err) {
        doc = { __invalid: `${path}: JSON inválido (${err.message})` }
      }
    }
    cache.set(key, doc)
  }
  return cache.get(key)
}

const mergeBase = git('merge-base', refs.base, refs.head).trim()
const files = git('diff', '--name-only', '--no-renames', mergeBase, refs.head).split('\n').filter(Boolean)
const list = (ref, dir) => git('ls-tree', '--name-only', `${ref}:${dir}`).split('\n').filter((f) => f.endsWith('.json'))
const allIds = list(refs.head, 'plugins').map((f) => f.replace(/\.json$/, ''))
const reserved = read('base', 'reserved.json')?.prefixes ?? []

const result = decide({ files, read, author: values.author, reserved, allIds })
for (const path of files.filter((f) => f.endsWith('.json'))) {
  const doc = read('head', path)
  if (doc?.__invalid) result.errors.push(doc.__invalid)
}

// Monta cada versão nova a partir do commit dela e confere contra a entrada.
const built = []
if (values.cli && result.errors.length === 0) {
  const work = mkdtempSync(join(tmpdir(), 'indice-'))
  const byId = new Map()
  for (const v of result.versions) byId.set(v.id, [...(byId.get(v.id) ?? []), v.version])
  for (const [id, versions] of byId) {
    // A entrada e as assinaturas da cabeça do PR, numa pasta à parte.
    const entryFile = join(work, 'plugins', `${id}.json`)
    mkdirSync(dirname(entryFile), { recursive: true })
    writeFileSync(entryFile, git('show', `${refs.head}:plugins/${id}.json`))
    for (const version of versions) {
      const sig = `signatures/${id}/${version}.sig.json`
      try {
        const text = git('show', `${refs.head}:${sig}`)
        mkdirSync(dirname(join(work, sig)), { recursive: true })
        writeFileSync(join(work, sig), text)
      } catch {
        // Sem assinatura: o check-entry diz se a entrada exige.
      }
    }
    const run = spawnSync(process.execPath, [values.cli, 'plugin', 'check-entry', entryFile, ...versions, '--signatures', join(work, 'signatures'), '--json', '-'], {
      encoding: 'utf8',
      env: { ...process.env, VVPOST_LOCALE: 'pt-BR' },
      maxBuffer: 16 * 1024 * 1024,
      timeout: 15 * 60 * 1000
    })
    let report
    try {
      report = JSON.parse(run.stdout)
    } catch {
      result.errors.push(`${id}: check-entry falhou (${(run.stderr || run.stdout || `saída ${run.status}`).trim().split('\n').slice(-3).join(' ')})`)
      continue
    }
    if (!report.versions) {
      result.errors.push(`${id}: ${run.stdout.trim()}`)
      continue
    }
    for (const v of report.versions) {
      built.push({ id, ...v })
      if (!v.ok) result.errors.push(...v.problems.map((p) => `${id}@${v.version}: ${p}`))
      if (v.installScripts?.length) result.review.push(`${id}@${v.version}: dependências com script de instalação (não rodam): ${v.installScripts.join(', ')}`)
    }
  }
}

// Plugins oficiais mudados no PR: monta cada um como o workflow Oficiais vai montar e roda os testes dele.
// Só no Validar (sem escrita), com a cabeça do PR no diretório de trabalho.
const officialBuilt = []
if (values.cli && result.errors.length === 0) {
  for (const id of result.official) {
    const dir = join('official', id)
    if (!existsSync(join(dir, 'vvpost-plugin.json'))) {
      if (existsSync(dir)) result.errors.push(`official/${id}: falta vvpost-plugin.json`)
      else result.review.push(`official/${id}: pasta removida`)
      continue
    }
    // Só o catalogo.json mudou: entra sem versão nova (o Oficiais leva à entrada), então só confere os campos.
    if (files.filter((f) => f.startsWith(`${dir}/`)).every((f) => f === `${dir}/catalogo.json`)) {
      const manifest = JSON.parse(readFileSync(join(dir, 'vvpost-plugin.json'), 'utf8'))
      const meta = existsSync(join(dir, 'catalogo.json')) ? JSON.parse(readFileSync(join(dir, 'catalogo.json'), 'utf8')) : {}
      const previous = read('head', `plugins/${id}.json`)
      if (previous?.versions?.some((v) => v.version === manifest.version)) {
        result.errors.push(...officialRefresh({ id, manifest, meta, previous }).problems)
        officialBuilt.push({ id, version: manifest.version, sha: null, tests: 'só o catalogo.json' })
        continue
      }
    }
    const out = mkdtempSync(join(tmpdir(), `oficial-${id}-`))
    const run = spawnSync(process.execPath, [values.cli, 'plugin', 'build', dir, '--out', join(out, 'build'), '--json', '-'], {
      encoding: 'utf8',
      env: { ...process.env, VVPOST_LOCALE: 'pt-BR' },
      maxBuffer: 16 * 1024 * 1024,
      timeout: 15 * 60 * 1000
    })
    let report
    try {
      report = JSON.parse(run.stdout)
    } catch {
      result.errors.push(`official/${id}: build falhou (${(run.stderr || run.stdout || `saída ${run.status}`).trim().split('\n').slice(-3).join(' ')})`)
      continue
    }
    // A mesma conta do workflow Oficiais, para o problema aparecer antes do merge.
    const manifest = JSON.parse(readFileSync(join(dir, 'vvpost-plugin.json'), 'utf8'))
    const meta = existsSync(join(dir, 'catalogo.json')) ? JSON.parse(readFileSync(join(dir, 'catalogo.json'), 'utf8')) : {}
    const { problems } = officialEntry({ id, manifest, meta, previous: read('head', `plugins/${id}.json`), version: report.version, publicKey: 'k' })
    result.errors.push(...problems.map((p) => (/já está no índice/.test(p) ? `${p}: suba a version do vvpost-plugin.json` : p)))
    const pkg = existsSync(join(dir, 'package.json')) ? JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) : null
    let tests = 'sem testes'
    if (pkg?.scripts?.test) {
      const npm = (args) => spawnSync('npm', args, { cwd: dir, encoding: 'utf8', timeout: 15 * 60 * 1000, maxBuffer: 16 * 1024 * 1024 })
      const install = existsSync(join(dir, 'package-lock.json')) ? npm(['ci', '--ignore-scripts', '--no-audit', '--no-fund']) : { status: 0 }
      const test = install.status === 0 ? npm(['test']) : install
      tests = test.status === 0 ? 'passam' : 'falham'
      if (test.status !== 0) result.errors.push(`official/${id}: os testes falham (${(test.stderr || test.stdout || '').trim().split('\n').slice(-3).join(' ')})`)
    }
    officialBuilt.push({ id, version: report.version.version, sha: report.version.artifactSha256, tests })
  }
}

const auto = result.errors.length === 0 && result.review.length === 0 && (result.versions.length > 0 || result.official.length > 0)
const lines = [
  '## Validação do índice',
  '',
  result.errors.length ? '**Não passa.**' : auto ? '**Passa e entra sozinho** (mudança de um dono, sem nada que peça um mantenedor).' : '**Passa e espera um mantenedor.**',
  ''
]
if (result.errors.length) lines.push('### Problemas', '', ...result.errors.map((e) => `- ${e}`), '')
if (result.review.length) lines.push('### Para o mantenedor revisar', '', ...result.review.map((r) => `- ${r}`), '')
if (built.length) {
  lines.push('### Versões montadas', '', '| Plugin | Versão | SHA-256 | Resultado |', '| --- | --- | --- | --- |')
  for (const b of built) lines.push(`| ${b.id} | ${b.version} | \`${(b.artifactSha256 ?? '').slice(0, 16)}…\` | ${b.ok ? 'confere' : 'não confere'} |`)
  lines.push('')
}
if (officialBuilt.length) {
  lines.push('### Plugins oficiais', '', 'A versão entra no índice sozinha depois do merge (workflow Oficiais).', '', '| Plugin | Versão | SHA-256 | Testes |', '| --- | --- | --- | --- |')
  for (const b of officialBuilt) lines.push(`| ${b.id} | ${b.version} | ${b.sha ? `\`${b.sha.slice(0, 16)}…\`` : '—'} | ${b.tests} |`)
  lines.push('')
}
const report = lines.join('\n')
console.log(report)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`)
if (values.decision) writeFileSync(values.decision, `${JSON.stringify({ ok: result.errors.length === 0, auto, errors: result.errors, review: result.review, versions: result.versions, official: result.official }, null, 2)}\n`)
process.exit(result.errors.length ? 1 : 0)
