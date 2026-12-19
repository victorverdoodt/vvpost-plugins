'use strict'
const gov = require('./governance')
const { createHash } = require('node:crypto')
const hash = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 24)
const levels = ['info', 'low', 'medium', 'high', 'critical']
const presets = { off: null, basic: 'critical', recommended: 'high', strict: 'medium', custom: 'high' }
const categories = ['secrets', 'dependencies', 'configuration', 'code']
const token = (x, fallback) => (typeof x === 'string' && /^[\w.:-]{1,70}$/.test(x) ? x : fallback)
function pathOf(x) {
  const value = String(x || '')
    .replaceAll('\\', '/')
    .replace(/^\.\//, '')
    .replace(/^\/work\//, '')
  return /^[\p{L}\p{N}_./ @+-]{1,180}$/u.test(value) && !value.startsWith('/') && !value.split('/').includes('..')
    ? value
    : ''
}
function severity(v) {
  const n = Number(v)
  if (String(v ?? '').trim() && Number.isFinite(n) && n >= 0 && n <= 10)
    return n >= 9 ? 'critical' : n >= 7 ? 'high' : n >= 4 ? 'medium' : n > 0 ? 'low' : 'info'
  const s = String(v || '').toLowerCase()
  if (levels.includes(s)) return s
  return (
    { error: 'high', warning: 'medium', note: 'info', moderate: 'medium', crítica: 'critical', alta: 'high', baixa: 'low' }[
      s
    ] || 'unknown'
  )
}
function parse(raw) {
  if (typeof raw === 'string') {
    if (raw.length > 4000000) throw Error('REPORT_TOO_LARGE')
    if (/^\s*#\s+/.test(raw)) {
      raw = gov.external(raw)
    } else {
      try {
        raw = JSON.parse(raw)
      } catch {
        throw Error('INVALID_JSON')
      }
    }
  }
  if (!raw || typeof raw !== 'object' || raw.error || raw.errors?.length) throw Error('INVALID_REPORT')
  if (
    raw?.finding ||
    (raw?.target_path && raw?.title) ||
    (Array.isArray(raw) &&
      raw.length &&
      raw.every((x) => x?.finding || (x?.target_path && x?.title) || (typeof x === 'string' && /^\s*#\s+/.test(x))))
  )
    raw = gov.external(raw)
  const items = new Map()
  let source = ''
  let count = 0
  function add(rule, level, file, line, category = 'code', ref = '', tags = [], meta = null) {
    if (++count > 5000) throw Error('REPORT_TOO_LARGE')
    const item = {
      rule: token(rule, 'unclassified'),
      severity: severity(level),
      file: pathOf(file),
      line: Number.isSafeInteger(line) && line > 0 ? line : 0,
      category: categories.includes(category) ? category : 'code',
      tags: [
        ...new Set(
          [rule, ...(Array.isArray(tags) ? tags : [])]
            .map(String)
            .flatMap((x) => x.match(/\b(?:CWE-\d{1,5}|A(?:0[1-9]|10):20\d\d)\b/gi) || []),
        ),
      ].slice(0, 6),
    }
    item.tags = [...new Set(item.tags.map((t) => t.toUpperCase()))]
    item.mapped = gov.derive(item.tags)
    if (meta)
      item.meta = {
        ref: /^S[0-9]+(-F[0-9]+)?$/.test(meta.ref) ? meta.ref : '',
        confidence: token(meta.confidence, 'unknown'),
        decision: token(meta.decision, ''),
      }
    item.id = hash([source, item.rule, item.category, item.file, item.line, ref])
    const old = items.get(item.id)
    if (!old || levels.indexOf(item.severity) > levels.indexOf(old.severity)) items.set(item.id, item)
    if (items.size > 500) throw Error('TOO_MANY_FINDINGS')
  }
  if (Array.isArray(raw.runs)) {
    source = 'SARIF'
    if (!raw.runs.length) throw Error('NO_RUNS')
    for (const run of raw.runs) {
      if (run.invocations?.some((x) => x.executionSuccessful === false)) throw Error('INCOMPLETE_SCAN')
      const driver = run.tool?.driver
      const rules = new Map((driver?.rules || []).map((r) => [r.id, r]))
      for (const r of run.results) {
        const loc = r.locations?.[0]?.physicalLocation
        const meta = rules.get(r.ruleId)?.properties
        const category = /gitleaks/i.test(driver?.name) ? 'secrets' : /osv/i.test(driver?.name) ? 'dependencies' : 'code'
        add(
          r.ruleId,
          meta?.['security-severity'] ?? r.level,
          loc?.artifactLocation?.uri,
          loc?.region?.startLine,
          category,
          driver?.name,
          meta?.tags,
        )
      }
    }
  } else if (Array.isArray(raw.Results)) {
    source = 'Trivy'
    for (const r of raw.Results) {
      for (const v of r.Vulnerabilities || [])
        add(v.VulnerabilityID, v.Severity, r.Target, 0, 'dependencies', v.PkgName, v.CweIDs)
      for (const v of r.Misconfigurations || [])
        if (!v.Status || v.Status === 'FAIL') add(v.ID, v.Severity, r.Target, v.CauseMetadata?.StartLine, 'configuration')
      for (const v of r.Secrets || []) add(v.RuleID, v.Severity, r.Target, v.StartLine, 'secrets')
    }
  } else if (Array.isArray(raw.results) && raw.results.every((r) => Array.isArray(r.packages))) {
    source = 'OSV'
    for (const r of raw.results)
      for (const p of r.packages)
        for (const v of p.vulnerabilities || [])
          add(
            v.id,
            v.database_specific?.severity,
            r.source?.path,
            0,
            'dependencies',
            p.package?.name,
            v.database_specific?.cwe_ids,
          )
  } else if (Array.isArray(raw) && raw.every((v) => v.RuleID && v.File)) {
    source = 'Gitleaks'
    for (const v of raw) add(v.RuleID, 'high', v.File, v.StartLine, 'secrets')
  } else if (Array.isArray(raw.findings)) {
    source = raw.external ? 'OpenHack' : 'Review'
    for (const v of raw.findings) {
      if (!v?.ruleId && !v?.id) throw Error('INVALID_FINDING')
      add(v.ruleId || v.id, v.severity, v.file, v.line, v.category, v.ref || v.id, v.tags, v.meta)
    }
  } else throw Error('UNSUPPORTED_FORMAT')
  return { source, items: [...items.values()] }
}
function policy(preset = 'off', threshold = 'high') {
  if (!Object.hasOwn(presets, preset) || !levels.includes(threshold)) throw Error('INVALID_POLICY')
  return { preset, threshold: preset === 'custom' ? threshold : presets[preset], approval: preset === 'strict' }
}
function evaluate(report, p, reviews = {}, approved = false) {
  if (p.preset === 'off') return { status: 'disabled', blocked: 0 }
  if (!report) return { status: 'missing', blocked: 0 }
  const blocked = report.items.filter(
    (v) =>
      reviews[v.id]?.state !== 'dismissed' &&
      (v.severity === 'unknown' || levels.indexOf(v.severity) >= levels.indexOf(p.threshold)),
  ).length
  return { status: blocked ? 'blocked' : p.approval && !approved ? 'approval' : 'passed', blocked }
}
const actions = {
  secrets: 'Remova o dado do código, revogue a credencial e use o cofre. Valide com o responsável.',
  dependencies: 'Confira o aviso oficial e atualize a dependência ou o lockfile. Rode os testes de compatibilidade.',
  configuration: 'Revise a configuração, aplique o menor privilégio e confirme o comportamento esperado em teste.',
  code: 'Revise o contrato e a regra indicada. Crie um teste para o resultado permitido e um para o acesso negado.',
}
function state(s) {
  return {
    policy: s?.policy || policy(),
    history: s?.history || [],
    trend: s?.trend || [],
    links: s?.links || [],
    reports: s?.reports || {},
    jobs: s?.jobs || {},
    triage: s?.triage || {},
    exceptions: s?.exceptions || {},
    failures: s?.failures || {},
    archive: s?.archive || [],
    reviews: s?.reviews || {},
    approved: s?.approved || '',
  }
}
function view(s) {
  const reports = Object.values(s.reports)
  const items = reports.flatMap((r) =>
    r.items.map((x) => ({ ...x, mapped: gov.derive(x.tags), source: x.slot || r.source })),
  )
  const exceptions = Object.entries(s.exceptions).map(([id, e]) => ({ id, ...e, active: Date.parse(e.until) > Date.now() }))
  const exempt = new Set(exceptions.filter((e) => e.active).map((e) => e.id))
  const key = hash([reports.map((r) => r.digest), s.policy, s.reviews, exceptions, s.failures])
  const result = evaluate(
    reports.length ? { items: items.filter((x) => !exempt.has(x.id)) } : null,
    s.policy,
    s.reviews,
    key === s.approved,
  )
  const metrics = gov.metrics(s, items)
  if (s.policy.preset !== 'off' && metrics.requirements.some((x) => ['error', 'stale'].includes(x.status)))
    result.status = 'incomplete'
  const clusters = items.map((x) => ({ id: x.id, related: gov.similar(x, items) })).filter((x) => x.related.length)
  return {
    items,
    key,
    result,
    jobs: s.jobs,
    history: s.history,
    trend: s.trend,
    links: s.links,
    policy: s.policy,
    reviews: s.reviews,
    triage: s.triage,
    exceptions,
    archive: s.archive,
    failures: s.failures,
    clusters,
    ...metrics,
  }
}
function update(data, op) {
  const s = state(structuredClone(data))
  const current = view(s)
  const now = new Date().toISOString()
  const subject = current.items.find((x) => x.id === op.id)
  if (!['job', 'triage', 'verdict', 'proof'].includes(op.type)) s.approved = ''
  if (op.type === 'policy') s.policy = policy(op.preset, op.threshold)
  else if (op.type === 'add') {
    const r = op.local ? op.local : parse(op.raw)
    if (!op.local && op.slot === 'local') throw Error('RESERVED_SLOT')
    if (op.slot && !token(op.slot, '')) throw Error('INVALID_SOURCE_NAME')
    const slot = r.source + ':' + token(op.slot, 'default')
    if (op.local) delete s.failures[r.source]
    const prior = s.reports[slot]?.items || []
    r.items = r.items.map((v) => ({ ...v, slot, id: hash([slot, v.id]) }))
    for (const v of prior) {
      delete s.reviews[v.id]
      delete s.triage[v.id]
      delete s.exceptions[v.id]
      if (!r.items.some((x) => x.id === v.id)) {
        if (s.jobs[v.id]) s.archive.unshift({ id: v.id, rule: v.rule, job: s.jobs[v.id], at: now })
        delete s.jobs[v.id]
      } else if (s.jobs[v.id]) delete s.jobs[v.id].proof
    }
    const ids = new Set(r.items.map((v) => v.id))
    const added = r.items.filter((x) => !prior.some((y) => y.id === x.id)).length
    const removed = prior.filter((v) => !ids.has(v.id)).length
    s.archive = s.archive.slice(0, 50)
    s.reports[slot] = { ...r, at: now, digest: hash([now, r.items]) }
    if (Object.keys(s.reports).length > 20 || view(s).items.length > 500) throw Error('TOO_MANY_FINDINGS')
    s.history.unshift({
      at: now,
      event: slot,
      total: r.items.length,
      added,
      removed,
      checks: r.checks,
      version: r.version,
      files: r.files,
      db: r.db,
    })
  } else if (op.type === 'failure' && ['Gitleaks', 'Trivy', 'OSV', 'Baseline'].includes(op.source)) {
    s.failures[op.source] = { at: now, code: token(op.code, 'ERROR') }
    op.value = op.source + ' ' + s.failures[op.source].code
  } else if (op.type === 'exception' && subject) {
    const until = new Date(op.until)
    const owner = token(op.owner, '')
    if (
      !owner ||
      !['migration', 'compensating-control', 'vendor-fix'].includes(op.reason) ||
      !(until.getTime() > Date.now() && until.getTime() <= Date.now() + 90 * 86400000)
    )
      throw Error('EXCEPTION_INVALID')
    s.exceptions[op.id] = { owner, reason: op.reason, until: until.toISOString(), at: now }
    op.value = owner + ' ' + until.toISOString()
  } else if (op.type === 'revoke' && subject && s.exceptions[op.id]) {
    delete s.exceptions[op.id]
  } else if (
    op.type === 'triage' &&
    subject &&
    Number.isSafeInteger(op.thread) &&
    op.thread > 0 &&
    gov.agent(op.agent) &&
    op.agent !== s.jobs[op.id]?.agent &&
    Object.hasOwn(gov.profiles, op.profile)
  ) {
    s.triage[op.id] = {
      environment: op.environment,
      agent: op.agent,
      repo: op.repo,
      thread: op.thread,
      profile: op.profile,
      at: now,
    }
    op.value = op.agent + ' #' + op.thread
  } else if (op.type === 'verdict' && subject && s.triage[op.id]) {
    const t = s.triage[op.id]
    const rec = gov.reviewResult(op.response, t, subject, current.items)
    if (!rec) return s
    t.recommendation = rec
    t.reviewedAt = now
    op.value = t.agent + ' ' + rec.decision
  } else if (op.type === 'job' && subject && Number.isSafeInteger(op.job) && op.job > 0) {
    const old = s.jobs[op.id]
    const info = op.info || {}
    if (op.agent && s.triage[op.id]?.agent === op.agent) throw Error('INDEPENDENT_AGENT_REQUIRED')
    s.jobs[op.id] = {
      ...(old?.job === op.job ? old : {}),
      ...(op.environment && { environment: op.environment }),
      job: op.job,
      at: now,
      status: token(op.status, 'created'),
      ...(op.repo && { repo: op.repo }),
      ...(op.agent && { agent: op.agent }),
      ...info,
    }
    op.value = '#' + op.job + ' ' + s.jobs[op.id].status
  } else if (op.type === 'proof' && subject && s.jobs[op.id]?.job === op.job) {
    const job = s.jobs[op.id]
    job.proof = { origin: op.origin || 'local', status: op.proof, at: now, commit: job.commit }
    op.value = op.proof + ' ' + (job.commit || '')
  } else if (op.type === 'approve' && current.result.status === 'approval') s.approved = current.key
  else if (
    op.type === 'review' &&
    current.items.some((x) => x.id === op.id) &&
    ['confirmed', 'dismissed', 'open'].includes(op.value)
  ) {
    if (op.value === 'dismissed' && !['duplicate', 'not-applicable', 'false-positive'].includes(op.reason))
      throw Error('REASON_REQUIRED')
    s.reviews[op.id] = { state: op.value, reason: op.value === 'dismissed' ? op.reason : '', at: now }
  } else throw Error('INVALID_ACTION')
  if (op.type !== 'add')
    s.history.unshift({
      at: now,
      event: op.type,
      id: op.id,
      value: op.value || op.preset,
      reason: op.reason,
      job: op.job,
      commit: op.info?.commit,
      agent: op.agent || op.info?.agent,
    })
  if (['triage', 'job'].includes(op.type)) {
    const link = op.type === 'job' ? s.jobs[op.id] : s.triage[op.id]
    const number = link.job || link.thread
    if (!s.links.some((l) => l.number === number && l.environment === link.environment && l.id === op.id)) {
      s.links.unshift({
        id: op.id,
        number,
        agent: link.agent,
        environment: link.environment,
        repo: link.repo,
        type: op.type,
        at: now,
      })
    }
  }
  if (['add', 'failure', 'review', 'policy', 'approve', 'exception', 'revoke', 'proof'].includes(op.type)) {
    const v = view(s)
    const active = v.items.filter((i) => v.reviews[i.id]?.state !== 'dismissed')
    s.trend.unshift({
      at: now,
      event: op.type,
      active: active.length,
      high: active.filter((x) => ['high', 'critical', 'unknown'].includes(x.severity)).length,
      blocked: v.result.blocked,
      status: v.result.status,
      tested: v.coverage.tested,
      total: v.coverage.total,
      exceptions: v.exceptions.filter((e) => e.active).length,
    })
    s.trend = s.trend.slice(0, 180)
  }
  s.history = s.history.slice(0, 50)
  return s
}
function summary(s) {
  const v = view(state(s))
  return {
    policy: v.policy,
    gate: v.result,
    coverage: v.coverage,
    requirements: v.requirements,
    compliance: v.compliance,
    exceptions: v.exceptions,
    archive: v.archive,
    clusters: v.clusters,
    failures: v.failures,
    history: v.history,
    trend: v.trend,
    evidence: Object.entries(s?.reports || {}).map(([source, r]) => ({
      source,
      at: r.at,
      checks: r.checks,
      version: r.version,
      files: r.files,
      db: r.db,
    })),
    sources: Object.keys(s?.reports || {}),
    findings: v.items.map((x) => ({
      ...x,
      review: v.reviews[x.id]?.state || 'open',
      reviewedAt: v.reviews[x.id]?.at,
      reason: v.reviews[x.id]?.reason,
      job: v.jobs[x.id],
      triage: v.triage[x.id],
      recommendation: actions[x.category],
    })),
  }
}
function markdown(s) {
  const v = summary(s)
  const safe = (x) => String(x || '').replace(/[\\|\r\n\[\]`<>]/g, ' ')
  return [
    '# VVPost Security',
    '',
    'Política · ' + v.policy.preset + ' · ' + v.gate.status,
    'Fontes · ' + v.sources.join(', '),
    '',
    '| Gravidade | Regra | Arquivo | Revisão | Referências |',
    '|---|---|---|---|---|',
    ...v.findings.map(
      (x) =>
        '| ' +
        [x.severity, x.rule, safe(x.file) + (x.line ? ':' + x.line : ''), x.review, x.tags.join(', ')].join(' | ') +
        ' |',
    ),
    '',
    'Os controles citados são metadados das fontes. Este relatório não certifica conformidade.',
  ].join('\n')
}
module.exports = { parse, policy, evaluate, state, view, update, summary, markdown, actions }
