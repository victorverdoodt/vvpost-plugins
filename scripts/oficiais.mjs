#!/usr/bin/env node
// Põe no índice cada versão nova dos plugins oficiais (official/<id>). Roda na main, depois do merge:
// para cada pasta cuja version do vvpost-plugin.json ainda não está em plugins/<id>.json, monta pelo
// `vvpost plugin build` a partir do commit atual, assina com a chave da curadoria e grava a entrada,
// a assinatura e, na primeira vez, owners/<id>.json. Sem versão nova, leva ao índice o que mudou no catalogo.json
// (resumo, categorias, licença e página), sem montar. Uso:
//   node scripts/oficiais.mjs --cli <cli.js> --key <chave.pem> [--dry-run]
import { execFileSync, spawnSync } from 'node:child_process'
import { createPrivateKey, createPublicKey } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { officialEntry, officialRefresh } from './regras.mjs'

const { values } = parseArgs({ options: { cli: { type: 'string' }, key: { type: 'string' }, 'dry-run': { type: 'boolean' } } })
if (!values.cli || !values.key) {
  console.error('uso: oficiais.mjs --cli <cli.js> --key <chave.pem> [--dry-run]')
  process.exit(2)
}
const MAINTAINER = 'victorverdoodt'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const readJson = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null)
const writeJson = (path, doc) => writeFileSync(path, `${JSON.stringify(doc, null, 2)}\n`)

if (git('status', '--porcelain')) throw new Error('a árvore tem mudanças: o build precisa do commit limpo')
const key = createPrivateKey(readFileSync(values.key, 'utf8'))
const publicKey = createPublicKey(key).export({ format: 'der', type: 'spki' }).subarray(12).toString('base64')

const ids = existsSync('official') ? readdirSync('official', { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join('official', d.name, 'vvpost-plugin.json'))).map((d) => d.name).sort() : []
const added = []
const updated = []
const failed = []
for (const id of ids) {
  const dir = join('official', id)
  const manifest = readJson(join(dir, 'vvpost-plugin.json'))
  const previous = readJson(join('plugins', `${id}.json`))
  if (previous?.versions?.some((v) => v.version === manifest.version)) {
    const { entry, problems, changed } = officialRefresh({ id, manifest, meta: readJson(join(dir, 'catalogo.json')) ?? {}, previous })
    if (problems.length) failed.push(...problems)
    else if (entry) {
      if (!values['dry-run']) writeJson(join('plugins', `${id}.json`), entry)
      updated.push(id)
      console.log(`${id}: ${changed.join(', ')} do catalogo.json`)
    }
    continue
  }
  const out = mkdtempSync(join(tmpdir(), `oficial-${id}-`))
  const run = spawnSync(process.execPath, [values.cli, 'plugin', 'build', dir, '--out', join(out, 'build'), '--key', values.key, '--json', '-'], {
    encoding: 'utf8',
    env: { ...process.env, VVPOST_LOCALE: 'pt-BR' },
    maxBuffer: 16 * 1024 * 1024,
    timeout: 15 * 60 * 1000
  })
  let report
  try {
    report = JSON.parse(run.stdout)
  } catch {
    failed.push(`${id}: build falhou (${(run.stderr || run.stdout || `saída ${run.status}`).trim().split('\n').slice(-3).join(' ')})`)
    continue
  }
  const { entry, problems } = officialEntry({ id, manifest, meta: readJson(join(dir, 'catalogo.json')) ?? {}, previous, version: report.version, publicKey })
  if (problems.length) {
    failed.push(...problems)
    continue
  }
  if (!values['dry-run']) {
    mkdirSync(join('signatures', id), { recursive: true })
    copyFileSync(join(report.dir, 'vvpost-plugin.sig.json'), join('signatures', id, `${report.version.version}.sig.json`))
    writeJson(join('plugins', `${id}.json`), entry)
    if (!existsSync(join('owners', `${id}.json`))) writeJson(join('owners', `${id}.json`), { id, maintainers: [MAINTAINER] })
  }
  added.push(`${id}@${report.version.version}`)
  console.log(`${id}@${report.version.version}: ${report.version.artifactSha256}`)
}

const summary = [
  '## Plugins oficiais',
  '',
  added.length ? `Entram no índice: ${added.join(', ')}.` : 'Nenhuma versão nova.',
  ...(updated.length ? ['', `Catálogo atualizado sem versão nova: ${updated.join(', ')}.`] : []),
  ...(failed.length ? ['', '### Não entraram', '', ...failed.map((f) => `- ${f}`)] : []),
  ''
].join('\n')
console.log(summary)
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, summary, { flag: 'a' })
if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `added=${added.join(' ')}\nupdated=${updated.join(' ')}\n`, { flag: 'a' })
process.exit(failed.length ? 1 : 0)
