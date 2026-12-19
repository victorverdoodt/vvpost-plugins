'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const c = require('./report')
const plugin = require('./index')
const add = (data, raw, slot) => c.update(data, { type: 'add', raw, slot })
const secret = [{ RuleID: 'env', File: 'a.txt', StartLine: 3, Secret: 'PRIVATE_DATA', Match: 'PRIVATE_DATA' }]
test('normalizes the four external formats and drops raw data', () => {
  const sarif = {
    runs: [
      {
        tool: {
          driver: {
            name: 'demo',
            rules: [{ id: 'ABC', properties: { 'security-severity': '9.2', tags: ['CWE-20', 'A03:2021'] } }],
          },
        },
        results: [
          {
            ruleId: 'ABC',
            message: { text: 'PRIVATE_DATA' },
            locations: [{ physicalLocation: { artifactLocation: { uri: '../outside' }, region: { startLine: 2 } } }],
          },
        ],
      },
    ],
  }
  const data = add(add(null, secret), sarif)
  const report = c.summary(data)
  assert.equal(report.findings[1].severity, 'critical')
  assert.deepEqual(report.findings[1].tags, ['CWE-20', 'A03:2021'])
  assert.equal(report.findings[1].file, '')
  assert.ok(!JSON.stringify(data).includes('PRIVATE_DATA'))
  assert.ok(!c.markdown(data).includes('PRIVATE_DATA'))
  assert.equal(
    c.parse({ Results: [{ Target: 'a', Misconfigurations: [{ ID: 'abc', Severity: 'MEDIUM', Status: 'FAIL' }] }] }).items[0]
      .category,
    'configuration',
  )
  assert.equal(
    c.parse({ results: [{ packages: [{ vulnerabilities: [{ id: 'OSV-123', database_specific: { severity: 'HIGH' } }] }] }] })
      .items[0].severity,
    'high',
  )
  assert.equal(c.parse('# Report\n**Severity:** High\nCWE-22\nPRIVATE_DATA').items[0].rule, 'CWE-22')
  assert.throws(() => c.parse({ runs: [{ results: [], invocations: [{ executionSuccessful: false }] }] }))
  assert.throws(() => c.parse({}))
})
test('review, signoff, reset on reimport and separate reports', () => {
  let s = c.update(null, { type: 'policy', preset: 'strict' })
  assert.equal(c.view(s).result.status, 'missing')
  s = add(s, secret, 'one')
  const id = c.view(s).items[0].id
  assert.equal(c.view(s).result.status, 'blocked')
  s = c.update(s, { type: 'job', id, job: 42, status: 'completed' })
  assert.equal(c.summary(s).findings[0].job.job, 42)
  assert.equal(c.view(s).result.status, 'blocked')
  assert.throws(() => c.update(s, { type: 'approve' }))
  assert.throws(() => c.update(s, { type: 'review', id, value: 'dismissed' }))
  s = c.update(s, { type: 'review', id, value: 'dismissed', reason: 'false-positive' })
  assert.equal(c.view(s).result.status, 'approval')
  s = c.update(s, { type: 'approve' })
  assert.equal(c.view(s).result.status, 'passed')
  s = add(s, secret, 'one')
  assert.equal(c.view(s).result.status, 'blocked')
  assert.equal(c.view(s).items[0].id, id)
  assert.equal(c.view(add(s, secret, 'two')).items.length, 2)
  assert.equal(c.view(add(s, [], 'one')).history[0].removed, 1)
  assert.ok(plugin.commands.explain.run({ localState: s, args: { id } }).task.includes(id))
})
test('gate stops on invalid input, unknown severity and threshold', () => {
  const run = (report) => plugin.nodes['security.gate'].run({ config: { report, threshold: 'high' } })
  assert.throws(() => run(secret), /BLOCKED/)
  assert.throws(() => run({ findings: [{ id: 'A' }] }), /BLOCKED/)
  assert.throws(() => run(null))
  assert.equal(run({ findings: [{ id: 'A', severity: 'low' }] }).status, 'passed')
})
test('the isolated runner rejects missing or truncated results', async () => {
  await assert.rejects(plugin.commands.baseline.run({ tools: { run: async () => ({ code: 0, truncated: true }) } }))
})
test('strict gates require human review and off is explicit', () => {
  const run = (preset) => plugin.nodes['security.gate'].run({ config: { preset, report: { findings: [] } } })
  assert.equal(run('off').status, 'disabled')
  assert.throws(() => run('strict'), /HUMAN_APPROVAL_REQUIRED/)
})

