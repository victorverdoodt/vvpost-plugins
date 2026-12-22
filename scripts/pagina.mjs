// A página pública do catálogo (index.html e pt-BR/index.html no Pages, ao lado do index.json): gerada das entradas a
// cada merge pelo publicar.mjs, com o selo "testado com" da matriz noturna (compat.json). HTML e CSS estáticos, sem
// JavaScript e sem nada de outro host, como o site do VVPost.
import { isOfficial, latest } from './regras.mjs'

const VVPOST = 'https://github.com/victorverdoodt/vvpost-community'
const REPO = 'https://github.com/victorverdoodt/vvpost-plugins'

const CATEGORIES = {
  protocolo: { en: 'Protocol', pt: 'Protocolo' },
  no: { en: 'Flow node', pt: 'Nó de fluxo' },
  'banco-de-dados': { en: 'Database', pt: 'Banco de dados' },
  documentacao: { en: 'Documentation', pt: 'Documentação' },
  diagramas: { en: 'Diagrams', pt: 'Diagramas' },
  ferramenta: { en: 'Tool', pt: 'Ferramenta' },
  kit: { en: 'Kit', pt: 'Kit' },
  midia: { en: 'Media', pt: 'Mídia' },
  agente: { en: 'Agent CLI', pt: 'CLI de agente' },
  outro: { en: 'Other', pt: 'Outro' }
}

const T = {
  en: {
    lang: 'en',
    title: 'VVPost plugins',
    tagline: 'Community plugins for VVPost, built from source and checked on every version.',
    install: 'Open <b>Extensions and Plugins</b> in VVPost, search and install, or run',
    other: '<a href="pt-BR/">Português</a>',
    official: 'official',
    signed: 'author signs',
    unmaintained: 'unmaintained',
    tested: (v) => `tested with VVPost ${v}`,
    breaks: (v) => `breaks in VVPost ${v}`,
    net: { none: 'no network of its own', some: 'connects to the hosts it declares', any: 'open network' },
    creds: "receives the connector's credentials",
    by: 'by',
    empty: 'No plugins yet.',
    submit: 'Publish a plugin',
    submitText: 'Start with <code>vvpost plugin new my-plugin</code>, commit, then <code>vvpost plugin submit . --key &lt;file.key&gt;</code> opens the pull request in the index.',
    repo: 'Index repository',
    generated: (n) => `${n} plugin(s). Generated from the index on every merge.`
  },
  pt: {
    lang: 'pt-BR',
    title: 'Plugins do VVPost',
    tagline: 'Plugins da comunidade para o VVPost, montados da fonte e conferidos a cada versão.',
    install: 'Abra <b>Extensões e Plugins</b> no VVPost, busque e instale, ou rode',
    other: '<a href="../">English</a>',
    official: 'oficial',
    signed: 'autor assina',
    unmaintained: 'sem manutenção',
    tested: (v) => `testado com o VVPost ${v}`,
    breaks: (v) => `quebra no VVPost ${v}`,
    net: { none: 'sem rede própria', some: 'conecta aos hosts que declara', any: 'rede livre' },
    creds: 'recebe as credenciais do conector',
    by: 'por',
    empty: 'Ainda não há plugins.',
    submit: 'Publicar um plugin',
    submitText: 'Comece com <code>vvpost plugin new meu-plugin</code>, faça o commit, e <code>vvpost plugin submit . --key &lt;arquivo.key&gt;</code> abre o pull request no índice.',
    repo: 'Repositório do índice',
    generated: (n) => `${n} plugin(s). Gerada do índice a cada merge.`
  }
}

