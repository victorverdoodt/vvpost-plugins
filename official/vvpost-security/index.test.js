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