const audit = require('./audit')
test('imports OpenHack Markdown and triage JSON without report text, maps separately', () => {
  const md =
    '# Private title\n**Severity:** High\n**Confidence:** Medium\n**Scenario:** S2\n**Target path:** src/app.js:13-16\n## Detail\nCWE-79 PRIVATE_DATA'
  const parsed = c.parse([
    md,
    {
      candidate_id: 'S1-F2',
      final_severity: 'low',
      decision: 'accepted',
      finding: { title: 'Private title', target_path: 'other.js' },
    },
  ])
  assert.equal(parsed.items.length, 2)
  const [x, y] = parsed.items
  assert.equal(x.file, 'src/app.js')
  assert.equal(x.line, 13)
  assert.equal(x.severity, 'high')
  assert.equal(x.meta.confidence, 'medium')
  assert.deepEqual(x.tags, ['CWE-79'])
  assert.ok(x.mapped.includes('A03:2021'))
  assert.equal(y.meta.ref, 'S1-F2')
  assert.doesNotMatch(JSON.stringify(parsed), /PRIVATE_DATA|Private title/)
})
test('exceptions expire and incomplete runs cannot pass', async () => {
  let s = c.update(add(null, secret), { type: 'policy', preset: 'recommended' })
  const id = c.view(s).items[0].id
  const op = { type: 'exception', id, owner: 'team', reason: 'migration' }
  assert.throws(() => c.update(s, { ...op, until: '2099-01-01' }))
  s = c.update(s, { ...op, until: new Date(Date.now() + 60000) })
  assert.equal(c.view(s).result.status, 'passed')
  s.exceptions[id].until = '2000-01-01'
  assert.equal(c.view(s).result.status, 'blocked')
  s = await audit.change({}, s, { type: 'scan', tool: 'osv' })
  assert.equal(c.view(s).result.status, 'incomplete')
  assert.equal(c.view(s).coverage.tested, 0)
})
test('independent advisory verdict never dismisses a finding', () => {
  let s = add(add(null, secret, 'one'), secret, 'two')
  const [{ id }, other] = c.view(s).items
  s = c.update(s, { type: 'triage', thread: 3, id, agent: 'alice', repo: 'demo', profile: 'dependencies' })
  assert.throws(() => c.update(s, { type: 'job', id, agent: 'alice', job: 2 }))
  const response = {
    id: 3,
    titulo: 'Revisão · ' + id,
    agente: 'alice',
    repo: 'demo',
    modo: 'leitura',
    mensagens: [
      { autor: 'agente', texto: JSON.stringify({ decision: 'duplicate', confidence: 'high', duplicate_of: other.id }) },
    ],
  }
  s = c.update(s, { type: 'verdict', id, response })
  assert.equal(s.triage[id].recommendation.duplicate, other.id)
  assert.equal(c.summary(s).findings[0].review, 'open')
  assert.throws(() => c.update(s, { type: 'verdict', id, response: { ...response, repo: 'wrong' } }))
})
test('requires exact delivery, actual tests and a fresh local control', async () => {
  const ctx = {
    tools: {
      run: async () => ({
        code: 0,
        stdout: JSON.stringify({ findings: [], checks: [{ name: 'node-lock', passed: true }] }),
      }),
    },
  }
  let s = c.update(null, {
    type: 'add',
    local: { source: 'Baseline', items: [{ id: 'demo', rule: 'node-lock', file: 'package.json', tags: [] }] },
  })
  const id = c.view(s).items[0].id
  s = c.update(s, { type: 'job', id, job: 4, repo: 'demo', agent: 'fixer' })
  const commit = 'a'.repeat(40),
    tests = { ok: true, skipped: true }
  const job = {
    id: 4,
    status: 'delivered',
    title: 'Segurança · ' + id,
    repo: 'demo',
    agent: 'fixer',
    result: { delivery: { commit }, gates: { ok: true, gates: { tests } } },
  }
  const proof = async (head) => (await audit.refresh(ctx, s, id, { job }, head)).jobs[id].proof.status
  assert.equal(await proof(commit), 'missing-tests')
  tests.skipped = false
  assert.equal(await proof(null), 'waiting-checkout')
  assert.equal(await proof(commit), 'passed')
})

test('worker proof is bound to the commit, control and tests, including when VVPost was closed', async () => {
  const item = { ruleId: 'env-ignore', severity: 'high', file: '.gitignore', category: 'secrets' }
  let state = c.update(null, { type: 'add', local: { source: 'Baseline', items: c.parse({ findings: [item] }).items } })
  const x = c.view(state).items[0]
  state = c.update(state, { type: 'job', agent: 'fixer', job: 2, id: x.id, repo: 'synthetic' })
  const commit = 'f'.repeat(40)
  const security = { control: 'env-ignore', commit, status: 'passed' }
  const tests = { ok: true }
  const job = {
    id: 2,
    agent: 'fixer',
    repo: 'synthetic',
    status: 'delivered',
    title: 'Segurança · ' + x.id,
    result: { gates: { ok: true, gates: { tests } }, delivery: { security, commit } },
  }
  const run = () => audit.refresh({}, state, x.id, { job }, null)
  const verified = await run()
  assert.equal(verified.jobs[x.id].proof.origin, 'worker')
  assert.equal(verified.jobs[x.id].proof.status, 'passed')
  assert.equal(c.summary(verified).trend[0].event, 'proof')
  assert.equal(c.summary(verified).trend[0].active, 1)
  assert.equal(verified.links.length, 1)
  assert.equal(await audit.refresh({}, verified, x.id, { job }, null), null)
  security.commit = 'a'.repeat(40)
  assert.equal((await run()).jobs[x.id].proof.status, 'waiting-checkout')
  security.commit = commit
  security.control = 'osv'
  assert.equal((await run()).jobs[x.id].proof.status, 'waiting-checkout')
  tests.skipped = true
  assert.equal((await run()).jobs[x.id].proof.status, 'missing-tests')
})
