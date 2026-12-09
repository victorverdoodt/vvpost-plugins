#!/usr/bin/env node
// A matriz noturna de compatibilidade (compatibilidade.yml). Junta as rodadas de `vvpost plugin index compat`
// (uma por canal: release e next) no compat.json, que o publicar.mjs publica ao lado do index.json e
// o VVPost mostra como o selo "testado com". Também lista o que quebra na próxima versão para abrir as issues.
//
//   node scripts/compat.mjs merge compat.json rodada-release.json rodada-next.json
//   node scripts/compat.mjs issues compat.json saida/  # saida/<n>.title e saida/<n>.md de cada quebra
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const CHANNELS = ['release', 'next']

/** Uma rodada válida: o formato de `vvpost plugin index compat --json -`. */
export function validRun(run) {
  return (
    !!run &&
    typeof run === 'object' &&
    typeof run.vvpost === 'string' &&
    CHANNELS.includes(run.channel) &&
    typeof run.checkedAt === 'string' &&
    !!run.results &&
    typeof run.results === 'object' &&
    Object.values(run.results).every((v) => typeof v === 'string')
  )
}

/** Fica a rodada mais nova de cada canal; rodada que falhou (sem JSON) não apaga a anterior. */
export function mergeRuns(current, runs) {
  const all = [...(current?.compatibility ?? []), ...runs.filter(validRun)]
  const newest = new Map()
  for (const run of all) {
    const seen = newest.get(run.channel)
    if (!seen || run.checkedAt > seen.checkedAt) newest.set(run.channel, run)
  }
  const compatibility = CHANNELS.filter((c) => newest.has(c)).map((c) => {
    const { vvpost, channel, checkedAt, results, skipped } = newest.get(c)
    return { vvpost, channel, checkedAt, results, ...(skipped && Object.keys(skipped).length && { skipped }) }
  })
  return { compatibility }
}

/** O que a próxima versão quebra e a release carrega (ou não testou): vira issue antes da release. */
export function breaks(doc) {
  const next = doc.compatibility?.find((c) => c.channel === 'next')
  const release = doc.compatibility?.find((c) => c.channel === 'release')
  if (!next) return []
  return Object.entries(next.results)
    .filter(([key, result]) => result !== 'ok' && release?.results[key] !== result)
    .map(([key, reason]) => {
      const at = key.lastIndexOf('@')
      return { id: key.slice(0, at), version: key.slice(at + 1), vvpost: next.vvpost, reason }
    })
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))

/** O título e o corpo da issue de uma quebra, citando o autor pelo GitHub da entrada. */
export function issueFor(q, github) {
  const title = `Compatibilidade: ${q.id}@${q.version} quebra no VVPost ${q.vvpost}`
  const body = [
    `${github ? `@${github}, a` : 'A'} rodada noturna montou \`${q.id}@${q.version}\` do commit fixado e não conseguiu carregar na próxima versão do VVPost (${q.vvpost}, a main):`,
    '',
    '```',
    q.reason,
    '```',
    '',
    'A release atual carrega. Para reproduzir, num checkout deste índice e com o VVPost da main: `vvpost plugin index compat . --channel next`. Publique uma versão nova antes da release.',
    ''
  ].join('\n')
  return { title, body }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [action, target, ...inputs] = process.argv.slice(2)
  if (action === 'merge') {
    const runs = []
    for (const file of inputs) {
      try {
        const run = readJson(file)
        if (validRun(run)) runs.push(run)
        else console.error(`${file}: não é uma rodada do vvpost plugin index compat; ignorada`)
      } catch (err) {
        console.error(`${file}: ${err.message}; ignorada`)
      }
    }
    const merged = mergeRuns(existsSync(target) ? readJson(target) : null, runs)
    writeFileSync(target, `${JSON.stringify(merged, null, 2)}\n`)
    console.log(`${target}: ${merged.compatibility.map((c) => `${c.channel} ${c.vvpost}`).join(', ') || 'sem rodadas'}`)
  } else if (action === 'issues') {
    const out = inputs[0] ?? 'issues'
    mkdirSync(out, { recursive: true })
    const list = existsSync(target) ? breaks(readJson(target)) : []
    list.forEach((q, n) => {
      const file = join('plugins', `${q.id}.json`)
      const github = existsSync(file) ? readJson(file).author?.github : undefined
      const { title, body } = issueFor(q, github)
      writeFileSync(join(out, `${n}.title`), title)
      writeFileSync(join(out, `${n}.md`), body)
    })
    console.log(`${list.length} quebra(s) na próxima versão`)
  } else {
    console.error('uso: compat.mjs merge <compat.json> <rodada.json>... | issues <compat.json> <pasta>')
    process.exit(2)
  }
}
