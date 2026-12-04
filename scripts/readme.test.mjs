import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('./readme.mjs', import.meta.url))
const v = (version, permissions) => ({ version, commit: 'a'.repeat(40), apiVersion: 1, artifactSha256: 'b'.repeat(64), ...(permissions && { permissions }) })

test('README por categoria, com a versão mais nova, as marcas e o --check', () => {
  const dir = mkdtempSync(join(tmpdir(), 'readme-'))
  mkdirSync(join(dir, 'plugins'))
  const entry = (id, name, categories, versions, extra = {}) => writeFileSync(join(dir, 'plugins', `${id}.json`), JSON.stringify({ id, name, summary: `${name} <b>`, author: { name: 'Acme', github: 'acme' }, repository: `https://github.com/acme/${id}`, license: 'MIT', categories, versions, ...extra }))
  entry('acme-mqtt', 'MQTT', ['protocolo'], [v('1.0.0'), v('1.10.0', { network: ['connector'] }), v('1.2.0')], { publicKey: 'k' })
  entry('acme-icons', 'Icons', ['diagramas'], [v('0.1.0')])
  execFileSync(process.execPath, [script, '--dir', dir])
  const en = readFileSync(join(dir, 'README.md'), 'utf8')
  assert.match(en, /- \[🔌 Protocols\]\(#-protocols\) \(1\)/)
  assert.match(en, /\*\*\[MQTT\]\(https:\/\/github\.com\/acme\/acme-mqtt\)\*\* by \[@acme\]\(https:\/\/github\.com\/acme\): MQTT &lt;b&gt;/)
  assert.match(en, /`v1\.10\.0` · 🌐 ✍️ · MIT/)
  assert.match(en, /plugins-2-7565f0/)
  assert.match(readFileSync(join(dir, 'README.pt-BR.md'), 'utf8'), /## 🎨 Diagramas/)
  assert.equal(spawnSync(process.execPath, [script, '--dir', dir, '--check']).status, 0)
  entry('acme-x', 'X', [], [v('1.0.0', { network: ['*'] })])
  assert.equal(spawnSync(process.execPath, [script, '--dir', dir, '--check']).status, 1)
})
