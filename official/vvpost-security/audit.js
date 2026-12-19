'use strict'
const core = require('./report')
const gov = require('./governance')
const tools = { gitleaks: 'Gitleaks', osv: 'OSV', trivy: 'Trivy', baseline: 'Baseline' }
async function scan(ctx, tool) {
  if (!Object.hasOwn(tools, tool)) throw Error('INVALID_TOOL')
  const local = tool === 'baseline'
  const args = local ? ['python3', '-I', '/opt/check.py'] : ['python3', '-I', '/opt/runner.py', tool]
  const r = await ctx.tools.run(tool, args)
  if (r.truncated) throw Error('LIMIT')
  const result = JSON.parse(r.stdout)
  if (r.code !== 0 || result.error) throw Error(result.error || 'UNAVAILABLE')
  const source = tools[tool]
  const parsed = core.parse(result)
  return {
    ...parsed,
    source,
    checks: local ? result.checks : [{ name: source, passed: !parsed.items.length }],
    version: result.version,
    files: result.files,
    db: result.db,
  }
}
async function change(ctx, data, op) {
  if (op.type === 'scan' || op.type === 'baseline') {
    const tool = op.type === 'baseline' ? 'baseline' : op.tool
    if (!Object.hasOwn(tools, tool)) throw Error('INVALID_TOOL')
    let result
    try {
      result = await scan(ctx, tool)
    } catch (e) {
      const code = ['NUGET_UNRESOLVED', 'NO_INPUT', 'LIMIT', 'INCOMPLETE', 'STALE_DB'].includes(e.message) ? e.message : 'UNAVAILABLE'
      return core.update(data, { type: 'failure', source: tools[tool], code })
    }
    return core.update(data, { type: 'add', slot: tool === 'baseline' ? 'default' : 'local', local: result })
  }
  if (op.type === 'proof' || op.type === 'failure') throw Error('INVALID_ACTION')
  return core.update(data, { ...op, local: undefined, info: undefined })
}
async function refresh(ctx, data, id, response, revision) {
  const v = core.view(core.state(data))
  const x = v.items.find((x) => x.id === id),
    old = v.jobs[id],
    j = response?.job
  if (!x || !old || j?.id !== old.job || (old.repo && j.repo !== old.repo) || j.title !== 'Segurança · ' + id)
    throw Error('JOB_MISMATCH')
  const info = gov.jobInfo(j)
  if ((old.agent && old.agent !== info.agent) || (info.agent && v.triage[id]?.agent === info.agent))
    throw Error('INDEPENDENT_AGENT_REQUIRED')
  const remote = j.result?.delivery?.security
  const expected = { 'Baseline:default': x.rule, 'OSV:local': 'osv', 'Gitleaks:local': 'gitleaks', 'Trivy:local': 'trivy' }[
    x.source
  ]
  let origin = 'local'
  let proof
  if (j.status === 'delivered') {
    if (!info.ok || !info.commit) proof = 'missing-tests'
    else if (
      remote &&
      expected &&
      remote.control === expected &&
      remote.commit === info.commit &&
      ['passed', 'failed'].includes(remote.status)
    ) {
      proof = remote.status
      origin = 'worker'
    } else if (!expected) proof = 'external-report'
    else if (revision !== info.commit) proof = 'waiting-checkout'
    else {
      const tool = Object.keys(tools).find(
        (k) =>
          tools[k] === x.source.split(':')[0] &&
          (k === 'baseline' ? x.source === 'Baseline:default' : x.source.endsWith(':local')),
      )
      if (!tool) proof = 'external-report'
      else {
        try {
          const result = await scan(ctx, tool)
          const covered = tool !== 'baseline' || result.checks.some((c) => c.name === x.rule)
          proof = !covered
            ? 'missing-control'
            : result.items.some((i) => i.rule === x.rule && i.file === x.file)
              ? 'failed'
              : 'passed'
        } catch {
          proof = 'unavailable'
        }
      }
    }
  }
  if (
    old.status === j.status &&
    old.commit === info.commit &&
    old.proof?.status === proof &&
    (!proof || old.proof?.origin === origin) &&
    JSON.stringify(old.tests) === JSON.stringify(info.tests)
  )
    return null
  const s = core.update(data, { type: 'job', job: j.id, id, status: j.status, info })
  delete s.jobs[id].proof
  return proof ? core.update(s, { type: 'proof', id, job: j.id, proof, origin }) : s
}
module.exports = { scan, change, refresh, tools }
