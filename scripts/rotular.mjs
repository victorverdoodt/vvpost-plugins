#!/usr/bin/env node
// Roda depois do Validar, no contexto confiável (workflow_run, com escrita): acha o PR pela cabeça que o
// Validar conferiu, decide de novo com as regras da branch principal (sem montar nada e sem rodar código
// do PR) e, se a versão pode entrar sozinha, rotula e faz o merge. Senão, rotula para um mantenedor.
import { execFileSync } from 'node:child_process'

const { GITHUB_REPOSITORY: repo, GITHUB_TOKEN: token, HEAD_SHA: headSha, CONCLUSION: conclusion } = process.env
const api = async (method, path, body) => {
  const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
    ...(body && { body: JSON.stringify(body) })
  })
  const text = await res.text()
  return { status: res.status, data: text ? JSON.parse(text) : null }
}

const open = (await api('GET', '/pulls?state=open&per_page=100')).data ?? []
const pr = open.find((p) => p.head.sha === headSha)
if (!pr) {
  console.log(`nenhum PR aberto com a cabeça ${headSha}`)
  process.exit(0)
}
const label = async (name, color, description) => {
  await api('POST', '/labels', { name, color, description })
  await api('POST', `/issues/${pr.number}/labels`, { labels: [name] })
}
const unlabel = (name) => api('DELETE', `/issues/${pr.number}/labels/${encodeURIComponent(name)}`)

if (conclusion !== 'success') {
  console.log(`#${pr.number}: o Validar terminou com ${conclusion}; nada a fazer`)
  process.exit(0)
}

execFileSync('git', ['fetch', '-q', 'origin', `+refs/pull/${pr.number}/head:refs/remotes/pr/head`])
const actual = execFileSync('git', ['rev-parse', 'refs/remotes/pr/head'], { encoding: 'utf8' }).trim()
if (actual !== headSha) {
  console.log(`#${pr.number}: a cabeça mudou desde o Validar (${actual}); espera a próxima rodada`)
  process.exit(0)
}
let decision
try {
  execFileSync(process.execPath, ['scripts/validar.mjs', '--base', `origin/${pr.base.ref}`, '--head', 'refs/remotes/pr/head', '--author', pr.user.login, '--decision', 'decisao.json'], { stdio: 'inherit' })
} catch {
  // A saída 1 (erros) já foi pega pelo Validar; aqui só o arquivo importa.
}
try {
  decision = JSON.parse(execFileSync('cat', ['decisao.json'], { encoding: 'utf8' }))
} catch {
  console.log('sem decisão')
  process.exit(1)
}

if (!decision.ok) process.exit(0)
if (!decision.auto) {
  await unlabel('auto-merge')
  await label('precisa-revisao', 'd93f0b', 'Espera a revisão de um mantenedor')
  console.log(`#${pr.number}: espera um mantenedor`)
  process.exit(0)
}
await unlabel('precisa-revisao')
await label('auto-merge', '0e8a16', 'Mudança de um dono, sem nada que peça um mantenedor')
const merged = await api('PUT', `/pulls/${pr.number}/merge`, { merge_method: 'squash', sha: headSha })
console.log(`#${pr.number}: merge ${merged.status === 200 ? 'feito' : `recusado (${merged.status} ${merged.data?.message ?? ''})`}`)
// Um merge feito pelo GITHUB_TOKEN não dispara o push: o Publicar é chamado à mão.
if (merged.status === 200) {
  // Código oficial mudou: o Oficiais monta a versão nova, grava no índice e chama o Publicar.
  const workflow = decision.official?.length ? 'oficiais.yml' : 'publicar.yml'
  const dispatch = await api('POST', `/actions/workflows/${workflow}/dispatches`, { ref: pr.base.ref })
  console.log(`${workflow}: ${dispatch.status === 204 ? 'disparado' : `não disparou (${dispatch.status})`}`)
}