export const html = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/** Só links https (o repositório e a homepage vêm das entradas): qualquer outra coisa vira texto. */
const safeUrl = (url) => (/^https:\/\//.test(String(url ?? '')) ? html(url) : null)

/** A rodada mais nova de cada canal da matriz noturna: o selo da versão mostrada. */
export function compatOf(compat, key) {
  const newest = (channel) => (compat?.compatibility ?? []).filter((c) => c.channel === channel).sort((a, b) => String(b.checkedAt).localeCompare(String(a.checkedAt)))[0]
  const release = newest('release')
  const next = newest('next')
  return {
    ...(release?.results?.[key] === 'ok' && { tested: release.vvpost }),
    ...(next?.results?.[key] && next.results[key] !== 'ok' && { breaks: next.vvpost })
  }
}

const CSS = `:root{color-scheme:light dark;--bg:#fff;--fg:#1f2328;--muted:#59636e;--line:#d1d9e0;--card:#f6f8fa;--accent:#6d5df0;--ok:#1a7f37;--warn:#9a6700}
@media (prefers-color-scheme:dark){:root{--bg:#0d1117;--fg:#e6edf3;--muted:#9198a1;--line:#30363d;--card:#151b23;--accent:#9d8fff;--ok:#3fb950;--warn:#d29922}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1040px;margin:0 auto;padding:32px 20px 64px}header{display:flex;flex-wrap:wrap;align-items:baseline;gap:12px;justify-content:space-between}
h1{margin:0;font-size:28px}a{color:var(--accent)}p.lead{color:var(--muted);margin:4px 0 16px}code{font:13px ui-monospace,SFMono-Regular,Menlo,monospace;background:var(--card);padding:1px 5px;border-radius:4px}
ul.grid{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
li.card{border:1px solid var(--line);border-radius:10px;padding:14px;background:var(--card)}li.card h2{font-size:16px;margin:0 0 2px}
.meta{color:var(--muted);font-size:12px}.tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.tag{font-size:11px;border:1px solid var(--line);border-radius:999px;padding:1px 8px}.tag.ok{color:var(--ok);border-color:var(--ok)}.tag.warn{color:var(--warn);border-color:var(--warn)}.tag.accent{color:var(--accent);border-color:var(--accent)}
footer{margin-top:32px;color:var(--muted);font-size:13px}`

function card(entry, t, lang, compat) {
  const v = latest(entry)
  const perms = v?.permissions ?? {}
  const net = perms.network ?? []
  const netText = net.includes('*') ? t.net.any : net.length ? t.net.some : t.net.none
  const key = v ? `${entry.id}@${v.version}` : ''
  const c = v ? compatOf(compat, key) : {}
  const link = safeUrl(entry.homepage) ?? safeUrl(entry.repository)
  const who = entry.author?.github ? `<a href="https://github.com/${html(entry.author.github)}">@${html(entry.author.github)}</a>` : html(entry.author?.name)
  const tags = [
    isOfficial(entry) ? `<span class="tag accent">${t.official}</span>` : '',
    entry.publicKey && !isOfficial(entry) ? `<span class="tag ok">${t.signed}</span>` : '',
    c.tested ? `<span class="tag ok">${html(t.tested(c.tested))}</span>` : '',
    c.breaks ? `<span class="tag warn">${html(t.breaks(c.breaks))}</span>` : '',
    entry.unmaintained ? `<span class="tag warn">${t.unmaintained}</span>` : '',
    ...(entry.categories ?? []).map((id) => `<span class="tag">${html(CATEGORIES[id]?.[lang] ?? id)}</span>`),
    `<span class="tag">${html(netText)}${perms.connectorCredentials ? `, ${t.creds}` : ''}</span>`
  ].filter(Boolean)
  return [
    `<li class="card" id="${html(entry.id)}">`,
    `<h2>${link ? `<a href="${link}">${html(entry.name)}</a>` : html(entry.name)}</h2>`,
    `<div class="meta"><code>${html(entry.id)}</code>${v ? ` · v${html(v.version)}` : ''} · ${t.by} ${who}${entry.license ? ` · ${html(entry.license)}` : ''}</div>`,
    `<p>${html(entry.summary)}</p>`,
    `<div class="tags">${tags.join('')}</div>`,
    '</li>'
  ].join('')
}

/** A página de uma língua. `entries`: as entradas de plugins/; `compat`: o compat.json (ou nada). */
export function renderPage(entries, { lang = 'en', compat = null } = {}) {
  const t = T[lang]
  const sorted = [...entries].sort((a, b) => Number(isOfficial(b)) - Number(isOfficial(a)) || a.name.localeCompare(b.name, 'en'))
  return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self'">
<title>${t.title}</title>
<meta name="description" content="${html(t.tagline)}">
<style>${CSS}</style>
</head>
<body>
<main>
<header><h1>${t.title}</h1><span>${t.other}</span></header>
<p class="lead">${t.tagline} ${t.install} <code>vvpost plugin install &lt;id&gt;</code>.</p>
${sorted.length ? `<ul class="grid">${sorted.map((e) => card(e, t, lang, compat)).join('\n')}</ul>` : `<p><i>${t.empty}</i></p>`}
<h2>${t.submit}</h2>
<p>${t.submitText}</p>
<footer>${html(t.generated(sorted.length))} <a href="${REPO}">${t.repo}</a> · <a href="${VVPOST}">VVPost</a></footer>
</main>
</body>
</html>
`
}
