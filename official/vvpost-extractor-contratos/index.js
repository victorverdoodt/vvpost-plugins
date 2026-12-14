// Gerado por scripts/build-official-extractors.mjs do victorverdoodt/vvpost-community (VVPost 0.5.22-beta) a partir de
// packages/extractors (os arquivos de contratos). Não edite à mão.
// packages/core/src/docs/facts/shared.ts
/** A linha (a partir de 1) de um índice do texto. */
let lastText = "";
let breaks = [];
/** A linha (de 1) de uma posição do texto. */
function lineOf$1(text, index) {
	if (text !== lastText) {
		lastText = text;
		breaks = [];
		for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) breaks.push(i);
	}
	let lo = 0;
	let hi = breaks.length;
	while (lo < hi) {
		const mid = lo + hi >> 1;
		if (breaks[mid] < index) lo = mid + 1;
		else hi = mid;
	}
	return lo + 1;
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
* A citação de um fato: o nome com o tipo na frente (`table:fila`, a forma que o validate confere) ou sozinho, como
* palavra inteira. `alt` são outras grafias do mesmo nome (a chave `Smtp:Host` como variável `Smtp__Host`).
*/
function citeByName(kind, name, alt = []) {
	const names = [name, ...alt].map(esc).join("|");
	return new RegExp(`(?<![\\w.:-])(?:${esc(kind)}:)?(?:${names})(?![\\w-]|[.:]\\w)`);
}
/** Extensões de arquivo de migration: a página cita a migration pelo arquivo (`0003_x.sql`) tanto quanto pelo nome. */
const MIGRATION_EXTENSIONS = [
	"cs",
	"sql",
	"js",
	"ts",
	"mjs",
	"cjs",
	"py",
	"rb",
	"go",
	"java",
	"kt"
];
/** A rota casa com qualquer nome de parâmetro: `/pedidos/{}` acha `/pedidos/{id}`, `/pedidos/:id` e `/pedidos/<id>`. */
function routeCitation(name) {
	const parts = (name.includes(" ") ? name.slice(name.indexOf(" ") + 1) : name).split("{}").map(esc);
	return new RegExp(`(?<![\\w/{}:-])${parts.join("(?:\\{[^}/\\s]*\\}|:[A-Za-z_]\\w*|<[^>/\\s]*>)")}(?![\\w/-])`, "i");
}
/**
* A citação dos tipos que têm forma própria, seja quem for o extrator (o embutido, o oficial do vvpost-plugins ou o
* padrão do projeto): a rota e a chamada com o parâmetro de qualquer nome, a migration pelo arquivo. Antes o extrator de
* plugin citava só pelo nome exato, e `GET /x/{id}` ou `0003_x.sql` na página não fechavam a pendência do sync_code.
*/
function kindCitation(fact) {
	if (fact.kind === "route" || fact.kind === "call") return routeCitation(fact.name);
	if (fact.kind === "migration") return citeByName("migration", fact.name, MIGRATION_EXTENSIONS.map((ext) => `${fact.name}.${ext}`));
}
/** Arquivos de código que as fontes embutidas leem. */
/** Os arquivos do .NET, onde os padrões de classe (`class X : BackgroundService`) fazem sentido. */
const DOTNET = /\.(cs|vb|fs)$/i;
const CODE$1 = /\.(cs|fs|vb|ts|tsx|js|jsx|mjs|cjs|py|go|java|kt|kts|rb|php|scala)$/i;
/** Pasta de migrations (EF, Alembic, Knex, Rails, Flyway, golang-migrate). */
const MIGRATIONS_DIR = /(^|\/)(migrations?|db\/migrate|alembic\/versions|db\/migration)\//i;
const EF_GENERATED = /(\.Designer\.cs|ModelSnapshot\.cs)$/i;
/** Um fato por casamento de cada padrão; `name` null pula. */
function scan(file, text, kind, patterns) {
	const out = [];
	for (const p of patterns) {
		if (p.files && !p.files.test(file)) continue;
		if (p.when && !p.when.some((w) => text.includes(w))) continue;
		for (const m of text.matchAll(p.re)) {
			const name = p.name(m)?.trim();
			if (!name) continue;
			const detail = p.detail?.(m);
			out.push({
				kind,
				name,
				file,
				line: lineOf$1(text, m.index ?? 0),
				...detail && { detail }
			});
		}
	}
	return out;
}
/** Linguagens com comentário de linha (barra dupla) e de bloco (barra e asterisco). */
const C_LIKE = /\.(cs|fs|ts|tsx|js|jsx|mjs|cjs|go|java|kt|kts|scala|php)$/i;
/**
* O texto com os comentários de linha e de bloco trocados por espaços, do mesmo tamanho (as linhas e as posições ficam):
* código comentado não é fato. Não mexe no que está dentro de uma string (`"http://x"`).
*/
function withoutComments(text) {
	if (!text.includes("//") && !text.includes("/*")) return text;
	const out = text.split("");
	let quote = "";
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quote) {
			if (c === "\\") i++;
			else if (c === quote || c === "\n" && quote !== "`") quote = "";
			continue;
		}
		if (c === "\"" || c === "'" || c === "`") quote = c;
		else if (c === "/" && text[i + 1] === "/") while (i < text.length && text[i] !== "\n") out[i++] = " ";
		else if (c === "/" && text[i + 1] === "*") {
			const end = text.indexOf("*/", i + 2);
			const stop = end < 0 ? text.length : end + 2;
			for (; i < stop; i++) if (text[i] !== "\n") out[i] = " ";
			i--;
		}
	}
	return out.join("");
}
/** O nome do arquivo sem pasta e sem extensão. */
const baseName = (file) => file.split("/").pop().replace(/\.[^.]+$/, "");

// packages/core/src/docs/code-http.ts
/** Caminho comparável: parâmetros como {}, sem barra no fim, sem query, minúsculas. */
function normalizePath(path) {
	const p = path.split("?")[0].replace(/\$\{[^}]*\}|\{[^}]*\}|<[^>]*>|:[A-Za-z_]\w*\??/g, "{}").replace(/\/{2,}/g, "/").replace(/\/$/, "").toLowerCase();
	return p.startsWith("/") ? p || "/" : `/${p}`;
}

// packages/core/src/docs/facts/access.ts
function compileMarkers(markers, issues = []) {
	const out = [];
	for (const [i, marker] of (markers ?? []).entries()) try {
		out.push({
			re: new RegExp(marker.regex, `g${(marker.flags ?? "").replace(/[^imsu]/g, "")}`),
			marker
		});
	} catch (err) {
		issues.push(`facts.access[${i}]: expressão inválida (${err.message})`);
	}
	return out;
}

// packages/extractors/src/statements.ts
/** A instrução a partir de `from`, até o `;` fora de parênteses, chaves e textos (a cadeia `.MapGet(...).RequireAuthorization()`). */
function statementAt(text, from) {
	let depth = 0;
	let quote = "";
	for (let i = from; i < text.length && i < from + 6e3; i++) {
		const c = text[i];
		if (quote) {
			if (c === "\\") i++;
			else if (c === quote) quote = "";
			continue;
		}
		if (c === "\"" || c === "'" || c === "`") quote = c;
		else if (c === "(" || c === "{" || c === "[") depth++;
		else if (c === ")" || c === "}" || c === "]") {
			if (--depth < 0) return text.slice(from, i);
		} else if (c === ";" && depth === 0) return text.slice(from, i);
	}
	return text.slice(from, from + 6e3);
}
/** O que vem depois da chamada que abre em `open` (o parêntese): a cadeia `.RequireAuthorization().WithName(...)`. */
function chainAfterCall(stmt, open) {
	let depth = 0;
	for (let i = open; i < stmt.length; i++) if (stmt[i] === "(") depth++;
	else if (stmt[i] === ")" && --depth === 0) return stmt.slice(i + 1);
	return "";
}

// packages/extractors/src/api-versioning.ts
/**
* ASP.NET API Versioning (Asp.Versioning, antes Microsoft.AspNetCore.Mvc.Versioning): a rota com o segmento
* `v{version:apiVersion}` atende cada versão que a ação declara, e o caminho que o cliente chama tem a versão concreta
* (`/api/v1/pedidos`, como o Swagger com `SubstituteApiVersionInUrl`). Sem isso o segmento virava `v{}` e o catálogo
* (`/api/v1/...`) e o código pareciam APIs diferentes, com tudo em dobro.
*
* De onde vem a versão de uma rota, da mais próxima para a mais geral:
* - Minimal API: `.MapToApiVersion(2.0)` na cadeia da rota; `.HasApiVersion(...)` ou `.WithApiVersionSet(conjunto)` na
*   rota; o mesmo no grupo (`MapGroup(...).HasApiVersion(1.0)` / `.WithApiVersionSet(versoes)`, herdado pelos subgrupos).
* - Controller: `[MapToApiVersion("2.0")]` ou `[ApiVersion("2.0")]` na ação; `[ApiVersion("1.0")]` na classe.
* - Sem nada disso: as versões declaradas no arquivo; sem nenhuma, o `DefaultApiVersion` do arquivo. Sem ele, a rota
*   sai com o padrão da biblioteca (1.0) e leva o caminho com a marca `API_VERSION_MARK` (`apiVersionPath`): a leitura do
*   repositório troca a marca pelo `DefaultApiVersion` configurado em outro arquivo (o fato interno `route-mount` com
*   `apiVersionDefault`, como o prefixo das montagens; facts/read.ts, mountRoutes).
*
* Versão por query string ou header (`QueryStringApiVersionReader`, `HeaderApiVersionReader`) não muda o caminho: o
* mesmo caminho em duas versões continua uma rota só.
*/
const VERSION_PARAM = /\{\w+:apiVersion\}/i;
/** No lugar da versão, quando ela depende do `DefaultApiVersion` de outro arquivo (minúsculas: o caminho é normalizado). */
const API_VERSION_MARK = "vvpost-api-version-default";
/** O padrão da biblioteca (Asp.Versioning: 1.0) no lugar da marca, enquanto o repositório não diz outro. */
const defaultVersion = (path) => path.split(API_VERSION_MARK).join("1");
/** O segmento da versão no caminho: `v{version:apiVersion}` → `v1`, uma entrada por versão (sem repetir). Caminho sem o segmento fica como está. */
function expandApiVersion(path, versions) {
	if (!VERSION_PARAM.test(path) || !versions.length) return [path];
	return [...new Set(versions)].map((v) => path.replace(new RegExp(VERSION_PARAM.source, "gi"), v));
}
/** Os argumentos separados por vírgula fora de parênteses e textos. */
function splitArgs(args) {
	const out = [];
	let depth = 0;
	let quote = false;
	let start = 0;
	for (let i = 0; i < args.length; i++) {
		const c = args[i];
		if (quote) {
			if (c === "\\") i++;
			else if (c === "\"") quote = false;
		} else if (c === "\"") quote = true;
		else if (c === "(") depth++;
		else if (c === ")") depth--;
		else if (c === "," && depth === 0) {
			out.push(args.slice(start, i).trim());
			start = i + 1;
		}
	}
	out.push(args.slice(start).trim());
	return out.filter(Boolean);
}
/**
* Como a versão aparece no caminho, dos argumentos de `ApiVersion(...)`, `HasApiVersion(...)` ou `MapToApiVersion(...)`:
* `"1.0"`, `1.0`, `1, 0` e `new ApiVersion(1, 0)` → `1`; `"2.1"` → `2.1`; `"2.0-beta"` ou `2, 0, "beta"` → `2-beta`;
* a versão por data (`"2024-01-15"`) fica como está. Uma variável ou constante (sem o valor no texto) dá null.
*/
function versionLabel(args) {
	let a = args.trim();
	const inner = /^new\s+(?:[\w.]+\.)?ApiVersion\s*\(([\s\S]*)\)$/.exec(a);
	if (inner) a = inner[1].trim();
	const parts = splitArgs(a).filter((p) => !/^\w+\s*=(?!=)/.test(p)).map((p) => p.replace(/^\w+\s*:\s*/, ""));
	const first = parts.shift();
	if (!first) return null;
	let major;
	let minor;
	let status;
	const text = /^"([^"]*)"$/.exec(first)?.[1];
	if (text !== void 0) {
		if (/^\d{4}-\d{2}-\d{2}(?:[.-][\w.-]+)?$/.test(text)) return text.toLowerCase();
		const m = /^(\d+)(?:\.(\d+))?(?:-([\w.-]+))?$/.exec(text);
		if (!m) return null;
		[major, minor, status] = [
			m[1],
			m[2],
			m[3]
		];
	} else {
		const m = /^(\d+)(?:\.(\d+))?[dDfFmM]?$/.exec(first);
		if (!m) return null;
		[major, minor] = [m[1], m[2]];
		if (parts[0] && /^\d+$/.test(parts[0])) minor = parts.shift();
		const s = parts[0] ? /^"([^"]+)"$/.exec(parts[0])?.[1] : void 0;
		if (s) status = s;
	}
	return `${Number(major)}${minor && Number(minor) ? `.${Number(minor)}` : ""}${status ? `-${status.toLowerCase()}` : ""}`;
}
/** Os rótulos das chamadas `re` (que termina no `(`) no trecho, com os parênteses equilibrados. */
function labelsOf(fragment, re) {
	const out = [];
	for (const m of fragment.matchAll(re)) {
		const open = (m.index ?? 0) + m[0].length - 1;
		const rest = chainAfterCall(fragment.slice(open), 0);
		const label = versionLabel(fragment.slice(open + 1, fragment.length - rest.length - 1));
		if (label && !out.includes(label)) out.push(label);
	}
	return out;
}
const HAS = /\bHas(?:Deprecated)?ApiVersion\s*\(/g;
const MAP_TO = /\bMapToApiVersion(?:Attribute)?\s*\(/g;
const ATTRIBUTE = /(?<![\w.]|new\s{1,20})ApiVersion(?:Attribute)?\s*\(/g;
/** As versões das rotas ASP.NET de um arquivo: o que a rota Minimal API da linha atende e o que vale para o resto. */
function csharpApiVersions(text) {
	const found = /\bDefaultApiVersion\s*=\s*(new\s+(?:[\w.]+\.)?ApiVersion\s*\([^)]*\)|ApiVersion\.Default\b)/.exec(text);
	const configured = found ? /^ApiVersion\.Default$/.test(found[1]) ? "1" : versionLabel(found[1]) ?? void 0 : void 0;
	const implicit = [configured ?? "vvpost-api-version-default"];
	if (!/ApiVersion/.test(text)) return {
		minimal: () => implicit,
		mvc: () => implicit,
		...configured && { configured }
	};
	const declared = [.../* @__PURE__ */ new Set([...labelsOf(text, HAS), ...labelsOf(text, ATTRIBUTE)])];
	const fallback = declared.length ? declared : implicit;
	const sets = /* @__PURE__ */ new Map();
	for (const m of text.matchAll(/\b(\w+)\s*=\s*[\w.]+\s*\.\s*NewApiVersionSet\s*\(/g)) sets.set(m[1], labelsOf(statementAt(text, m.index ?? 0), HAS));
	const own = (chain) => [.../* @__PURE__ */ new Set([...labelsOf(chain, HAS), ...[...chain.matchAll(/\bWithApiVersionSet\s*\(\s*(\w+)\s*\)/g)].flatMap((m) => sets.get(m[1]) ?? [])])];
	const groups = /* @__PURE__ */ new Map();
	for (const m of text.matchAll(/\b(\w+)\s*=\s*(\w+)\s*\.\s*MapGroup\s*\(/g)) {
		const stmt = statementAt(text, m.index ?? 0);
		const versions = own(chainAfterCall(stmt, stmt.indexOf("(", stmt.indexOf("MapGroup"))));
		groups.set(m[1], versions.length ? versions : groups.get(m[2]) ?? []);
	}
	const starts = [0];
	for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1);
	return {
		minimal(line) {
			const from = starts[line - 1] ?? 0;
			const call = /\b(\w+)\s*\.\s*Map(?:Get|Post|Put|Patch|Delete|Methods)\s*\(/.exec(text.slice(from, starts[line] ?? text.length));
			if (!call) return fallback;
			const stmt = statementAt(text, from + (call.index ?? 0));
			const chain = chainAfterCall(stmt, stmt.indexOf("("));
			const mapped = labelsOf(chain, MAP_TO);
			if (mapped.length) return mapped;
			const versions = own(chain);
			if (versions.length) return versions;
			const group = groups.get(call[1]);
			return group?.length ? group : fallback;
		},
		mvc(action, cls) {
			const mapped = [.../* @__PURE__ */ new Set([...labelsOf(action, MAP_TO), ...labelsOf(action, ATTRIBUTE)])];
			if (mapped.length) return mapped;
			const versions = labelsOf(cls, ATTRIBUTE);
			return versions.length ? versions : fallback;
		},
		...configured && { configured }
	};
}

// packages/extractors/src/http-frameworks.ts
const lineAt$1 = (text, index) => text.slice(0, index).split("\n").length;
const join = (...parts) => `/${parts.map((p) => p.replace(/^\/+|\/+$/g, "")).filter(Boolean).join("/")}`;
/** O primeiro texto entre aspas de uma lista de argumentos: `'x'`, `"x"`, `{"x", "y"}` (o primeiro), `value = "x"`. */
const firstString = (args) => args ? /(['"`])([^'"`]*)\1/.exec(args)?.[2] : void 0;
/** As classes do arquivo com o prefixo que a anotação da classe dá (o texto entre aspas dela). */
function classPrefixes(text, annotation) {
	const out = [];
	for (const m of text.matchAll(/\bclass\s+\w+/g)) {
		const before = text.slice(Math.max(0, (m.index ?? 0) - 400), m.index);
		const last = [...before.matchAll(annotation)].pop();
		const tail = last ? before.slice((last.index ?? 0) + last[0].length) : "";
		out.push({
			at: m.index ?? 0,
			prefix: last && !/\bclass\s/.test(tail) ? firstString(last[1]) ?? "" : ""
		});
	}
	return out;
}
/** NestJS: `@Controller('artigos')` na classe e `@Get(':slug')`, `@Post()` nos métodos. */
function nestRoutes(text) {
	if (!/@Controller\(/.test(text)) return [];
	const classes = classPrefixes(text, /@Controller\(([^)]*)\)/g);
	const out = [];
	for (const m of text.matchAll(/@(Get|Post|Put|Patch|Delete|Head|Options|All)\(([^)]*)\)/g)) {
		const cls = classes.filter((c) => c.at < (m.index ?? 0)).pop();
		if (!cls) continue;
		out.push({
			method: m[1] === "All" ? "*" : m[1].toUpperCase(),
			path: join(cls.prefix, firstString(m[2]) ?? ""),
			line: lineAt$1(text, m.index ?? 0)
		});
	}
	return out;
}
/**
* Spring: `@RequestMapping("/owners")` na classe e `@GetMapping`, `@GetMapping("/{id}")`, `@PostMapping(value = {"/x"})`
* nos métodos; no método também `@RequestMapping(path = "/x", method = POST)` (ou `RequestMethod.DELETE`, ou a lista
* `{GET, POST}`).
*/
function springRoutes(text) {
	if (!/@(Get|Post|Put|Patch|Delete|Request)Mapping\b/.test(text)) return [];
	const classes = classPrefixes(text, /@RequestMapping\(([^)]*)\)\s*(?:@\w+(?:\([^)]*\))?\s*)*(?:public\s+|final\s+|abstract\s+)*$/g);
	const out = [];
	for (const m of text.matchAll(/@(Get|Post|Put|Patch|Delete)Mapping\b(?:\(([^)]*)\))?/g)) {
		const cls = classes.filter((c) => c.at < (m.index ?? 0)).pop();
		out.push({
			method: m[1].toUpperCase(),
			path: join(cls?.prefix ?? "", firstString(m[2]) ?? ""),
			line: lineAt$1(text, m.index ?? 0)
		});
	}
	for (const m of text.matchAll(/@RequestMapping\(([^)]*)\)/g)) {
		const after = text.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 400);
		const decl = after.slice(0, Math.max(0, after.search(/[{;]/)) || after.length);
		if (/\b(class|interface|enum|record)\s/.test(decl)) continue;
		const methods = [...(/method\s*=\s*(\{[^}]*\}|[\w.]+)/.exec(m[1])?.[1] ?? "").matchAll(/\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map((x) => x[1]);
		const cls = classes.filter((c) => c.at < (m.index ?? 0)).pop();
		const path = join(cls?.prefix ?? "", firstString(m[1]) ?? "");
		for (const method of methods.length ? methods : ["*"]) out.push({
			method,
			path,
			line: lineAt$1(text, m.index ?? 0)
		});
	}
	return out;
}
const REST = [
	[
		"index",
		"GET",
		""
	],
	[
		"create",
		"POST",
		""
	],
	[
		"show",
		"GET",
		"/:id"
	],
	[
		"update",
		"PATCH",
		"/:id"
	],
	[
		"update",
		"PUT",
		"/:id"
	],
	[
		"destroy",
		"DELETE",
		"/:id"
	]
];
/** Rails: `config/routes.rb` com `get "x"`, `post "x" => "c#a"`, `resources :x` (as cinco ações REST, com only/except) e o prefixo de `namespace`/`scope`. */
function railsRoutes(text) {
	const out = [];
	const stack = [];
	const COLLECTION = "\0collection";
	const prefix = (collection = false) => {
		const parts = [];
		for (const s of collection ? [...stack, COLLECTION] : stack) if (s === COLLECTION) {
			if (parts.length && /\/:id$/.test(parts.at(-1))) parts[parts.length - 1] = parts.at(-1).replace(/\/:id$/, "");
		} else parts.push(s);
		return join(...parts);
	};
	text.split("\n").forEach((raw, i) => {
		const line = raw.replace(/#.*$/, "").trim();
		if (!line) return;
		const opens = /\bdo(\s*\|[^|]*\|)?\s*$/.test(line);
		const verb = /^(get|post|put|patch|delete|match)\s+(?:(['"])([^'"]*)\2|:(\w+))/.exec(line);
		const res = /^(resources?)\s+:(\w+)(.*)$/.exec(line);
		const scope = /^(namespace|scope)\s+(?:(['"])([^'"]*)\2|:(\w+))?(.*)$/.exec(line);
		if (/^collection\s+do\b/.test(line)) {
			stack.push(COLLECTION);
			return;
		}
		if (verb) {
			const path = verb[3] ?? verb[4];
			const method = verb[1] === "match" ? /via:\s*\[?\s*:(\w+)/.exec(line)?.[1] ?? "*" : verb[1];
			out.push({
				method: method === "*" ? "*" : method.toUpperCase(),
				path: join(prefix(/on:\s*:collection\b/.test(line)), path),
				line: i + 1
			});
		} else if (res) {
			const base = join(prefix(), res[2]);
			const only = /only:\s*(?:\[([^\]]*)\]|:(\w+))/.exec(res[3]);
			const except = /except:\s*(?:\[([^\]]*)\]|:(\w+))/.exec(res[3]);
			const list = (m) => m ? (m[1] ?? m[2]).split(",").map((s) => s.trim().replace(/^:/, "")) : void 0;
			const keep = list(only);
			const drop = list(except) ?? [];
			for (const [action, method, tail] of REST) {
				if (res[1] === "resource" && tail) continue;
				if (keep && !keep.includes(action) || drop.includes(action)) continue;
				out.push({
					method,
					path: `${base}${tail}`,
					line: i + 1
				});
			}
			if (opens) stack.push(`${res[2]}${res[1] === "resources" ? "/:id" : ""}`);
			return;
		} else if (scope && opens) {
			const path = scope[1] === "namespace" ? scope[4] ?? scope[3] ?? "" : scope[3] ?? scope[4] ?? /path:\s*(['"])([^'"]*)\1/.exec(scope[5] ?? "")?.[2] ?? "";
			stack.push(path);
			return;
		}
		if (opens) stack.push("");
		else if (/^end\b/.test(line)) stack.pop();
	});
	return out;
}
/** Rota pelo arquivo (Next.js App Router, Medusa): `.../app/x/[id]/route.ts` ou `.../api/x/[id]/route.ts` com os métodos exportados. */
function fileRoutes(file, text) {
	if (!/(?:^|\/)(?:app|api)\/(.*?)\/?route\.(?:ts|js|mjs)$/.exec(file)) return [];
	const underApi = /(?:^|\/)src\/api\//.test(file) || !/(?:^|\/)app\//.test(file);
	const dir = (/(?:^|\/)app\//.test(file) && !underApi ? file.slice(file.lastIndexOf("app/") + 4) : file.slice(file.lastIndexOf("api/") + 4)).replace(/\/?route\.\w+$/, "");
	const path = join(...dir.split("/").filter((s) => !/^\(.*\)$/.test(s)).map((s) => s.replace(/^\[\.{0,3}(\w+)\]$/, ":$1")));
	const out = [];
	for (const x of text.matchAll(/^export\s+(?:const|(?:async\s+)?function)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/gm)) out.push({
		method: x[1],
		path,
		line: lineAt$1(text, x.index ?? 0)
	});
	return out;
}
/** gRPC: `rpc Metodo(Pedido) returns (Resposta)` dentro de `service X` vira `POST /<pacote>.X/Metodo`. */
function protoRoutes(text) {
	const pkg = /^\s*package\s+([\w.]+)\s*;/m.exec(text)?.[1];
	const out = [];
	for (const s of text.matchAll(/\bservice\s+(\w+)\s*\{/g)) {
		const start = (s.index ?? 0) + s[0].length;
		let depth = 1;
		let end = start;
		while (end < text.length && depth > 0) {
			if (text[end] === "{") depth++;
			else if (text[end] === "}") depth--;
			end++;
		}
		const body = text.slice(start, end);
		for (const r of body.matchAll(/\brpc\s+(\w+)\s*\(/g)) out.push({
			method: "POST",
			path: `/${pkg ? `${pkg}.` : ""}${s[1]}/${r[1]}`,
			line: lineAt$1(text, start + (r.index ?? 0))
		});
	}
	return out;
}
/**
* Go com grupos (Gitea/macaron, chi): `m.Group("/repos", func() { m.Get("/x") })` e `r.Route("/x", func(r chi.Router) {...})`
* prefixam as rotas de dentro; `m.Combo("/x").Get(h).Post(h)` é uma rota por método.
*/
function goRoutes(text) {
	if (!/\.(Group|Route|Combo)\(\s*"/.test(text)) return [];
	const out = [];
	const stack = [];
	let depth = 0;
	const prefix = () => join(...stack.map((g) => g.prefix));
	for (const m of text.matchAll(/\b\w+\.(Group|Route)\(\s*"([^"]*)"\s*,\s*func\b[^{]*\{|\b\w+\.Combo\(\s*"([^"]*)"\s*\)((?:\s*\.\s*(?:Get|Post|Put|Patch|Delete|Head|Options)\([^()]*(?:\([^()]*\)[^()]*)*\))+)|\b\w+\.(Get|Post|Put|Patch|Delete|Head|Options|Any)\(\s*"([^"]*)"|[{}]/g)) {
		const at = m.index ?? 0;
		if (m[0] === "{") depth++;
		else if (m[0] === "}") {
			depth--;
			while (stack.length && stack.at(-1).depth > depth) stack.pop();
		} else if (m[1]) {
			depth++;
			stack.push({
				prefix: m[2],
				depth
			});
		} else if (m[3] !== void 0) for (const v of m[4].matchAll(/\.\s*(Get|Post|Put|Patch|Delete|Head|Options)\(/g)) out.push({
			method: v[1].toUpperCase(),
			path: join(prefix(), m[3]),
			line: lineAt$1(text, at)
		});
		else if (m[5]) out.push({
			method: m[5] === "Any" ? "*" : m[5].toUpperCase(),
			path: join(prefix(), m[6]),
			line: lineAt$1(text, at)
		});
	}
	return out;
}
/** ASP.NET Minimal API com grupos: `var api = app.MapGroup("api/catalog")` e `api.MapGet("/items/{id}")`; grupo de grupo soma os prefixos. */
function mapGroupRoutes(text) {
	if (!/\.MapGroup\(/.test(text)) return [];
	const groups = /* @__PURE__ */ new Map();
	for (const g of text.matchAll(/\b(\w+)\s*=\s*(\w+)\.MapGroup\(\s*@?"([^"]*)"/g)) groups.set(g[1], join(groups.get(g[2]) ?? "", g[3]));
	const out = [];
	for (const m of text.matchAll(/\b(\w+)\.Map(Get|Post|Put|Patch|Delete)\s*\(\s*@?"([^"]*)"/g)) {
		const base = groups.get(m[1]);
		if (base !== void 0) out.push({
			method: m[2].toUpperCase(),
			path: join(base, m[3]),
			line: lineAt$1(text, m.index ?? 0)
		});
	}
	return out;
}
const ABP_VERBS = [
	[/^(GetList|GetAll|Get)/, "GET"],
	[/^(Put|Update)/, "PUT"],
	[/^(Delete|Remove)/, "DELETE"],
	[/^(Create|Add|Insert|Post)/, "POST"],
	[/^Patch/, "PATCH"]
];
const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2").toLowerCase();
/**
* ABP: o application service vira controller por convenção, sem `[Route]` (`BookAppService : ApplicationService` ou
* `CrudAppService<...>`). A rota é `/api/app/<serviço>` com o nome da classe sem `AppService` em kebab-case, o verbo
* pelo começo do método (Get, GetList → GET; Update, Put → PUT; Delete, Remove → DELETE; Create, Add, Insert, Post →
* POST; Patch → PATCH; o resto POST), o parâmetro `id` como `{id}` e o que sobra do nome (sem o verbo e o `Async`) como
* o último segmento. O `CrudAppService` traz os cinco métodos herdados na linha da classe. A classe com `[Route]` ou
* `[RemoteService(false)]` fica de fora (a primeira já sai pelos atributos do MVC).
*/
function abpRoutes(text) {
	if (!/\bclass\s+\w+AppService\b/.test(text)) return [];
	const out = [];
	for (const c of text.matchAll(/\bclass\s+(\w+?)(?:AppService|ApplicationService)\b(?:<[^>{]*>)?\s*:\s*([^{]*)\{/g)) {
		const bases = c[2];
		if (!/\b(?:ApplicationService|\w*AppService|IApplicationService|I\w+AppService)\b/.test(bases)) continue;
		const at = c.index ?? 0;
		const attrs = text.slice(Math.max(0, at - 400), at).split(/[;}]/).pop() ?? "";
		if (/\[\s*(?:Route|RemoteService\s*\(\s*(?:false|IsEnabled\s*=\s*false))/.test(attrs)) continue;
		const base = `/api/app/${kebab(c[1])}`;
		const classLine = lineAt$1(text, at);
		if (/\b(?:Abstract)?KeyedCrudAppService\b|\bCrudAppService\b/.test(bases)) out.push({
			method: "GET",
			path: `${base}/{id}`,
			line: classLine
		}, {
			method: "GET",
			path: base,
			line: classLine
		}, {
			method: "POST",
			path: base,
			line: classLine
		}, {
			method: "PUT",
			path: `${base}/{id}`,
			line: classLine
		}, {
			method: "DELETE",
			path: `${base}/{id}`,
			line: classLine
		});
		const open = at + c[0].length - 1;
		const body = text.slice(open, blockEnd(text, open));
		let depth = 0;
		for (let i = 0; i < body.length; i++) {
			const ch = body[i];
			if (ch === "{") depth++;
			else if (ch === "}") depth--;
			else if (depth === 1 && ch === "p" && /^public\b/.test(body.slice(i, i + 7)) && /\W/.test(body[i - 1] ?? " ")) {
				const sig = /^public\s+(?!static\b|class\b|const\b|enum\b|interface\b|record\b|struct\b)(?:(?:virtual|override|async|new|sealed)\s+)*[\w<>\[\],.?\s]+?\s+(\w+)\s*\(([^)]*)\)/.exec(body.slice(i, i + 600));
				if (!sig || sig[1] === c[1] + "AppService" || sig[1] === c[1] + "ApplicationService") continue;
				const name = sig[1].replace(/Async$/, "");
				const verb = ABP_VERBS.find(([re]) => re.test(name));
				const rest = verb ? name.replace(verb[0], "") : name;
				const path = [
					base,
					/(?:^|,)\s*(?:\[[^\]]*\]\s*)?[\w.<>?]+\s+id\s*(?:[,=]|$)/.test(sig[2].trim()) ? "{id}" : "",
					rest ? kebab(rest) : ""
				].filter(Boolean).join("/");
				out.push({
					method: verb?.[1] ?? "POST",
					path,
					line: lineAt$1(text, open + i)
				});
			}
		}
	}
	return out;
}
/** O corpo de um bloco `{ ... }` a partir do `{` em `open`: o índice depois do `}` que o fecha. */
function blockEnd(text, open) {
	let depth = 0;
	for (let i = open; i < text.length; i++) if (text[i] === "{") depth++;
	else if (text[i] === "}" && --depth === 0) return i + 1;
	return text.length;
}
const GO_ROUTER_TYPE = /\*?\s*(?:gin\.(?:RouterGroup|IRoutes|IRouter|Engine)|echo\.(?:Group|Echo)|chi\.Router|fiber\.Router|mux\.Router)\b/;
const GO_VERBS = "GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|Any|Get|Post|Put|Patch|Delete|Head|Options";
/**
* Go (gin, echo, chi, fiber) com o roteador passado entre funções: `v1 := r.Group("/api")`, `x := v1.Group("/users")`
* somam o prefixo no arquivo; a função que recebe o grupo (`func ArticlesRegister(router *gin.RouterGroup)`) declara
* rotas relativas a ele (`scope` `go:<pacote>.<Funcao>`), e quem a chama com um grupo (`articles.ArticlesRegister(
* v1.Group("/articles"))`) a monta com o prefixo (`RouteMount`). Rotas com caminho vazio (`router.POST("", h)`) são a raiz
* do grupo.
*/
function goScopedRoutes(text) {
	const routes = [];
	const mounts = [];
	if (!GO_ROUTER_TYPE.test(text) && !/\.Group\(\s*"/.test(text)) return {
		routes,
		mounts
	};
	const pkg = /^\s*package\s+(\w+)/m.exec(text)?.[1] ?? "";
	const imports = /* @__PURE__ */ new Map();
	for (const block of text.matchAll(/\bimport\s*(?:\(([^)]*)\)|([^\n]*))/g)) for (const m of (block[1] ?? block[2] ?? "").matchAll(/(?:^|\n)\s*(\w+\s+)?"([^"]+)"/g)) {
		const name = m[2].split("/").filter((s) => !/^v\d+$/.test(s)).at(-1).replace(/[^\w].*$/, "");
		imports.set(m[1]?.trim() || name, name);
	}
	const key = (fn) => `go:${pkg}.${fn}`;
	for (const f of text.matchAll(/^func\s+(?:\([^)]*\)\s*)?(\w+)\s*\(([^)]*)\)[^{\n]*\{/gm)) {
		const fnName = f[1];
		const start = (f.index ?? 0) + f[0].length - 1;
		const end = blockEnd(text, start);
		const body = text.slice(start, end);
		const offset = start;
		const vars = /* @__PURE__ */ new Map();
		for (const p of f[2].split(",")) {
			const m = /^\s*(\w+)\s+(.+)$/.exec(p);
			if (m && GO_ROUTER_TYPE.test(m[2])) vars.set(m[1], {
				prefix: "",
				scoped: true
			});
		}
		const re = new RegExp(`\\b(\\w+)\\s*:?=\\s*(?:(\\w+)\\.Group\\(\\s*"([^"]*)"\\s*\\)|(?:gin|echo|fiber|chi)\\.(?:Default|New|NewRouter)\\(\\))|\\b(\\w+)\\.(${GO_VERBS})\\(\\s*"([^"]*)"|\\b(?:(\\w+)\\.)?([A-Z]\\w*)\\(\\s*(\\w+)(?:\\.Group\\(\\s*"([^"]*)"\\s*\\))?\\s*[,)]`, "g");
		for (const m of body.matchAll(re)) {
			const line = lineAt$1(text, offset + (m.index ?? 0));
			if (m[1]) {
				const base = m[2] ? vars.get(m[2]) : void 0;
				if (m[2] && !base && !/^(r|router|e|app|engine|g)$/.test(m[2])) continue;
				vars.set(m[1], {
					prefix: m[2] ? join(base?.prefix ?? "", m[3]) : "",
					scoped: base?.scoped ?? false
				});
			} else if (m[4]) {
				const v = vars.get(m[4]);
				if (!v) continue;
				routes.push({
					method: m[5] === "Any" ? "*" : m[5].toUpperCase(),
					path: join(v.prefix, m[6]),
					line,
					...v.scoped && { scope: key(fnName) }
				});
			} else if (m[8]) {
				const v = vars.get(m[9]);
				if (!v && m[10] === void 0) continue;
				if (m[7] && !imports.has(m[7])) continue;
				mounts.push({
					scope: `go:${m[7] ? imports.get(m[7]) : pkg}.${m[8]}`,
					...v?.scoped && { parent: key(fnName) },
					prefix: join(v?.prefix ?? "", m[10] ?? ""),
					line
				});
			}
		}
	}
	return {
		routes,
		mounts
	};
}
const PY_VERBS = "get|post|put|patch|delete|head|options";
/** O módulo Python do arquivo: `app/api/routes/users.py` → `app.api.routes.users` (o `__init__.py` é o pacote). */
const pyModule = (file) => file.replace(/\.py$/i, "").replace(/\/__init__$/, "").split("/").join(".");
/**
* FastAPI (e Starlette) com roteadores montados: `router = APIRouter(prefix="/x")` e `@router.get("")` declaram rotas
* relativas ao roteador (`scope` `py:<módulo>:<variável>`); `pai.include_router(modulo.router, prefix="/y")` o monta
* dentro de outro roteador ou do app (`RouteMount`). O módulo vem dos imports do arquivo (absolutos e relativos). O
* prefixo que não é texto (`prefix=settings.api_prefix`) não entra.
*/
function pyScopedRoutes(file, text) {
	const routes = [];
	const mounts = [];
	for (const m of text.matchAll(/^\s*(\w*prefix\w*)\s*(?::\s*\w+\s*)?=\s*(['"])(\/[^'"]*)\2\s*$/gim)) mounts.push({
		scope: "",
		prefix: m[3],
		prefixRef: m[1],
		line: lineAt$1(text, m.index ?? 0)
	});
	if (!/\bAPIRouter\(|\binclude_router\(/.test(text)) return {
		routes,
		mounts
	};
	const mod = pyModule(file);
	const pkgOf = (m, isInit) => isInit ? m : m.split(".").slice(0, -1).join(".");
	const here = pkgOf(mod, /\/__init__\.py$/i.test(file));
	const absolute = (from) => {
		const dots = /^\.*/.exec(from)[0].length;
		if (!dots) return from;
		return [...here.split(".").slice(0, here.split(".").length - (dots - 1)), from.slice(dots)].filter(Boolean).join(".");
	};
	const imports = /* @__PURE__ */ new Map();
	for (const m of text.matchAll(/^\s*from\s+([.\w]+)\s+import\s+\(?([^)\n]*(?:\n[^)\n]*)*?)\)?\s*$/gm)) for (const part of m[2].split(",")) {
		const x = /^\s*(\w+)(?:\s+as\s+(\w+))?\s*$/.exec(part);
		if (x) imports.set(x[2] ?? x[1], `${absolute(m[1])}.${x[1]}`);
	}
	for (const m of text.matchAll(/^\s*import\s+([\w.]+)(?:\s+as\s+(\w+))?/gm)) imports.set(m[2] ?? m[1].split(".")[0], m[2] ? m[1] : m[1].split(".")[0]);
	const routers = /* @__PURE__ */ new Map();
	for (const m of text.matchAll(/^\s*(\w+)\s*(?::\s*\w+\s*)?=\s*APIRouter\(([^)]*)\)/gm)) routers.set(m[1], /prefix\s*=\s*(['"])([^'"]*)\1/.exec(m[2])?.[2] ?? "");
	const apps = new Set([...text.matchAll(/\b(\w+)\s*(?::\s*\w+\s*)?=\s*(?:FastAPI|Starlette)\(/g)].map((m) => m[1]));
	const key = (v) => `py:${mod}:${v}`;
	for (const m of text.matchAll(new RegExp(`@(\\w+)\\.(${PY_VERBS}|api_route)\\(\\s*(['"])([^'"]*)\\3`, "g"))) {
		const prefix = routers.get(m[1]);
		if (prefix === void 0) continue;
		routes.push({
			method: m[2] === "api_route" ? "*" : m[2].toUpperCase(),
			path: join(prefix, m[4]),
			line: lineAt$1(text, m.index ?? 0),
			scope: key(m[1])
		});
	}
	for (const m of text.matchAll(/\b(\w+)\.include_router\(\s*([\w.]+)([^)]*)\)/g)) {
		const parent = routers.has(m[1]) ? key(m[1]) : apps.has(m[1]) ? void 0 : null;
		if (parent === null) continue;
		const [head, ...rest] = m[2].split(".");
		let child;
		if (rest.length && imports.has(head)) child = `py:${imports.get(head)}:${rest.join(".")}`;
		else if (!rest.length && imports.has(head)) {
			const full = imports.get(head);
			child = `py:${full.split(".").slice(0, -1).join(".")}:${full.split(".").at(-1)}`;
		} else if (!rest.length && routers.has(head)) child = key(head);
		if (!child) continue;
		const ref = /prefix\s*=\s*(?:\w+\.)+(\w+)/.exec(m[3])?.[1];
		mounts.push({
			scope: child,
			...parent && { parent },
			prefix: /prefix\s*=\s*(['"])([^'"]*)\1/.exec(m[3])?.[2] ?? "",
			...ref && { prefixRef: ref },
			line: lineAt$1(text, m.index ?? 0)
		});
	}
	return {
		routes,
		mounts
	};
}
/** As rotas relativas a um roteador montado em outro arquivo e as montagens: Go e FastAPI. */
function scopedRoutes(file, text) {
	if (/\.go$/i.test(file)) return goScopedRoutes(text);
	if (/\.py$/i.test(file)) return pyScopedRoutes(file, text);
	return {
		routes: [],
		mounts: []
	};
}
/** As rotas dos frameworks acima que o arquivo tem. */
function frameworkRoutes(file, text) {
	if (/\.proto$/i.test(file)) return protoRoutes(text);
	if (/(^|\/)config\/routes(\/[\w-]+)?\.rb$/.test(file)) return railsRoutes(text);
	if (/\.(java|kt)$/i.test(file)) return springRoutes(text);
	if (/\.go$/i.test(file)) return goRoutes(text);
	if (/\.cs$/i.test(file)) return [...mapGroupRoutes(text), ...abpRoutes(text)];
	if (/\.(ts|js|mjs)$/i.test(file)) return [...nestRoutes(text), ...fileRoutes(file, text)];
	return [];
}

// packages/extractors/src/http.ts
/**
* As rotas HTTP que o código declara e as chamadas HTTP que ele faz para fora, lidas do texto, sem rodar nada: os fatos
* `route` e `call`. Com eles, o lint diz onde o catálogo e o código divergiram (code-route-undocumented,
* code-route-missing, code-call-undocumented).
*
* Os padrões cobrem o comum: Express, Fastify, Koa e Hono (`app.get('/x')`), tabelas de rota
* (`['GET', '/x']` ou `['GET', /^\/x$/]`), ASP.NET Minimal API (`MapGet("/x")`) e atributos
* (`[HttpGet("x")]`), Spring (`@GetMapping("/x")`), FastAPI e Flask (`@app.get("/x")`,
* `@app.route("/x", methods=["POST"])`), Go (`HandleFunc("GET /x")`). Chamadas: `fetch`, `axios`,
* `got`, `HttpClient` (`GetAsync`, `PostAsJsonAsync`), `requests`, `http.Get`.
*/
const CODE = /\.(cs|ts|tsx|js|jsx|mjs|cjs|py|go|java|kt|rb|php|proto)$/i;
const METHODS = "get|post|put|patch|delete|head|options";
const ROUTE_PATTERNS = [
	{
		re: new RegExp(`\\b(app|router|server|api|fastify|routes?|r|hono|v\\d|m|e|g|group|mux)\\.(${METHODS})\\(\\s*(['"\`])(/[^'"\`]*)\\3`, "gi"),
		method: (m) => m[2],
		path: (m) => m[4],
		skip: (m) => m[1] === "api" && m[2] === m[2].toUpperCase()
	},
	{
		re: /\[\s*['"](GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)['"]\s*,\s*(?:(['"`])(\/[^'"`]*)\2|\/(\^?\\\/(?:\\.|\[(?:\\.|[^\]\n])*\]|[^/\n\\[])*?)\/[gimsuy]*\s*[,\]])/g,
		method: (m) => m[1],
		path: (m) => m[3] ?? regexPath(m[4])
	},
	{
		re: /\bMap(Get|Post|Put|Patch|Delete)\s*\(\s*@?"([^"]*)"/g,
		method: (m) => m[1],
		path: (m) => m[2]
	},
	{
		re: new RegExp(`@\\w+\\.(${METHODS})\\(\\s*(['"])(/[^'"]*)\\2`, "g"),
		method: (m) => m[1],
		path: (m) => m[3]
	},
	{
		re: /@\w+\.route\(\s*(['"])(\/[^'"]*)\1(?:[^)]*methods\s*=\s*\[\s*['"](\w+)['"])?/g,
		method: (m) => m[3] ?? "GET",
		path: (m) => m[2]
	},
	{
		re: /\bHandle(?:Func)?\(\s*"(GET|POST|PUT|PATCH|DELETE) (\/[^"]*)"/g,
		method: (m) => m[1],
		path: (m) => m[2]
	}
];
const CALL_PATTERNS = [
	{
		re: /\bfetch\(\s*(?:(['"`])([^'"`]*)\1|([^,)]*?['"`]([^'"`]*)['"`]))/g,
		method: () => "*",
		url: (m) => m[2] ?? m[4] ?? ""
	},
	{
		re: /\b(?:api|client|\w+Client)\.(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\(\s*(['"`])([^'"`]*)\2/g,
		method: (m) => m[1],
		url: (m) => m[3]
	},
	{
		re: new RegExp(`\\b(?:axios|got|http|https|client|api|ky|superagent)\\.(${METHODS})\\(\\s*(['"\`])([^'"\`]*)\\2`, "g"),
		method: (m) => m[1],
		url: (m) => m[3]
	},
	{
		re: /\.(Get|Post|Put|Patch|Delete)(?:FromJson|AsJson)?Async\s*(?:<[^>]*>)?\(\s*\$?@?"([^"]*)"/g,
		method: (m) => m[1],
		url: (m) => m[2]
	},
	{
		re: new RegExp(`\\b(?:requests|httpx|session)\\.(${METHODS})\\(\\s*f?(['"])([^'"]*)\\2`, "g"),
		method: (m) => m[1],
		url: (m) => m[3]
	}
];
/** /^\/pedidos\/([\w-]+)\/cancelamento$/ → /pedidos/{}/cancelamento */
function regexPath(source) {
	return source.replace(/^\^/, "").replace(/\$$/, "").replace(/\(\?<(\w+)>(?:\\.|\[(?:\\.|[^\]])*\]|[^()])*\)/g, "{$1}").replace(/\((?!\?)(?:\\.|\[(?:\\.|[^\]])*\]|[^()])*\)/g, "{}").replace(/\\\//g, "/").replace(/\\(.)/g, "$1");
}
/**
* node:http com o roteamento à mão (o que o agente escreve sem framework): `pathname === '/x'` e
* `pathname.match(/^\/x\/([^/]+)$/)`, com o método em `req.method === 'POST'` na mesma condição ou no bloco até a
* próxima comparação de caminho (vários métodos no bloco: uma rota por método); sem método perto, o da condição que
* envolve (`if (req.method === 'GET') {` ainda aberto); sem nenhum, GET. Só em arquivo que lê `req.method` ou compara
* `method === 'GET'`, para a tela do front que compara `location.pathname` não virar rota.
*/
const HAND_PATH = /\b[\w.]*(?:pathname|path|url|rota|caminho)\s*===?\s*(['"`])(\/[^'"`]*)\1/gi;
const HAND_REGEX = /\/(\^\\\/(?:\\.|\[(?:\\.|[^\]\n])*\]|[^/\n\\[])*?)\/[gimsuy]*/g;
const HAND_METHOD = /\bmethod\s*===?\s*['"](GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)['"]/gi;
const REQ_METHOD = /\b(?:req|request|requisicao)\.method\b/;
function handRoutes(text) {
	if (!REQ_METHOD.test(text) && !new RegExp(HAND_METHOD.source, "i").test(text)) return [];
	const anchors = [];
	for (const m of text.matchAll(HAND_PATH)) if (m[2].length > 1) anchors.push({
		index: m.index ?? 0,
		path: m[2]
	});
	for (const m of text.matchAll(HAND_REGEX)) {
		const lineStart = text.lastIndexOf("\n", m.index ?? 0) + 1;
		const lineEnd = text.indexOf("\n", m.index ?? 0);
		const line = text.slice(lineStart, lineEnd < 0 ? void 0 : lineEnd);
		if (!/\.(?:match|exec|test)\(/.test(line)) continue;
		anchors.push({
			index: m.index ?? 0,
			path: regexPath(m[1])
		});
	}
	anchors.sort((a, b) => a.index - b.index);
	const out = [];
	anchors.forEach((a, i) => {
		const from = text.lastIndexOf("\n", a.index) + 1;
		const nextAnchor = anchors[i + 1];
		const to = nextAnchor ? text.lastIndexOf("\n", nextAnchor.index) + 1 : text.length;
		const block = text.slice(from, Math.max(to, a.index + 1));
		const lineEnd = block.indexOf("\n", a.index - from);
		const nextLine = lineEnd < 0 ? "" : block.slice(lineEnd + 1).split("\n").find((l) => l.trim()) ?? "";
		let methods = [...new Set([...block.matchAll(HAND_METHOD)].filter((m) => {
			const at = m.index ?? 0;
			if (lineEnd < 0 || at < lineEnd) return true;
			const between = block.slice(a.index - from, at);
			if ((between.match(/\{/g) ?? []).length > (between.match(/\}/g) ?? []).length) return true;
			const line = block.slice(block.lastIndexOf("\n", at) + 1, block.indexOf("\n", at) < 0 ? void 0 : block.indexOf("\n", at));
			return line === nextLine && /&&|\|\|/.test(line);
		}).map((m) => m[1].toUpperCase()))];
		if (!methods.length) {
			const start = Math.max(0, from - 600);
			const enclosing = [...text.slice(start, from).matchAll(HAND_METHOD)].reverse().find((m) => {
				const between = text.slice(start + (m.index ?? 0), from);
				return (between.match(/\{/g) ?? []).length > (between.match(/\}/g) ?? []).length;
			});
			methods = [enclosing ? enclosing[1].toUpperCase() : "GET"];
		}
		for (const method of methods) out.push({
			method,
			path: a.path,
			line: lineAt(text, a.index)
		});
	});
	return out;
}
/** O caminho de uma URL de chamada: tira a base (`${BASE}`, `{base}`, http://host) e fica do primeiro / em diante. */
function callPath(url) {
	let rest = url.trim();
	rest = rest.replace(/^https?:\/\/[^/]+/, "");
	rest = rest.replace(/^(\$\{[^}]*\}|\{[^}]*\})+/, "");
	if (!rest.startsWith("/")) return null;
	return rest.length > 1 ? rest : null;
}
const lineAt = (text, index) => text.slice(0, index).split("\n").length;
/** As rotas e as chamadas HTTP de um arquivo de código já lido (o sync pelo diff compara o antes e o depois). */
function httpInText(file, text) {
	const routes = [];
	const calls = [];
	const versions = /\.cs$/i.test(file) ? csharpApiVersions(text) : null;
	const paths = (raw, line) => versions ? expandApiVersion(raw, versions.minimal(line)) : [raw];
	if (versions) routes.push(...mvcRoutes(file, text, versions.mvc));
	const prefixed = /* @__PURE__ */ new Set();
	const scoped = scopedRoutes(file, text);
	for (const r of scoped.routes) {
		routes.push({
			method: r.method,
			path: normalizePath(r.path),
			file,
			line: r.line,
			prefixed: true,
			...r.scope && { scope: r.scope }
		});
		prefixed.add(r.line);
	}
	const scopedLines = new Set(prefixed);
	for (const r of frameworkRoutes(file, text)) {
		if (scopedLines.has(r.line)) continue;
		for (const path of paths(r.path, r.line)) routes.push({
			method: r.method,
			path: normalizePath(path),
			file,
			line: r.line,
			prefixed: true
		});
		prefixed.add(r.line);
	}
	for (const p of ROUTE_PATTERNS) for (const m of text.matchAll(p.re)) {
		if (p.skip?.(m)) continue;
		const line = lineAt(text, m.index ?? 0);
		if (prefixed.has(line)) continue;
		const method = p.method(m).toUpperCase();
		for (const path of paths(p.path(m), line)) routes.push({
			method,
			path: normalizePath(path),
			file,
			line
		});
	}
	for (const r of handRoutes(text)) {
		if (prefixed.has(r.line) || routes.some((o) => o.line === r.line && o.method === r.method)) continue;
		routes.push({
			method: r.method,
			path: normalizePath(r.path),
			file,
			line: r.line
		});
	}
	for (const p of CALL_PATTERNS) for (const m of text.matchAll(p.re)) {
		const at = callPath(p.url(m));
		if (!at) continue;
		let method = p.method(m).toUpperCase();
		if (method === "*") {
			const near = /method\s*:\s*['"](\w+)['"]/i.exec(text.slice(m.index ?? 0, (m.index ?? 0) + 300));
			method = near ? near[1].toUpperCase() : "GET";
		}
		calls.push({
			method,
			path: normalizePath(at),
			file,
			line: lineAt(text, m.index ?? 0)
		});
	}
	return {
		routes,
		calls,
		mounts: scoped.mounts,
		...versions?.configured && { apiVersionDefault: versions.configured }
	};
}
/**
* ASP.NET MVC: `[HttpGet("x")]`, `[HttpGet]` (com ou sem `[Route("x")]` na ação), prefixados pelo `[Route]` do
* controller (`[controller]` vira o nome da classe sem "Controller", `[action]` o do método). Template que começa
* com `/` ou `~/` ignora o prefixo. O segmento `v{version:apiVersion}` sai com cada versão da ação (api-versioning.ts).
*/
function mvcRoutes(file, text, versionsOf) {
	const out = [];
	const lines = text.split("\n");
	const attrs = (index) => {
		let a = index;
		while (a > 0 && /^\s*\[/.test(lines[a - 1])) a--;
		let b = index;
		while (b + 1 < lines.length && /^\s*\[/.test(lines[b + 1])) b++;
		return {
			block: lines.slice(a, b + 1).join("\n"),
			after: b + 1
		};
	};
	const classes = [...text.matchAll(/^[^\n]*\bclass\s+(\w+)/gm)].map((m) => {
		const line = lineAt(text, m.index ?? 0) - 1;
		const block = attrs(line).block;
		const route = /\[(?:Route|RoutePrefix)\(\s*@?"([^"]*)"/.exec(block)?.[1] ?? "";
		return {
			at: m.index ?? 0,
			prefix: route.replace(/\[controller\]/gi, m[1].replace(/Controller$/, "")),
			block
		};
	});
	for (const m of text.matchAll(/\[Http(Get|Post|Put|Patch|Delete)\b(?:\s*\(\s*(?:(?:template\s*:\s*)?@?"([^"]*)")?[^)]*\))?(?=\s*[,\]])/g)) {
		const line = lineAt(text, m.index ?? 0);
		const { block, after } = attrs(line - 1);
		let template = m[2] ?? /[[,]\s*Route\(\s*@?"([^"]*)"/.exec(block)?.[1] ?? "";
		const cls = classes.filter((c) => c.at < (m.index ?? 0)).pop();
		const method = /\b(\w+)\s*(?:<[^>]*>)?\s*\(/.exec(lines.slice(after, after + 3).join(" "))?.[1] ?? "";
		if (!template && !cls?.prefix) continue;
		if (/^~?\//.test(template)) template = template.replace(/^~/, "");
		else template = [cls?.prefix ?? "", template].filter(Boolean).join("/");
		template = template.replace(/\[action\]/gi, method);
		for (const path of expandApiVersion(template, versionsOf(block, cls?.block ?? ""))) out.push({
			method: m[1].toUpperCase(),
			path: normalizePath(path),
			file,
			line
		});
	}
	return out;
}
/** As rotas que o código declara e as chamadas HTTP que ele faz para fora (as mesmas do lint code-route-*). */
const httpSource = {
	id: "http",
	kinds: [
		"route",
		"call",
		"route-mount"
	],
	matches: (file) => CODE.test(file),
	facts(file, text) {
		const http = httpInText(file, text);
		const seen = /* @__PURE__ */ new Set();
		const out = [
			...http.routes.map((r) => {
				const attributes = {
					...r.scope && { routeScope: r.scope },
					...r.path.includes("vvpost-api-version-default") && { apiVersionPath: r.path }
				};
				return {
					kind: "route",
					name: `${r.method} ${defaultVersion(r.path)}`,
					file,
					line: r.line,
					...Object.keys(attributes).length && { attributes }
				};
			}),
			...http.apiVersionDefault ? [{
				kind: "route-mount",
				name: `api-version-default ${http.apiVersionDefault}`,
				file,
				line: 1,
				attributes: { apiVersionDefault: http.apiVersionDefault }
			}] : [],
			...http.mounts.map((m) => ({
				kind: "route-mount",
				name: `${m.scope} ${m.parent ?? ""} ${m.prefix} ${m.prefixRef ?? ""}`.trim(),
				file,
				line: m.line,
				attributes: {
					routeScope: m.scope,
					...m.parent && { parent: m.parent },
					prefix: m.prefix,
					...m.prefixRef && { prefixRef: m.prefixRef }
				}
			})),
			...http.calls.map((c) => ({
				kind: "call",
				name: `${c.method} ${c.path}`,
				file,
				line: c.line
			}))
		];
		const id = (f) => `${f.kind} ${f.name} ${String(f.attributes?.["routeScope"] ?? "")}`;
		return out.filter((f) => !seen.has(id(f)) && !!seen.add(id(f)));
	},
	renameable: ["route"],
	citation: (f) => f.kind === "route" || f.kind === "call" ? routeCitation(f.name) : void 0
};

// packages/extractors/src/limits.ts
/**
* Cache e limites. Dois fatos citáveis:
*
* - `cache`: a chave de cache que o código grava, com o parâmetro trocado por `{}` (`cache:cep:{}`), a tecnologia e o
*   tempo de vida (`IMemoryCache`, `IDistributedCache`, `HybridCache`, Redis, cache-manager, Django), as políticas do
*   OutputCache e os caches do Spring (`@Cacheable("produtos")`).
* - `rate-limit`: a política de limite (`AddRateLimiter` com `AddPolicy`/`AddFixedWindowLimiter`, express-rate-limit,
*   o ThrottlerModule do NestJS, o Limiter do slowapi, o `@RateLimiter` do Resilience4j), com o tipo, as requisições e
*   a janela. A constante que dá nome à política (`public const string Limite = "cep"`) vira o id do fato, para a rota
*   que exige `.RequireRateLimiting(Limite)` achar a política (extractors/src/access.ts lê o que cada rota exige).
*/
const UNITS$1 = {
	Milliseconds: "ms",
	Seconds: "s",
	Minutes: "min",
	Hours: "h",
	Days: "d"
};
/** As durações escritas no trecho (`TimeSpan.FromDays(7)`, `timedelta(minutes=5)`, `ttl: 60000`), legíveis. */
function durations(text) {
	const out = [];
	for (const m of text.matchAll(/TimeSpan\.From(Milliseconds|Seconds|Minutes|Hours|Days)\(\s*([\d.]+)\s*\)/g)) out.push(`${m[2]} ${UNITS$1[m[1]]}`);
	for (const m of text.matchAll(/timedelta\(\s*(seconds|minutes|hours|days)\s*=\s*([\d.]+)/g)) out.push(`${m[2]} ${UNITS$1[`${m[1][0].toUpperCase()}${m[1].slice(1)}`]}`);
	return [...new Set(out)];
}
/** A chave com os parâmetros trocados por `{}`: `$"cep:{cep}"`, `` `user:${id}` ``, `f"user:{id}"`, `"user:" + id`. */
function cacheKey(raw) {
	const m = /^(?:\$|f)?(["'`])((?:[^"'`\\]|\\.)*)\1(\s*\+[\s\S]*)?$/.exec(raw.trim());
	if (!m) return void 0;
	const key = (m[2].replace(/\$?\{[^}]*\}/g, "{}") + (m[3] ? "{}" : "")).trim();
	return key && key.length <= 120 ? key : void 0;
}
/** O corpo da chamada que abre no parêntese em `open` (sem os parênteses). */
function callBody(text, open) {
	let depth = 0;
	for (let i = open; i < text.length && i < open + 2e4; i++) if (text[i] === "(") depth++;
	else if (text[i] === ")" && --depth === 0) return text.slice(open + 1, i);
	return "";
}
/** As requisições e a janela de um limite: `PermitLimit = 30`, `cfg.GetValue("Limites:X", 30)`, `Window = TimeSpan.FromMinutes(1)`. */
function limitOf(text) {
	const permit = /\b(?:PermitLimit|TokenLimit)\s*=\s*(?:(\d+)|[\w.]*GetValue(?:<\w+>)?\(\s*"([^"]+)"\s*,\s*(\d+)\s*\))/.exec(text);
	const count = permit ? permit[1] ?? `${permit[3]} (${permit[2]})` : /\b(?:max|limit|points)\s*:\s*(\d+)/.exec(text)?.[1];
	const window = /\b(?:Window|ReplenishmentPeriod)\s*=\s*TimeSpan\.From(\w+)\(\s*([\d.]+)\s*\)/.exec(text);
	const ms = /\b(?:windowMs|ttl|duration)\s*:\s*([\d_ *]+)/.exec(text)?.[1];
	const per = window ? `${window[2]} ${UNITS$1[window[1]]}` : ms ? msText(ms) : void 0;
	return [count && `${count} req`, per && `por ${per}`].filter(Boolean).join(" ");
}
function msText(expr) {
	const parts = expr.replace(/_/g, "").split("*").map((s) => Number(s.trim()));
	if (parts.some((n) => !Number.isFinite(n))) return void 0;
	const ms = parts.reduce((a, b) => a * b, 1);
	return ms % 36e5 === 0 ? `${ms / 36e5} h` : ms % 6e4 === 0 ? `${ms / 6e4} min` : ms % 1e3 === 0 ? `${ms / 1e3} s` : `${ms} ms`;
}
const LIMITER = /\bAdd(FixedWindow|SlidingWindow|TokenBucket|Concurrency)Limiter\(\s*(?:policyName\s*:\s*)?(?:"([^"]+)"|((?:\w+\.)*\w+))/g;
const KIND_PT = {
	FixedWindow: "janela fixa",
	SlidingWindow: "janela deslizante",
	TokenBucket: "balde de fichas",
	Concurrency: "concorrência"
};
function rateLimits(file, text) {
	const out = [];
	const add = (name, index, detail, id, kind = "rate-limit") => {
		if (!name || out.some((f) => f.name === name)) return;
		out.push({
			kind,
			name,
			file,
			line: lineOf$1(text, index),
			...detail && { detail },
			...id && { id }
		});
	};
	const declare = (literal, constant, index, detail) => literal ? add(literal, index, detail) : constant?.includes(".") ? add(constant, index, detail, void 0, "rate-limit-ref") : add(constant, index, detail);
	for (const m of text.matchAll(/\bAddRateLimiter\(/g)) {
		const start = (m.index ?? 0) + m[0].length - 1;
		const body = callBody(text, start);
		for (const p of body.matchAll(/\bAddPolicy(?:<[^>]*>)?\(\s*(?:"([^"]+)"|((?:\w+\.)*\w+))\s*,/g)) {
			const stmt = statementAt(body, p.index ?? 0);
			const kind = /Get(FixedWindow|SlidingWindow|TokenBucket|Concurrency)Limiter/.exec(stmt)?.[1];
			declare(p[1], p[2], start + (p.index ?? 0), [kind ? KIND_PT[kind] : "política", limitOf(stmt)].filter(Boolean).join(" · "));
		}
		for (const p of body.matchAll(LIMITER)) declare(p[2], p[3], start + (p.index ?? 0), [KIND_PT[p[1]], limitOf(statementAt(body, p.index ?? 0))].filter(Boolean).join(" · "));
	}
	if (/RateLimitPartition|RequireRateLimiting|EnableRateLimiting/.test(text)) {
		const kind = /Get(FixedWindow|SlidingWindow|TokenBucket|Concurrency)Limiter/.exec(text)?.[1];
		const partition = /RateLimitPartition\.Get\w+Limiter\(/.exec(text);
		const detail = [kind ? KIND_PT[kind] : "política", partition ? limitOf(statementAt(text, partition.index ?? 0)) : ""].filter(Boolean).join(" · ");
		for (const c of text.matchAll(/\bconst\s+string\s+(\w+)\s*=\s*"([^"]+)"/g)) {
			if (!new RegExp(`(?:RequireRateLimiting|EnableRateLimiting)\\(\\s*(?:\\w+\\.)?${c[1]}\\s*\\)`).test(text) && !/Limit|Limite/.test(c[1])) continue;
			let cls;
			for (const k of text.slice(0, c.index ?? 0).matchAll(/\bclass\s+(\w+)/g)) cls = k[1];
			add(c[2], c.index ?? 0, detail, cls ? `${cls}.${c[1]}` : c[1]);
		}
	}
	for (const m of text.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*(?:rateLimit|RateLimit|slowDown)\(\s*\{/g)) add(m[1], m.index ?? 0, ["express-rate-limit", limitOf(statementAt(text, m.index ?? 0))].filter(Boolean).join(" · "));
	for (const m of text.matchAll(/ThrottlerModule\.forRoot(?:Async)?\(/g)) {
		const entries = [...callBody(text, (m.index ?? 0) + m[0].length - 1).matchAll(/\{[^{}]*\}/g)];
		for (const e of entries) add(/\bname\s*:\s*['"]([^'"]+)['"]/.exec(e[0])?.[1] ?? "default", m.index ?? 0, ["Throttler", limitOf(e[0])].filter(Boolean).join(" · "));
	}
	for (const m of text.matchAll(/\bLimiter\([^)]*default_limits\s*=\s*\[\s*['"]([^'"]+)['"]/g)) add("default", m.index ?? 0, `slowapi · ${m[1]}`);
	for (const m of text.matchAll(/@\w+\.limit\(\s*['"]([^'"]+)['"]/g)) add(m[1], m.index ?? 0, "slowapi");
	for (const m of text.matchAll(/@ratelimit\([^)]*rate\s*=\s*['"]([^'"]+)['"]/g)) add(m[1], m.index ?? 0, "django-ratelimit");
	for (const m of text.matchAll(/@RateLimiter\(\s*name\s*=\s*"([^"]+)"/g)) add(m[1], m.index ?? 0, "Resilience4j");
	return out;
}
/** Quem guarda: o tipo do cache no arquivo (o campo injetado, o import). */
function cacheTech(text) {
	if (/\bHybridCache\b/.test(text)) return "HybridCache";
	if (/\bIFusionCache\b/.test(text)) return "FusionCache";
	if (/\bIDistributedCache\b/.test(text)) return "IDistributedCache";
	if (/\bIMemoryCache\b/.test(text)) return "IMemoryCache";
	if (/ioredis|['"]redis['"]|\bredis\b|Redis/.test(text)) return "Redis";
	if (/cache-manager|CACHE_MANAGER/.test(text)) return "cache-manager";
	if (/django\.core\.cache/.test(text)) return "Django cache";
	return "cache";
}
function caches(file, text) {
	const out = [];
	const add = (name, index, detail) => {
		if (!name || out.some((f) => f.name === name)) return;
		out.push({
			kind: "cache",
			name,
			file,
			line: lineOf$1(text, index),
			detail
		});
	};
	const tech = cacheTech(text);
	for (const m of text.matchAll(/\b(\w*(?:[cC]ache|[rR]edis)\w*)\s*\.\s*(Set|SetAsync|SetString|SetStringAsync|GetOrCreate|GetOrCreateAsync|GetOrSetAsync|set|setex|setEx|wrap|get_or_set|set_many)\s*(?:<[^>(]*>)?\(\s*((?:\$|f)?(["'`])(?:[^"'`\\\n]|\\.)*\4(?:\s*\+\s*[\w.]+)?)/g)) {
		const key = cacheKey(m[3]);
		if (!key) continue;
		const stmt = statementAt(text, m.index ?? 0);
		const ttl = durations(stmt);
		const seconds = m[2] === "setex" || m[2] === "setEx" ? /,\s*(\d+)\s*,/.exec(stmt)?.[1] : /['"]EX['"]\s*,\s*(\d+)/.exec(stmt)?.[1] ?? /\btimeout\s*=\s*([\d*\s]+)/.exec(stmt)?.[1]?.trim();
		const life = ttl.length ? ttl.join(" ou ") : seconds ? `${seconds} s` : "";
		add(key, m.index ?? 0, [tech, life].filter(Boolean).join(" · "));
	}
	for (const m of text.matchAll(/\bAddOutputCache\(/g)) {
		const start = (m.index ?? 0) + m[0].length - 1;
		const body = callBody(text, start);
		for (const p of body.matchAll(/\bAdd(?:Base)?Policy\(\s*(?:"([^"]+)"\s*,)?/g)) {
			const stmt = statementAt(body, p.index ?? 0);
			add(p[1] ?? "padrão", start + (p.index ?? 0), ["OutputCache", durations(stmt).join(" ou ")].filter(Boolean).join(" · "));
		}
	}
	for (const m of text.matchAll(/@Cacheable\(\s*(?:(?:value|cacheNames)\s*=\s*)?\{?\s*((?:"[^"]+"\s*,?\s*)+)/g)) for (const n of m[1].matchAll(/"([^"]+)"/g)) add(n[1], m.index ?? 0, "Spring Cache");
	for (const m of text.matchAll(/@CacheKey\(\s*['"]([^'"]+)['"]\s*\)/g)) {
		const ttl = /@CacheTTL\(\s*(\d+)\s*\)/.exec(text.slice(Math.max(0, (m.index ?? 0) - 200), (m.index ?? 0) + 200))?.[1];
		add(m[1], m.index ?? 0, ["NestJS cache", ttl && `${ttl}`].filter(Boolean).join(" · "));
	}
	return out;
}
const limitsSource = {
	id: "limits",
	kinds: [
		"cache",
		"rate-limit",
		"rate-limit-ref"
	],
	matches: (file) => CODE$1.test(file),
	facts(file, raw) {
		if (!/[cC]ache|[rR]edis|[lL]imit|Throttl/.test(raw)) return [];
		const text = C_LIKE.test(file) ? withoutComments(raw) : raw;
		return [...caches(file, text), ...rateLimits(file, text)];
	},
	renameable: ["cache", "rate-limit"],
	citation: (f) => citeByName(f.kind, f.name)
};
/**
* O limite e o cache que um trecho de rota pede (a cadeia da Minimal API, os atributos, os decoradores, os argumentos
* do Express): extractors/src/access.ts guarda os nomes na rota (`limits`, `caches`), e o {{> limits}} liga a política
* às rotas.
*/
function routeLimitsIn(text) {
	const limits = /* @__PURE__ */ new Set();
	const caches = /* @__PURE__ */ new Set();
	if (!/[lL]imit|Throttl|[cC]ache/.test(text)) return {
		limits: [],
		caches: []
	};
	for (const m of text.matchAll(/(?:\.RequireRateLimiting|\[EnableRateLimiting)\(\s*(?:"([^"]+)"|((?:\w+\.)*\w+))\s*\)/g)) limits.add(m[1] ?? m[2]);
	for (const m of text.matchAll(/@Throttle\(\s*\{\s*(\w+)\s*:/g)) limits.add(m[1]);
	for (const m of text.matchAll(/@\w+\.limit\(\s*['"]([^'"]+)['"]/g)) limits.add(m[1]);
	for (const m of text.matchAll(/@ratelimit\([^)]*rate\s*=\s*['"]([^'"]+)['"]/g)) limits.add(m[1]);
	for (const m of text.matchAll(/@RateLimiter\(\s*name\s*=\s*"([^"]+)"/g)) limits.add(m[1]);
	for (const m of text.matchAll(/[(,]\s*(\w*(?:[lL]imiter|RateLimit|rateLimit)\w*)\s*(?=[,)])/g)) limits.add(m[1]);
	for (const m of text.matchAll(/\.CacheOutput\(\s*(?:"([^"]+)"|(\w+\s*=>[^)]*(?:\([^)]*\)[^)]*)*))?\s*\)/g)) caches.add(m[1] ?? (m[2] ? `inline · ${durations(m[2]).join(" ou ") || "política na rota"}` : "padrão"));
	for (const m of text.matchAll(/\[(OutputCache|ResponseCache)(?:\(([^\]]*)\))?\]/g)) {
		const args = m[2] ?? "";
		const policy = /PolicyName\s*=\s*"([^"]+)"/.exec(args)?.[1];
		const duration = /Duration\s*=\s*(\d+)/.exec(args)?.[1];
		caches.add(policy ?? `${m[1]}${duration ? ` · ${duration} s` : ""}`);
	}
	for (const m of text.matchAll(/@cache_page\(\s*([\d\s*]+)/g)) caches.add(`cache_page · ${m[1].trim()} s`);
	return {
		limits: [...limits],
		caches: [...caches]
	};
}

// packages/extractors/src/access.ts
/**
* Autenticação e acesso por rota, lidos do código: o esquema de autenticação (`auth`), os papéis (`role`) e o que cada
* rota exige (`route-access`, com os marcadores do projeto em `facts.access`, que chegam pela config do extrator).
* O modelo, a matriz e o lint ficam no núcleo (packages/core/src/docs/facts/access.ts).
*/
/** Um tempo do código em texto curto: `TimeSpan.FromMinutes(15)` → 15 min, `'1h'` → 1h, `timedelta(minutes=5)` → 5 min. */
function duration(text) {
	const ts = /TimeSpan\.From(Seconds|Minutes|Hours|Days)\(\s*([\d.]+)\s*\)/.exec(text);
	if (ts) return `${ts[2]} ${{
		Seconds: "s",
		Minutes: "min",
		Hours: "h",
		Days: "d"
	}[ts[1]]}`;
	const py = /timedelta\(\s*(seconds|minutes|hours|days)\s*=\s*([\d.]+)/.exec(text);
	if (py) return `${py[2]} ${{
		seconds: "s",
		minutes: "min",
		hours: "h",
		days: "d"
	}[py[1]]}`;
	return /expiresIn\s*:\s*['"]?(\d+\s*[smhd]?)['"]?/.exec(text)?.[1]?.replace(/\s/g, "");
}
/** O emissor: um texto fixo ou a chave de configuração que o código lê. */
function issuer(text) {
	const m = /\b(?:Authority|ValidIssuer|MetadataAddress|issuer|issuerUri|issuer-uri)\s*[=:]\s*(?:"([^"]+)"|'([^']+)'|(?:[\w.]+\.)?\w*[cC]onfig\w*\[\s*"([^"]+)"\s*\]|[\w.]+\.GetValue<string>\(\s*"([^"]+)"\s*\)|process\.env\.(\w+))/.exec(text);
	if (!m) return void 0;
	return m[1] ?? m[2] ?? (m[3] ?? m[4] ? `config:${m[3] ?? m[4]}` : `env:${m[5]}`);
}
const AUTH = [
	{
		re: /\.AddIdentity(?:Core|ApiEndpoints)?\s*<\s*(\w+)/g,
		name: () => "Identity",
		label: "ASP.NET Identity",
		files: DOTNET
	},
	{
		re: /\.AddDefaultIdentity\s*<\s*(\w+)/g,
		name: () => "Identity",
		label: "ASP.NET Identity",
		files: DOTNET
	},
	{
		re: /\.AddBearerToken\(/g,
		name: () => "BearerToken",
		label: "token de portador do Identity",
		files: DOTNET
	},
	{
		re: /\.AddJwtBearer\(\s*(?:"([^"]+)")?/g,
		name: (m) => m[1] ?? "JwtBearer",
		label: "JWT",
		files: DOTNET
	},
	{
		re: /\.AddOpenIdConnect\(\s*(?:"([^"]+)")?/g,
		name: (m) => m[1] ?? "OpenIdConnect",
		label: "OIDC",
		files: DOTNET
	},
	{
		re: /\.AddCookie\(\s*(?:"([^"]+)")?/g,
		name: (m) => m[1] ?? "Cookie",
		label: "cookie",
		files: DOTNET
	},
	{
		re: /\.AddMicrosoftIdentityWebApi\(/g,
		name: () => "MicrosoftIdentityWebApi",
		label: "Microsoft Entra ID",
		files: DOTNET
	},
	{
		re: /\.Add(Keycloak\w*)\(/g,
		name: (m) => m[1],
		label: "Keycloak",
		files: DOTNET
	},
	{
		re: /\b(?:FallbackPolicy\s*=|SetFallbackPolicy\()/g,
		name: () => "FallbackPolicy",
		label: "toda rota exige login, menos as anônimas",
		files: DOTNET
	},
	{
		re: /\.oauth2ResourceServer\(/g,
		name: () => "OAuth2ResourceServer",
		label: "OAuth2 (Spring)"
	},
	{
		re: /\.oauth2Login\(/g,
		name: () => "OAuth2Login",
		label: "OAuth2 login (Spring)"
	},
	{
		re: /\.httpBasic\(/g,
		name: () => "HttpBasic",
		label: "HTTP Basic (Spring)"
	},
	{
		re: /\.anyRequest\(\)\s*\.authenticated\(\)/g,
		name: () => "FallbackPolicy",
		label: "toda rota exige login, menos as liberadas"
	},
	{
		re: /\bpassport\.use\(\s*(?:['"]([\w-]+)['"]\s*,\s*)?new\s+(\w+)Strategy\b/g,
		name: (m) => `passport-${(m[1] ?? m[2]).toLowerCase()}`,
		label: "Passport"
	},
	{
		re: /\bJwtModule\.register(?:Async)?\(/g,
		name: () => "JwtModule",
		label: "JWT (NestJS)"
	},
	{
		re: /\bregister\(\s*(?:require\(\s*['"]@fastify\/jwt['"]\s*\)|fastifyJwt|jwt)\s*,/g,
		name: () => "fastify-jwt",
		label: "JWT (Fastify)"
	},
	{
		re: /\bjwt\.sign\(/g,
		name: () => "jsonwebtoken",
		label: "JWT"
	},
	{
		re: /\bNextAuth\(/g,
		name: () => "NextAuth",
		label: "NextAuth"
	},
	{
		re: /\bOAuth2PasswordBearer\(/g,
		name: () => "OAuth2PasswordBearer",
		label: "OAuth2 (FastAPI)"
	},
	{
		re: /['"]rest_framework(?:_simplejwt)?\.authentication\.(\w+)['"]/g,
		name: (m) => m[1],
		label: "Django REST framework"
	},
	{
		re: /\bdevise\s+:database_authenticatable/g,
		name: () => "Devise",
		label: "Devise"
	}
];
const ROLE_PATTERNS = [
	{
		re: /\[Authorize\([^\]]*?\bRoles\s*=\s*"([^"]+)"/g,
		names: (m) => m[1].split(",")
	},
	{
		re: /\b(?:RequireRole|IsInRole)\(\s*((?:"[^"]+"\s*,?\s*)+)\)/g,
		names: (m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1])
	},
	{
		re: /\bhas(?:Any)?Role\(\s*((?:'[^']+'\s*,?\s*)+)\)/g,
		names: (m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1])
	},
	{
		re: /@(?:Secured|RolesAllowed)\(\s*\{?\s*((?:"[^"]+"\s*,?\s*)+)\}?\s*\)/g,
		names: (m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1].replace(/^ROLE_/, ""))
	},
	{
		re: /@Roles\(\s*((?:['"][^'"]+['"]\s*,?\s*)+)\)/g,
		names: (m) => [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1])
	},
	{
		re: /\b(?:has_role|require_role|roles_required|role_required)\(\s*((?:['"][^'"]+['"]\s*,?\s*)+)\)/g,
		names: (m) => [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1])
	}
];
/** A política que pede um papel (`AddPolicy("Admin", p => p.RequireRole("Administrador"))`): a matriz liga a política ao papel. */
const POLICY_ROLE = /\.AddPolicy\(\s*"([^"]+)"\s*,\s*\w+\s*=>\s*\w+\s*\.RequireRole\(\s*((?:"[^"]+"\s*,?\s*)+)\)/g;
const accessSource = {
	id: "access",
	kinds: ["auth", "role"],
	matches: (file) => CODE$1.test(file),
	facts(file, raw) {
		if (!/[aA]uth|[rR]ole|[sS]ecured|[pP]assport|[jJ]wt|[iI]dentity|[pP]olicy|[cC]ookie|devise/.test(raw)) return [];
		const text = C_LIKE.test(file) ? withoutComments(raw) : raw;
		const out = [];
		const seen = /* @__PURE__ */ new Set();
		const add = (f) => {
			const k = `${f.kind}\u0000${f.name}`;
			if (seen.has(k)) return;
			seen.add(k);
			out.push(f);
		};
		for (const p of AUTH) {
			if (p.files && !p.files.test(file)) continue;
			for (const m of text.matchAll(p.re)) {
				const at = m.index ?? 0;
				const opts = statementAt(text, at).slice(0, 1500);
				const extra = [issuer(opts) && `emissor ${issuer(opts)}`, duration(opts) && `validade ${duration(opts)}`].filter(Boolean);
				add({
					kind: "auth",
					name: p.name(m),
					file,
					line: lineOf$1(text, at),
					detail: [p.label, ...extra].join(", ")
				});
			}
		}
		const policyRoles = /* @__PURE__ */ new Map();
		for (const m of text.matchAll(POLICY_ROLE)) policyRoles.set(m[1], [...m[2].matchAll(/"([^"]+)"/g)].map((x) => x[1]));
		for (const p of ROLE_PATTERNS) for (const m of text.matchAll(p.re)) for (const name of p.names(m).map((n) => n.trim()).filter(Boolean)) {
			const policies = [...policyRoles].filter(([, roles]) => roles.includes(name)).map(([policy]) => policy);
			add({
				kind: "role",
				name,
				file,
				line: lineOf$1(text, m.index ?? 0),
				detail: policies.length ? `papel, pela política ${policies.join(", ")}` : "papel"
			});
		}
		return out;
	},
	renameable: ["role"],
	citation: (f) => citeByName(f.kind, f.name)
};
const list = (s, quote = "\"") => [...s.matchAll(new RegExp(`${quote}([^${quote}]+)${quote}`, "g"))].map((m) => m[1]);
/** O que um trecho de código (a cadeia da rota, os atributos, os decoradores, o middleware) exige. */
function requirementsIn(text, markers) {
	const { limits, caches } = routeLimitsIn(text);
	const found = {
		requires: [],
		...limits.length && { limits },
		...caches.length && { caches }
	};
	const req = (kind, names) => {
		const clean = names.map((n) => n.trim()).filter(Boolean);
		if (clean.length && !found.requires.some((r) => r.kind === kind && r.names.join() === clean.join())) found.requires.push({
			kind,
			names: clean
		});
	};
	for (const m of text.matchAll(/\.RequireAuthorization\(\s*([^)]*)\)/g)) {
		const args = m[1].trim();
		if (!args) found.authenticated = true;
		else if (/=>/.test(args)) {
			const roles = /RequireRole\(([^)]*)\)/.exec(args);
			if (roles) req("role", list(roles[1]));
			else found.authenticated = true;
		} else for (const a of args.split(",")) req("policy", [a.trim().replace(/^"|"$/g, "")]);
	}
	if (/\.AllowAnonymous\(\)|\[AllowAnonymous\]/.test(text)) found.anonymous = true;
	for (const m of text.matchAll(/\[Authorize(?:\(([^\]]*)\))?\]/g)) {
		const args = m[1] ?? "";
		const rest = args.replace(/Roles\s*=\s*(?:"[^"]*"|[\w.]+)/, "").replace(/AuthenticationSchemes\s*=\s*(?:"[^"]*"|[\w.]+)/, "");
		const policy = /(?:Policy\s*=\s*)?(?:"([^"]+)"|\b((?:\w+\.)*\w+)\b)/.exec(rest.trim());
		const roles = /Roles\s*=\s*(?:"([^"]+)"|((?:\w+\.)*\w+))/.exec(args);
		if (roles) req("role", (roles[1] ?? roles[2].split(".").pop()).split(","));
		if (policy) req("policy", [policy[1] ?? policy[2]]);
		if (!roles && !policy) found.authenticated = true;
	}
	for (const m of text.matchAll(/@PreAuthorize\(\s*"([^"]+)"\s*\)/g)) {
		const expr = m[1];
		for (const r of expr.matchAll(/has(?:Any)?Role\(([^)]*)\)/g)) req("role", list(r[1], "'"));
		for (const r of expr.matchAll(/has(?:Any)?Authority\(([^)]*)\)/g)) req("permission", list(r[1], "'"));
		if (/isAuthenticated\(\)/.test(expr)) found.authenticated = true;
		if (/permitAll\(\)/.test(expr)) found.anonymous = true;
	}
	for (const m of text.matchAll(/@(?:Secured|RolesAllowed)\(\s*\{?\s*((?:"[^"]+"\s*,?\s*)+)\}?\s*\)/g)) req("role", list(m[1]).map((r) => r.replace(/^ROLE_/, "")));
	if (/@PermitAll\b/.test(text)) found.anonymous = true;
	for (const m of text.matchAll(/@Roles\(\s*((?:['"][^'"]+['"]\s*,?\s*)+)\)/g)) req("role", list(m[1].replace(/"/g, "'"), "'"));
	if (/@Public\(\)|@IsPublic\(\)|@SkipAuth\(\)/.test(text)) found.anonymous = true;
	if (/@UseGuards\(|@login_required\b|@jwt_required\b|IsAuthenticated\b/.test(text)) found.authenticated = true;
	for (const m of text.matchAll(/@(?:roles_required|roles_accepted|role_required)\(\s*((?:['"][^'"]+['"]\s*,?\s*)+)\)/g)) req("role", list(m[1].replace(/"/g, "'"), "'"));
	for (const m of text.matchAll(/@permission_required\(\s*['"]([^'"]+)['"]/g)) req("permission", [m[1]]);
	for (const m of text.matchAll(/\b(?:Depends|Security)\(\s*([\w.]+)(?:\(\s*([^)]*)\))?/g)) {
		const [fn, args] = [m[1], m[2] ?? ""];
		if (/role/i.test(fn) && args) req("role", list(args.replace(/"/g, "'"), "'"));
		else if (/perm|scope/i.test(fn) && args) req("permission", list(args.replace(/"/g, "'"), "'"));
		else if (/auth|user|token|login|current/i.test(fn)) found.authenticated = true;
	}
	for (const m of text.matchAll(/\b(\w*(?:[rR]ole|[pP]ermiss\w*|[pP]erm|[aA]uthorize|[cC]an))\(\s*((?:['"][^'"]+['"]\s*,?\s*)+)\)/g)) {
		if (/^(hasRole|hasAnyRole|RequireRole|IsInRole|has_role|require_role|roles_required|role_required)$/.test(m[1])) continue;
		req(/role/i.test(m[1]) ? "role" : "permission", list(m[2].replace(/"/g, "'"), "'"));
	}
	if (/\b(?:requireAuth|ensureAuth\w*|isAuthenticated|authenticate(?:d|Token|Jwt|User)?|verifyToken|verifyJwt|checkJwt|requireLogin|ensureLoggedIn|authMiddleware|jwtAuth|passport\.authenticate)\b/.test(text)) found.authenticated = true;
	for (const { re, marker } of markers) {
		re.lastIndex = 0;
		for (const m of text.matchAll(re)) {
			if (marker.anonymous) found.anonymous = true;
			if (marker.authenticated) found.authenticated = true;
			if (!marker.requires) continue;
			const value = marker.requires.replace(/\$(\d+)|\$<(\w+)>/g, (_, n, g) => n !== void 0 ? m[Number(n)] ?? "" : m.groups?.[g] ?? "").trim();
			const at = value.indexOf(":");
			if (at > 0 && value.slice(at + 1)) req(value.slice(0, at), [value.slice(at + 1)]);
			else if (value) req("custom", [value]);
		}
	}
	return found;
}
/** As linhas de anotações (`[...]` ou `@...`) coladas a uma linha, acima e abaixo. */
function annotationBlock(lines, index, below = true) {
	const isAnn = (l) => /^\s*(\[|@)/.test(l) || /^\s*$/.test(l);
	let a = index;
	while (a > 0 && isAnn(lines[a - 1]) && index - a < 15) a--;
	let b = index;
	while (below && b + 1 < lines.length && /^\s*(\[|@)/.test(lines[b + 1]) && b - index < 15) b++;
	return lines.slice(a, b + 1).join("\n");
}
const union = (a, b) => {
	const all = [.../* @__PURE__ */ new Set([...a ?? [], ...b ?? []])];
	return all.length ? all : void 0;
};
const merge = (a, b) => ({
	requires: [...a.requires, ...b.requires.filter((r) => !a.requires.some((x) => x.kind === r.kind && x.names.join() === r.names.join()))],
	...union(a.limits, b.limits) && { limits: union(a.limits, b.limits) },
	...union(a.caches, b.caches) && { caches: union(a.caches, b.caches) },
	...(a.anonymous || b.anonymous) && { anonymous: true },
	...(a.authenticated || b.authenticated) && { authenticated: true }
});
const joinPath = (a, b) => `/${[a, b].map((p) => p.replace(/^\/+|\/+$/g, "")).filter(Boolean).join("/")}`;
/** O que cada rota de um arquivo exige. As rotas são as mesmas da fonte de rotas (code-http). */
function routeAccessInText(file, raw, markers = []) {
	const text = C_LIKE.test(file) ? withoutComments(raw) : raw;
	const routes = httpInText(file, raw).routes;
	if (!routes.length) return [];
	const lines = text.split("\n");
	const out = [];
	const groups = /* @__PURE__ */ new Map();
	if (DOTNET.test(file)) {
		const params = new Set([...text.matchAll(/\(\s*this\s+(?:IEndpointRouteBuilder|RouteGroupBuilder|WebApplication|IApplicationBuilder)\s+(\w+)|\bRouteGroupBuilder\s+(\w+)\s*[,)]/g)].map((m) => m[1] ?? m[2]));
		for (const m of text.matchAll(/\b(?:var|RouteGroupBuilder)\s+(\w+)\s*=\s*(\w+)\s*\.\s*MapGroup\(\s*@?(?:"([^"]*)"|(\w+))\s*\)/g)) {
			const stmt = statementAt(text, m.index ?? 0);
			const parent = groups.get(m[2]);
			const own = requirementsIn(chainAfterCall(stmt, stmt.indexOf("MapGroup(") + 8), markers);
			const fromParam = !parent && params.has(m[2]) && !/^(app|builder|endpoints|routes)$/.test(m[2]);
			groups.set(m[1], {
				prefix: joinPath(parent?.prefix ?? "", (m[3] ?? (m[4] ? `{${m[4]}}` : "")).replace(/\{(\w+):[^}]*\}/g, "{$1}")),
				found: parent ? merge(parent.found, own) : own,
				...(parent?.inherited || fromParam) && { inherited: true }
			});
		}
		for (const p of params) if (!groups.has(p) && !/^(app|builder|endpoints|routes)$/.test(p)) groups.set(p, {
			prefix: "",
			found: { requires: [] },
			inherited: true
		});
	}
	const uses = [...text.matchAll(/\b(?:app|router|server|api|r)\.use\(([^)]*(?:\([^)]*\))?[^)]*)\)/g)].map((m) => ({
		at: m.index ?? 0,
		found: requirementsIn(m[1], markers)
	}));
	const classAt = (index) => {
		let last;
		for (const m of text.slice(0, index).matchAll(/^[^\n]*\bclass\s+\w+/gm)) last = m;
		if (!last) return "";
		return annotationBlock(lines, lineOf$1(text, last.index ?? 0) - 1, false);
	};
	for (const r of routes) {
		const lineText = lines[r.line - 1] ?? "";
		const offset = lines.slice(0, r.line - 1).reduce((n, l) => n + l.length + 1, 0);
		let found = { requires: [] };
		let full = defaultVersion(r.path);
		let inherited = false;
		const minimal = /\b(\w+)\s*\.\s*Map(?:Get|Post|Put|Patch|Delete|Methods)\s*\(/.exec(lineText);
		if (DOTNET.test(file) && minimal) {
			const at = offset + (minimal.index ?? 0);
			const stmt = statementAt(text, at);
			const group = groups.get(minimal[1]);
			found = requirementsIn(chainAfterCall(stmt, stmt.indexOf("(")), markers);
			if (group) {
				found = merge(group.found, found);
				if (!r.prefixed) full = joinPath(group.prefix, defaultVersion(r.path));
				inherited = !!group.inherited;
			}
		} else if (DOTNET.test(file) && /^\s*(?:public\b|(?:public\s+|internal\s+)?(?:(?:abstract|sealed|partial)\s+)*class\s)/.test(lineText)) {
			found = requirementsIn(annotationBlock(lines, r.line - 1, false), markers);
			if (!found.anonymous && !/\bclass\s/.test(lineText)) found = merge(requirementsIn(classAt(offset), markers), found);
		} else if (/^\s*(\[|@)/.test(lineText)) {
			const own = annotationBlock(lines, r.line - 1);
			const signature = lines.slice(r.line - 1, r.line + 6).join("\n");
			found = merge(requirementsIn(own, markers), requirementsIn(/\.py$/i.test(file) ? signature : "", markers));
			if (!found.anonymous) found = merge(requirementsIn(classAt(offset), markers), found);
		} else {
			const start = offset + Math.max(0, lineText.search(/\.\w+\(/));
			const stmt = text.slice(start, start + 6e3);
			found = requirementsIn(stmt.slice(0, stmt.length - chainAfterCall(stmt, stmt.indexOf("(")).length).replace(/(?:async\s*)?\([^()]*\)\s*=>[\s\S]*$|function\s*\([\s\S]*$/, ""), markers);
			for (const u of uses) if (u.at < offset) found = merge(u.found, found);
		}
		out.push({
			method: r.method,
			path: defaultVersion(r.path),
			full,
			file,
			line: r.line,
			requires: found.requires,
			...found.anonymous && { anonymous: true },
			...found.authenticated && { authenticated: true },
			...inherited && { inherited: true },
			...found.limits && { limits: found.limits },
			...found.caches && { caches: found.caches }
		});
	}
	return out;
}
const compiledCache = /* @__PURE__ */ new Map();
/**
* As rotas com o que exigem: um fato `route-access` por rota, com o JSON no detalhe. Sob demanda: só quando a leitura
* pede o tipo, com os marcadores do projeto (`facts.access`) em `config.access`.
*/
const routeAccessSource = {
	id: "route-access",
	kinds: ["route-access"],
	onDemand: true,
	matches: (file) => CODE$1.test(file),
	facts(file, text, config) {
		const markers = config?.access ?? [];
		const key = JSON.stringify(markers);
		let compiled = compiledCache.get(key);
		if (!compiled) compiledCache.set(key, compiled = compileMarkers(markers));
		return routeAccessInText(file, text, compiled).map((r) => ({
			kind: "route-access",
			name: `${r.method} ${r.full}`,
			file,
			line: r.line,
			detail: JSON.stringify(r)
		}));
	}
};

// packages/extractors/src/config.ts
const SETTINGS$1 = /(^|\/)(appsettings[^/]*\.json|application[^/]*\.(properties|ya?ml)|\.env\.example)$/i;
/**
* Chaves de configuração que o código lê: .NET (`cfg["Smtp:Host"]`, `GetValue<bool>("X:Y")`, `GetSection`,
* `GetConnectionString`), Node (`process.env.X`, `env.X`), Ruby (`ENV['X']`, `ENV.fetch`), Python (`os.environ`, `os.getenv`), Go (`os.Getenv`), Java
* (`@Value("${x}")`, `System.getenv`) e as chaves dos arquivos de configuração (appsettings.json, application.properties,
* .env.example). Só o nome: o valor nunca é lido para cá.
*/
const configSource = {
	id: "config",
	kinds: ["config"],
	matches: (file) => CODE$1.test(file) || SETTINGS$1.test(file),
	facts(file, text) {
		if (/appsettings[^/]*\.json$/i.test(file)) return jsonKeys(file, text);
		if (/\.properties$/i.test(file)) return scan(file, text, "config", [{
			re: /^\s*([A-Za-z][\w.-]*)\s*[=:]/gm,
			name: (m) => m[1]
		}]);
		if (/\.ya?ml$/i.test(file)) return [];
		if (/\.env\.example$/i.test(file)) return scan(file, text, "config", [{
			re: /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/gm,
			name: (m) => m[1]
		}]);
		const found = scan(file, C_LIKE.test(file) ? withoutComments(text) : text, "config", [
			{
				re: /\b(?:cfg|config|configuration|_config|_configuration|Configuration|builder\.Configuration|ctx\.Configuration)\s*\[\s*"([^"]+)"\s*\]/g,
				name: (m) => m[1]
			},
			{
				re: /\.GetValue(?:<([\w?.<>]+)>)?\(\s*"([^"]+)"/g,
				name: (m) => m[2],
				detail: (m) => m[1]
			},
			{
				re: /\.GetSection\(\s*"([^"]+)"\s*\)/g,
				name: (m) => m[1],
				detail: () => "seção"
			},
			{
				re: /\.GetConnectionString\(\s*"([^"]+)"/g,
				name: (m) => `ConnectionStrings:${m[1]}`
			},
			{
				re: /\bprocess\.env\.([A-Za-z_]\w*)/g,
				name: (m) => m[1]
			},
			{
				re: /\bprocess\.env\[\s*['"]([^'"]+)['"]\s*\]/g,
				name: (m) => m[1]
			},
			{
				re: /(?<![.\w])env\.([A-Z][A-Z0-9_]{2,})\b/g,
				name: (m) => m[1]
			},
			{
				re: /\bENV\[\s*['"]([A-Za-z_]\w*)['"]\s*\]/g,
				name: (m) => m[1]
			},
			{
				re: /\bENV\.fetch\(\s*['"]([A-Za-z_]\w*)['"]/g,
				name: (m) => m[1]
			},
			{
				re: /\bos\.environ(?:\.get)?[[(]\s*['"]([^'"]+)['"]/g,
				name: (m) => m[1]
			},
			{
				re: /\bos\.getenv\(\s*['"]([^'"]+)['"]/g,
				name: (m) => m[1]
			},
			{
				re: /\bos\.Getenv\(\s*"([^"]+)"/g,
				name: (m) => m[1]
			},
			{
				re: /\bSystem\.getenv\(\s*"([^"]+)"/g,
				name: (m) => m[1]
			},
			{
				re: /@Value\(\s*"\$\{([^}:]+)(?::[^}]*)?\}"/g,
				name: (m) => m[1]
			}
		]);
		const seen = /* @__PURE__ */ new Set();
		return found.filter((f) => !seen.has(f.name) && seen.add(f.name));
	},
	renameable: ["config"],
	citation: (f) => citeByName("config", f.name, f.name.includes(":") ? [f.name.replace(/:/g, "__")] : [])
};
/** As chaves-folha de um appsettings.json, como `Seção:Chave`, com a linha de cada uma. */
function jsonKeys(file, text) {
	let json;
	try {
		json = JSON.parse(text.replace(/^﻿/, "").replace(/^\s*\/\/.*$/gm, ""));
	} catch {
		return [];
	}
	const out = [];
	const walk = (node, path) => {
		if (node && typeof node === "object" && !Array.isArray(node)) {
			for (const [k, v] of Object.entries(node)) walk(v, [...path, k]);
			return;
		}
		if (!path.length) return;
		const key = path.at(-1);
		const at = text.indexOf(`"${key}"`);
		out.push({
			kind: "config",
			name: path.join(":"),
			file,
			line: at >= 0 ? lineOf$1(text, at) : 1
		});
	};
	walk(json, []);
	return out;
}

// packages/extractors/src/database.ts
const ENGINES = [
	[
		/\bUseNpgsql\b|\bnew\s+Pool\(|require\(['"]pg['"]\)|from\s+['"]pg['"]|postgres(?:ql)?:\/\/|jdbc:postgresql|psycopg|sql\.Open\(\s*"postgres"|provider\s*=\s*"postgresql"/,
		"postgres",
		"PostgreSQL"
	],
	[
		/\bUseSqlServer\b|jdbc:sqlserver|mssql\+|provider\s*=\s*"sqlserver"/,
		"sqlserver",
		"SQL Server"
	],
	[
		/\bUseMySql\b|\bUseMySQL\b|jdbc:mysql|mysql2?['"]|provider\s*=\s*"mysql"/,
		"mysql",
		"MySQL"
	],
	[
		/\bUseSqlite\b|sqlite3|provider\s*=\s*"sqlite"/,
		"sqlite",
		"SQLite"
	],
	[
		/\bUseOracle\b|jdbc:oracle/,
		"oracle",
		"Oracle"
	],
	[
		/\bmongoose\.connect\(|MongoClient|mongodb(?:\+srv)?:\/\/|provider\s*=\s*"mongodb"/,
		"mongodb",
		"MongoDB"
	],
	[
		/\bAddStackExchangeRedisCache\b|ConnectionMultiplexer\.Connect|\bnew\s+Redis\(|createClient\(\s*\{\s*url:\s*['"]redis|redis\.Redis\(/,
		"redis",
		"Redis"
	]
];
/** Os bancos que o código usa, pelo driver ou pelo provedor (`UseNpgsql`, `provider = "postgresql"`, `pg`, `psycopg`). */
const databaseSource = {
	id: "database",
	kinds: ["database"],
	matches: (file) => CODE$1.test(file) || /\.prisma$/i.test(file),
	facts(file, text) {
		return ENGINES.flatMap(([re, name, label]) => scan(file, text, "database", [{
			re: new RegExp(re.source, "g"),
			name: () => name,
			detail: () => label
		}]).slice(0, 1));
	},
	citation: (f) => citeByName("database", f.name)
};

// packages/extractors/src/errors.ts
/** Um código de erro próprio: maiúsculas com sublinhado (`HORARIO_OCUPADO`, `E_AUTH_01`). */
const CODE_NAME = `[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+`;
/**
* Códigos de erro que a API devolve: o código passado a uma classe de erro (`new ErroApi(409, 'HORARIO_OCUPADO', ...)`,
* `raise ApiError("PEDIDO_INVALIDO")`), o campo de código num objeto de erro (`{ codigo: 'ERRO_INTERNO' }`,
* `error_code = "X"`) e o `type` de um ProblemDetails do ASP.NET (`Results.Problem(type: "...")`,
* `new ProblemDetails { Type = "..." }`). O nome é o código, que a documentação e os exemplos do catálogo repetem.
*/
const errorsSource = {
	id: "errors",
	kinds: ["error"],
	matches: (file) => CODE$1.test(file),
	facts(file, text) {
		if (!/[A-Z]_[A-Z0-9]|Problem/.test(text)) return [];
		const body = C_LIKE.test(file) ? withoutComments(text) : text;
		const seen = /* @__PURE__ */ new Set();
		return scan(file, body, "error", [
			{
				re: new RegExp(`\\b(?:new|raise|throw)\\s+(?:[\\w.]+\\.)?(\\w*(?:Error|Erro|Exception|Excecao|Problem|Falha)\\w*)\\s*\\([^;\\n]{0,200}?['"](${CODE_NAME})['"]`, "g"),
				name: (m) => m[2],
				detail: (m) => m[1]
			},
			{
				re: new RegExp(`\\b(?:code|codigo|código|errorCode|error_code|codigoErro|codigo_erro)['"]?\\s*[:=]\\s*['"](${CODE_NAME})['"]`, "g"),
				name: (m) => m[1]
			},
			{
				re: /\bResults\.Problem\([^;]{0,400}?\btype:\s*"([^"]+)"/g,
				name: (m) => m[1],
				detail: () => "ProblemDetails",
				when: ["Results.Problem"]
			},
			{
				re: /\bnew\s+(?:Validation)?ProblemDetails\s*(?:\(\s*\))?\s*\{[^}]{0,400}?\bType\s*=\s*"([^"]+)"/g,
				name: (m) => m[1],
				detail: () => "ProblemDetails",
				when: ["ProblemDetails"]
			}
		]).filter((f) => !seen.has(f.name) && seen.add(f.name));
	},
	renameable: ["error"],
	citation: (f) => citeByName("error", f.name)
};

// packages/core/src/docs/facts/infra.ts
const ROLES = [
	[
		/^(AWS::Serverless::Function|AWS::Lambda::Function|aws_lambda_function)$/,
		"app",
		"AWS Lambda"
	],
	[
		/^(AWS::ECS::Service|aws_ecs_service)$/,
		"app",
		"Amazon ECS"
	],
	[
		/^(AWS::AppRunner::Service|aws_apprunner_service)$/,
		"app",
		"AWS App Runner"
	],
	[
		/^(AWS::ElasticBeanstalk::Environment|aws_elastic_beanstalk_environment)$/,
		"app",
		"Elastic Beanstalk"
	],
	[
		/^(AWS::EC2::Instance|aws_instance)$/,
		"app",
		"Amazon EC2"
	],
	[
		/^azurerm_(linux|windows)_web_app$|^azurerm_app_service$/,
		"app",
		"Azure App Service"
	],
	[
		/^azurerm_(linux_|windows_)?function_app$/,
		"app",
		"Azure Functions"
	],
	[
		/^azurerm_container_app$/,
		"app",
		"Azure Container Apps"
	],
	[
		/^google_cloud_run_(v2_)?service$/,
		"app",
		"Cloud Run"
	],
	[
		/^google_cloudfunctions2?_function$/,
		"app",
		"Cloud Functions"
	],
	[
		/^(AWS::Serverless::Api|AWS::Serverless::HttpApi|AWS::ApiGateway::RestApi|AWS::ApiGatewayV2::Api|aws_api_gateway_rest_api|aws_apigatewayv2_api)$/,
		"api",
		"API Gateway"
	],
	[
		/^azurerm_api_management$/,
		"api",
		"API Management"
	],
	[
		/^(AWS::DynamoDB::Table|AWS::Serverless::SimpleTable|aws_dynamodb_table)$/,
		"database",
		"DynamoDB"
	],
	[
		/^(AWS::RDS::DBInstance|AWS::RDS::DBCluster|aws_db_instance|aws_rds_cluster)$/,
		"database",
		"Amazon RDS"
	],
	[
		/^(AWS::ElastiCache::\w+|aws_elasticache_\w+)$/,
		"database",
		"ElastiCache"
	],
	[
		/^azurerm_postgresql(_flexible)?_server$/,
		"database",
		"Azure PostgreSQL"
	],
	[
		/^azurerm_mssql_server$|^azurerm_sql_server$/,
		"database",
		"Azure SQL"
	],
	[
		/^azurerm_mysql(_flexible)?_server$/,
		"database",
		"Azure MySQL"
	],
	[
		/^azurerm_cosmosdb_account$/,
		"database",
		"Cosmos DB"
	],
	[
		/^azurerm_redis_cache$/,
		"database",
		"Azure Cache for Redis"
	],
	[
		/^google_sql_database_instance$/,
		"database",
		"Cloud SQL"
	],
	[
		/^(AWS::S3::Bucket|aws_s3_bucket)$/,
		"storage",
		"Amazon S3"
	],
	[
		/^azurerm_storage_account$/,
		"storage",
		"Azure Storage"
	],
	[
		/^google_storage_bucket$/,
		"storage",
		"Cloud Storage"
	],
	[
		/^(AWS::SQS::Queue|aws_sqs_queue)$/,
		"queue",
		"Amazon SQS"
	],
	[
		/^(AWS::SNS::Topic|aws_sns_topic)$/,
		"queue",
		"Amazon SNS"
	],
	[
		/^(AWS::Kinesis::Stream|aws_kinesis_stream)$/,
		"queue",
		"Kinesis"
	],
	[
		/^(AWS::Events::EventBus|aws_cloudwatch_event_bus)$/,
		"queue",
		"EventBridge"
	],
	[
		/^azurerm_servicebus_(queue|topic|namespace)$/,
		"queue",
		"Azure Service Bus"
	],
	[
		/^azurerm_eventhub(_namespace)?$/,
		"queue",
		"Event Hubs"
	],
	[
		/^google_pubsub_topic$/,
		"queue",
		"Pub/Sub"
	],
	[
		/^k8s:(Deployment|StatefulSet|DaemonSet|Rollout|KnativeService)$/,
		"app",
		"Kubernetes"
	],
	[
		/^k8s:(CronJob|Job)$/,
		"app",
		"Kubernetes Job"
	],
	[
		/^k8s:(Ingress|IngressRoute|HTTPRoute|Gateway)$/,
		"api",
		"Ingress"
	]
];
/** O workload do Kubernetes que roda um banco ou uma fila, pela imagem (postgres:16, bitnami/redis). */
const IMAGES = [
	[
		/(^|\/)(postgres|postgis|timescaledb)[:@-]?/,
		"database",
		"PostgreSQL"
	],
	[
		/(^|\/)(mysql|mariadb)[:@-]?/,
		"database",
		"MySQL"
	],
	[
		/(^|\/)(mongo|mongodb)[:@-]?/,
		"database",
		"MongoDB"
	],
	[
		/(^|\/)(redis|valkey|keydb)[:@-]?/,
		"database",
		"Redis"
	],
	[
		/(^|\/)(elasticsearch|opensearch)[:@-]?/,
		"database",
		"Elasticsearch"
	],
	[
		/(^|\/)(cassandra|scylla)[:@-]?/,
		"database",
		"Cassandra"
	],
	[
		/(^|\/)(rabbitmq)[:@-]?/,
		"queue",
		"RabbitMQ"
	],
	[
		/(^|\/)(kafka|cp-kafka|redpanda)[:@-]?/,
		"queue",
		"Kafka"
	],
	[
		/(^|\/)(nats)[:@-]?/,
		"queue",
		"NATS"
	]
];
/** O papel do recurso no C4 (o que roda código, a porta da API, o banco, o armazenamento, a fila) e o rótulo do serviço. */
function infraRole(type, image) {
	if (image && type.startsWith("k8s:")) {
		const byImage = IMAGES.find(([re]) => re.test(image.toLowerCase()));
		if (byImage) return {
			role: byImage[1],
			tech: byImage[2]
		};
	}
	const hit = ROLES.find(([re]) => re.test(type));
	return hit ? {
		role: hit[1],
		tech: hit[2]
	} : null;
}

// packages/extractors/src/infra.ts
/**
* A infraestrutura como código: os recursos do Terraform (`resource "aws_sqs_queue" "pedidos"`, pelo endereço
* `aws_sqs_queue.pedidos`) e dos templates do CloudFormation, do SAM e do `serverless.template` (o id lógico,
* `StoriesTable`, com o tipo `AWS::DynamoDB::Table`). Cada recurso vira um fato `infra` citável
* (`infra:aws_sqs_queue.pedidos`), e o {{> c4 containers}} desenha os que rodam código, guardam dados ou enfileiram,
* com as referências entre eles (`!Ref`, `!GetAtt`, `aws_db_instance.banco.endpoint`).
*/
/** O nome na nuvem de uma fila ou tópico, do corpo do recurso: o código publica e consome por ele. */
function physicalName(body) {
	const m = /^[ \t]*(?:name|queue_name|topic_name)\s*=\s*"([^"$]+)"|^\s*(?:QueueName|TopicName|Name|EventBusName)\s*:\s*['"]?([\w.-]+)['"]?\s*$|"(?:QueueName|TopicName|EventBusName)"\s*:\s*"([\w.-]+)"/m.exec(body);
	return m?.[1] ?? m?.[2] ?? m?.[3];
}
const TF = /\.tf$/i;
const CFN_FILE = /(^|\/)(template|serverless|samtemplate|stack|infra)[\w.-]*\.(ya?ml|json|template)$|\.template$|(^|\/)(cloudformation|cfn|cdk\.out)\/[^/]+\.(ya?ml|json)$|\.cfn\.(ya?ml|json)$/i;
const CFN_MARK = /AWS::|AWSTemplateFormatVersion/;
/** Os blocos `resource "tipo" "nome" { ... }` de um arquivo do Terraform, com as referências a outros recursos. */
function terraform(text) {
	return terraformBlocks(text).map(({ body: _body, ...r }) => r);
}
/** Os blocos do Terraform com o corpo de cada um. */
function terraformBlocks(text) {
	const blocks = [];
	for (const m of text.matchAll(/^[ \t]*resource\s+"([\w-]+)"\s+"([\w-]+)"\s*\{/gm)) {
		const start = (m.index ?? 0) + m[0].length;
		let depth = 1;
		let i = start;
		for (; i < text.length && depth > 0; i++) {
			const ch = text[i];
			if (ch === "{") depth++;
			else if (ch === "}") depth--;
			else if (ch === "#" || ch === "/" && text[i + 1] === "/") i = text.indexOf("\n", i) < 0 ? text.length : text.indexOf("\n", i);
			else if (ch === "\"") {
				for (i++; i < text.length && text[i] !== "\""; i++) if (text[i] === "\\") i++;
			}
		}
		blocks.push({
			name: `${m[1]}.${m[2]}`,
			type: m[1],
			line: lineOf$1(text, m.index ?? 0),
			body: text.slice(start, i)
		});
	}
	const names = new Set(blocks.map((r) => r.name));
	return blocks.map(({ body, ...r }) => {
		const refs = /* @__PURE__ */ new Set();
		for (const m of body.matchAll(/\b([a-z][\w-]*\.[\w-]+)\b/g)) if (m[1] !== r.name && names.has(m[1])) refs.add(m[1]);
		const physical = infraRole(r.type)?.role === "queue" ? physicalName(body) : void 0;
		return {
			...r,
			body,
			refs: [...refs],
			...physical && { physical }
		};
	});
}
/** Os recursos de um template do CloudFormation, SAM ou serverless.template, em YAML ou JSON. */
function cloudformation(text) {
	return cloudformationBlocks(text).map(({ body: _body, ...r }) => r);
}
/** Os recursos do template com o corpo de cada um (o YAML de dentro, ou o JSON do recurso). */
function cloudformationBlocks(text) {
	const out = [];
	if (text.trimStart().startsWith("{")) {
		let json;
		try {
			json = JSON.parse(text);
		} catch {
			return [];
		}
		for (const [name, res] of Object.entries(json.Resources ?? {})) {
			if (typeof res?.Type !== "string") continue;
			const at = text.indexOf(`"${name}"`);
			const codeUri = typeof res.Properties?.CodeUri === "string" ? res.Properties.CodeUri : void 0;
			out.push({
				name,
				type: res.Type,
				line: lineOf$1(text, Math.max(0, at)),
				refs: [],
				body: JSON.stringify(res),
				...codeUri && { codeUri }
			});
		}
	} else {
		const lines = text.replace(/\r\n?/g, "\n").split("\n");
		const start = lines.findIndex((l) => /^\s*Resources\s*:\s*$/.test(l));
		if (start < 0) return [];
		const indent = (l) => l.length - l.trimStart().length;
		const base = indent(lines[start]);
		let key = -1;
		let child = -1;
		let current;
		let offset = lines.slice(0, start + 1).reduce((n, l) => n + l.length + 1, 0);
		for (let i = start + 1; i < lines.length; i++) {
			const l = lines[i];
			const at = offset;
			offset += l.length + 1;
			if (!l.trim() || l.trimStart().startsWith("#")) continue;
			const n = indent(l);
			if (n <= base) break;
			if (key < 0) key = n;
			if (n === key) {
				const m = /^\s*([\w-]+)\s*:\s*$/.exec(l);
				current = m ? {
					name: m[1],
					type: "",
					line: lineOf$1(text, at),
					refs: [],
					body: ""
				} : void 0;
				if (current) out.push(current);
				child = -1;
				continue;
			}
			if (!current) continue;
			current.body += `${l}\n`;
			if (child < 0) child = n;
			const type = /^\s*Type\s*:\s*['"]?([\w:.-]+)['"]?\s*$/.exec(l);
			if (type && !current.type && n === child) current.type = type[1];
			const code = /^\s*CodeUri\s*:\s*['"]?([^'"#\s]+)['"]?\s*$/.exec(l);
			if (code && !current.codeUri) current.codeUri = code[1];
		}
	}
	const names = new Set(out.map((r) => r.name));
	return out.filter((r) => r.type).map(({ body, ...r }) => {
		const refs = /* @__PURE__ */ new Set();
		for (const m of body.matchAll(/!Ref\s+([\w-]+)|!GetAtt\s+([\w-]+)\.|!Sub\s[^\n]*?\$\{([\w-]+)[}.]|"Ref"\s*:\s*"([\w-]+)"|"Fn::GetAtt"\s*:\s*\[\s*"([\w-]+)"|Fn::GetAtt\s*:\s*\[\s*([\w-]+)|\bRef\s*:\s*([\w-]+)/g)) {
			const ref = m.slice(1).find(Boolean);
			if (ref && ref !== r.name && names.has(ref)) refs.add(ref);
		}
		const physical = infraRole(r.type)?.role === "queue" ? physicalName(body) : void 0;
		return {
			...r,
			body,
			refs: [...refs],
			...physical && { physical }
		};
	});
}
/** Os arquivos de infraestrutura como código: Terraform e templates da AWS (o conteúdo confirma o template). */
const isTerraform = (file) => TF.test(file);
const isInfraFile = (file) => TF.test(file) || CFN_FILE.test(file);
const isCloudFormation = (file, text) => CFN_FILE.test(file) && CFN_MARK.test(text);
/** Os recursos de infraestrutura de um arquivo (Terraform ou template da AWS); [] para os outros. */
function infraResources(file, text) {
	if (TF.test(file)) return terraform(text);
	if (CFN_FILE.test(file) && CFN_MARK.test(text)) return cloudformation(text);
	return [];
}
const infraSource = {
	id: "infra",
	kinds: ["infra"],
	matches: (file) => TF.test(file) || CFN_FILE.test(file),
	facts: (file, text) => infraResources(file, text).map((r) => ({
		kind: "infra",
		name: r.name,
		file,
		line: r.line,
		detail: r.physical ? `${r.type} · ${r.physical}` : r.type,
		attributes: {
			type: r.type,
			refs: r.refs,
			...r.codeUri && { codeUri: r.codeUri },
			...r.physical && { physical: r.physical }
		}
	})),
	renameable: ["infra"],
	citation: (f) => citeByName("infra", f.name)
};

// packages/extractors/src/observability.ts
/**
* Observabilidade como fatos citáveis (a página `type: runbook` cita `metric:pedidos_criados_total`, `alert:FilaParada`):
*
* - do código: as métricas com nome (`Meter.CreateCounter`, `CreateHistogram`, prom-client, Micrometer,
*   prometheus_client, client_golang, o `meter.createCounter` do OpenTelemetry), os spans e as fontes de spans
*   (`ActivitySource`, `StartActivity("x")`, `tracer.startActiveSpan`, `@WithSpan`) e os eventos de log estruturado
*   (`[LoggerMessage(EventId = 3, ...)]`);
* - da configuração: as regras de alerta do Prometheus (`groups[].rules[].alert`, também no PrometheusRule do
*   Kubernetes), os dashboards do Grafana versionados em JSON (com as métricas que os painéis consultam) e os SLOs
*   (OpenSLO `kind: SLO`, Sloth);
* - os sinais do VVCloud (`alert:vvcloud.route_latency`...): o app que roda no VVCloud (o `vvcloud_app` do Terraform,
*   ou o código que lê a configuração do cofre dele, `AddVVCloud` e `VVCLOUD_CONFIG_FILE`) é vigiado pelas regras fixas
*   da plataforma (sonda, memória, CPU, rotas pelo OpenTelemetry, Postgres, incidentes, erros de log, guarda do deploy),
*   com o limite padrão ou o `VVCLOUD_TELEMETRY_*` escrito no mesmo arquivo e onde ver ao vivo (ferramenta do MCP do
*   VVCloud e evento do webhook).
*/
/** A métrica do OpenTelemetry que o VVCloud lê no VictoriaMetrics para o p95 e os 5xx de cada rota. */
const VVCLOUD_ROUTE_METRIC = "http_server_request_duration_seconds";
/** Os limites padrão do VVCloud (README do victorverdoodt/vvcloud, seção Incidentes e webhooks). */
const VVCLOUD_DEFAULTS = {
	SLOW_MS: "2000",
	MEMORY: "0.9",
	CPU: "0.9",
	CONNECTIONS: "0.8",
	LOCKS: "5",
	LONG_QUERY_S: "300",
	SLOW_QUERY_MS: "500",
	SLOW_QUERY_CALLS: "10",
	ROUTE_P95_MS: "1000",
	ROUTE_MIN_REQUESTS: "20",
	ROUTE_ERRORS: "0.05",
	DEPLOY_GUARD_MIN: "15"
};
const VVCLOUD_SIGNALS = [
	{
		id: "health",
		what: "sonda pública GET /health (ou /) com 5xx ou sem resposta em 10 s",
		opens: "3 leituras",
		mcp: "telemetry_alerts",
		webhook: "telemetry.alert",
		telemetry: true
	},
	{
		id: "latency",
		what: "mediana das últimas 5 respostas da sonda acima de {SLOW_MS} ms",
		opens: "2 leituras",
		mcp: "telemetry_alerts",
		webhook: "telemetry.alert",
		telemetry: true
	},
	{
		id: "memory",
		what: "contêiner com {MEMORY%} do limite de memória",
		opens: "10 min",
		mcp: "telemetry_alerts",
		webhook: "telemetry.alert",
		telemetry: true
	},
	{
		id: "cpu",
		what: "contêiner com {CPU%} do limite de CPU",
		opens: "10 min",
		mcp: "telemetry_alerts",
		webhook: "telemetry.alert",
		telemetry: true
	},
	{
		id: "route_latency",
		what: "p95 de uma rota acima de {ROUTE_P95_MS} ms em 15 min, com {ROUTE_MIN_REQUESTS} requisições ou mais (OpenTelemetry)",
		opens: "3 leituras",
		mcp: "telemetry_alerts",
		webhook: "telemetry.alert",
		telemetry: true,
		metric: true
	},
	{
		id: "route_errors",
		what: "rota com {ROUTE_ERRORS%} das respostas em 5xx (5 ou mais) em 15 min (OpenTelemetry)",
		opens: "3 leituras",
		mcp: "telemetry_alerts",
		webhook: "telemetry.alert",
		telemetry: true,
		metric: true
	},
	{
		id: "connections",
		what: "Postgres com {CONNECTIONS%} do max_connections",
		opens: "2 leituras",
		mcp: "telemetry_alerts",
		webhook: "telemetry.alert",
		telemetry: true,
		postgres: true
	},
	{
		id: "locks",
		what: "{LOCKS} sessões do Postgres esperando bloqueio",
		opens: "2 leituras",
		mcp: "telemetry_alerts",
		webhook: "telemetry.alert",
		telemetry: true,
		postgres: true
	},
	{
		id: "long_query",
		what: "consulta ativa há mais de {LONG_QUERY_S} s",
		opens: "1 leitura",
		mcp: "telemetry_alerts",
		webhook: "telemetry.alert",
		telemetry: true,
		postgres: true
	},
	{
		id: "slow_query",
		what: "consulta com média acima de {SLOW_QUERY_MS} ms em {SLOW_QUERY_CALLS} execuções ou mais nos últimos 15 min (pg_stat_statements)",
		opens: "2 leituras",
		mcp: "telemetry_alerts",
		webhook: "telemetry.alert",
		telemetry: true,
		postgres: true
	},
	{
		id: "incident",
		what: "tarefa que falhou com a imagem no ar, ou réplicas faltando",
		mcp: "incidents",
		webhook: "incident.opened"
	},
	{
		id: "log_error",
		what: "assinatura nova de erro no log do serviço (e os erros do front e do app que a API repassa)",
		mcp: "log_errors",
		webhook: "log.error"
	},
	{
		id: "deploy_guard",
		what: "deploy num ambiente protegido em observação por {DEPLOY_GUARD_MIN} min: volta sozinho se a telemetria piorar",
		mcp: "deploy",
		webhook: "deploy.rolled_back"
	}
];
/** Os limites escritos no arquivo (o `extra_env` do Terraform, o .env da pilha): `VVCLOUD_TELEMETRY_ROUTE_P95_MS = "800"`. */
function vvcloudLimits(text) {
	const out = { ...VVCLOUD_DEFAULTS };
	for (const m of text.matchAll(/\bVVCLOUD_(?:TELEMETRY_(\w+?)|(DEPLOY_GUARD_MIN))['"]?\s*[=:]\s*['"]?(\d+(?:\.\d+)?)\b/g)) out[m[1] ?? m[2]] = m[3];
	return out;
}
const fill = (what, limits) => what.replace(/\{(\w+?)(%?)\}/g, (_all, name, pct) => {
	const v = limits[name] ?? "?";
	return pct ? `${Math.round(Number(v) * 1e3) / 10}%` : v;
});
/**
* Os sinais do VVCloud para o app ligado a ele neste arquivo, na linha da ligação. Sem Postgres, ficam de fora os
* sinais do banco; com `VVCLOUD_TELEMETRY_INTERVAL_S = 0` escrito no arquivo, os da telemetria.
*/
function vvcloudSignals(file, text, index, postgres) {
	const limits = vvcloudLimits(text);
	const telemetry = limits["INTERVAL_S"] !== "0";
	const line = lineOf$1(text, index);
	return VVCLOUD_SIGNALS.filter((s) => (postgres || !s.postgres) && (telemetry || !s.telemetry)).map((s) => ({
		kind: "alert",
		name: `vvcloud.${s.id}`,
		file,
		line,
		detail: [
			"VVCloud",
			fill(s.what, limits),
			s.opens && `abre com ${s.opens}`,
			`MCP ${s.mcp}`,
			`webhook ${s.webhook}`
		].filter(Boolean).join(" · "),
		...s.metric && { links: [{
			rel: "metric",
			to: `metric:${"http_server_request_duration_seconds"}`
		}] }
	}));
}
/** O `resource "vvcloud_app"` do Terraform: o app com o banco quando o template ou o `database` diz Postgres. */
function vvcloudTerraform(file, text) {
	const m = /^[ \t]*resource\s+"vvcloud_app"\s+"[\w-]+"\s*\{/m.exec(text);
	if (!m) return [];
	const body = text.slice(m.index + m[0].length, m.index + m[0].length + 2e3).split(/^\}/m)[0];
	const template = /^[ \t]*template\s*=\s*"([^"]*)"/m.exec(body)?.[1];
	const database = /^[ \t]*database\s*=\s*("?)([^"\n]*)\1/m.exec(body)?.[2]?.trim();
	const postgres = /postgres/i.test(template ?? "") || !!database && !/^(none|false|null|"")$/i.test(database);
	return vvcloudSignals(file, text, m.index, postgres);
}
/** O código que lê a configuração do cofre do VVCloud: o app roda nele. */
const VVCLOUD_CODE = /\bAddVVCloud\s*\(|\bVVCLOUD_(?:CONFIG_FILE|VAULT_ADDR)\b/;
const METRIC_TYPES = "Counter|UpDownCounter|Histogram|Gauge|ObservableCounter|ObservableGauge|ObservableUpDownCounter";
function codeFacts(file, raw) {
	const text = C_LIKE.test(file) ? withoutComments(raw) : raw;
	const out = [];
	const add = (kind, name, index, detail) => {
		if (!name || out.some((f) => f.kind === kind && f.name === name)) return;
		out.push({
			kind,
			name,
			file,
			line: lineOf$1(text, index),
			...detail && { detail }
		});
	};
	for (const m of text.matchAll(new RegExp(`\\.(?:Create|create)(${METRIC_TYPES})(?:<[^>(]*>)?\\(\\s*(?:name\\s*:\\s*)?['"]([\\w.:/-]+)['"]`, "g"))) add("metric", m[2], m.index ?? 0, m[1]);
	for (const m of text.matchAll(/\.create_(counter|up_down_counter|histogram|gauge|observable_counter|observable_gauge)\(\s*(?:name\s*=\s*)?['"]([\w.:/-]+)['"]/g)) add("metric", m[2], m.index ?? 0, m[1]);
	for (const m of text.matchAll(/\.(?:Int64|Float64)(Counter|UpDownCounter|Histogram|Gauge|ObservableCounter|ObservableGauge)\(\s*"([\w.:/-]+)"/g)) add("metric", m[2], m.index ?? 0, m[1]);
	for (const m of text.matchAll(/\bnew\s+(?:\w+\.)?(Counter|Gauge|Histogram|Summary)\(\s*\{[^}]*?\bname\s*:\s*['"]([\w:]+)['"]/g)) add("metric", m[2], m.index ?? 0, m[1]);
	if (/prometheus_client/.test(text)) for (const m of text.matchAll(/\b(Counter|Gauge|Histogram|Summary|Info|Enum)\(\s*['"]([\w:]+)['"]/g)) add("metric", m[2], m.index ?? 0, m[1]);
	for (const m of text.matchAll(/\b(Counter|Gauge|Histogram|Summary)Opts\{[^}]*?\bName\s*:\s*"([\w:]+)"/g)) {
		const ns = /\bNamespace\s*:\s*"(\w+)"/.exec(m[0])?.[1];
		const sub = /\bSubsystem\s*:\s*"(\w+)"/.exec(m[0])?.[1];
		add("metric", [
			ns,
			sub,
			m[2]
		].filter(Boolean).join("_"), m.index ?? 0, m[1]);
	}
	for (const m of text.matchAll(/\b(Counter|Timer|Gauge|DistributionSummary|LongTaskTimer)\.builder\(\s*"([\w.-]+)"/g)) add("metric", m[2], m.index ?? 0, m[1]);
	for (const m of text.matchAll(/\b\w*[rR]egistry\.(counter|timer|gauge|summary)\(\s*"([\w.-]+)"/g)) add("metric", m[2], m.index ?? 0, m[1]);
	for (const m of text.matchAll(/@(Timed|Counted)\(\s*(?:value\s*=\s*)?"([\w.-]+)"/g)) add("metric", m[2], m.index ?? 0, m[1]);
	for (const m of text.matchAll(/\bnew\s+ActivitySource\(\s*"([\w.-]+)"/g)) add("span", m[1], m.index ?? 0, "ActivitySource");
	for (const m of text.matchAll(/\.StartActivity\(\s*(?:\$?"([^"{]+)"|nameof\(\s*(\w+)\s*\))/g)) add("span", m[1] ?? m[2], m.index ?? 0, "Activity");
	for (const m of text.matchAll(/\b\w*[tT]racer\w*\.(?:startActiveSpan|startSpan|start_as_current_span|start_span|spanBuilder)\(\s*['"]([^'"\n]+)['"]/g)) add("span", m[1], m.index ?? 0, "span");
	for (const m of text.matchAll(/\b\w*[tT]racer\w*\.Start\(\s*\w+\s*,\s*"([^"\n]+)"/g)) add("span", m[1], m.index ?? 0, "span");
	for (const m of text.matchAll(/@WithSpan\(\s*(?:value\s*=\s*)?"([^"]+)"/g)) add("span", m[1], m.index ?? 0, "@WithSpan");
	for (const m of text.matchAll(/\[LoggerMessage\(([^\]]*)\)\]\s*(?:(?:public|private|internal|static|partial)\s+)*void\s+(\w+)/g)) {
		const args = m[1];
		const id = /EventId\s*=\s*(\d+)|^\s*(\d+)\s*,/.exec(args);
		const level = /LogLevel\.(\w+)/.exec(args)?.[1];
		add("log-event", /EventName\s*=\s*"([^"]+)"/.exec(args)?.[1] ?? m[2], m.index ?? 0, [id && `EventId ${id[1] ?? id[2]}`, level].filter(Boolean).join(" · "));
	}
	for (const m of text.matchAll(/\bLoggerMessage\.Define(?:<[^>(]*>)?\(\s*LogLevel\.(\w+)\s*,\s*new\s+EventId\(\s*(\d+)\s*(?:,\s*"([^"]+)")?/g)) add("log-event", m[3] ?? `EventId ${m[2]}`, m.index ?? 0, `EventId ${m[2]} · ${m[1]}`);
	const vv = /\bAddVVCloud\s*\(\s*this\b/.test(text) ? null : VVCLOUD_CODE.exec(text);
	if (vv) out.push(...vvcloudSignals(file, text, vv.index, /\b(?:UseNpgsql|Npgsql|postgres(?:ql)?:\/\/|psycopg|asyncpg|pgx|node-postgres|from 'pg'|require\('pg'\)|org\.postgresql)/i.test(text)));
	return out;
}
/** As regras de alerta do Prometheus num YAML (o arquivo de regras ou o PrometheusRule). */
function alerts(file, text) {
	const out = [];
	for (const m of text.matchAll(/^(\s*)-?\s*alert\s*:\s*['"]?([\w.:-]+)['"]?\s*$/gm)) {
		const block = text.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 2e3).split(/^\s*-\s*(?:alert|record)\s*:/m)[0];
		const severity = /^\s+severity\s*:\s*['"]?(\w+)/m.exec(block)?.[1];
		const expr = /^\s+expr\s*:\s*[|>]?-?\s*([^\n]*)/m.exec(block)?.[1]?.trim();
		const metrics = expr ? [...new Set([...expr.matchAll(/\b([a-zA-Z_:][\w:]*)\s*(?:\{|\[|\))/g)].map((x) => x[1]).filter((x) => !/^(rate|irate|increase|sum|avg|max|min|count|by|without|histogram_quantile|absent|on|ignoring|delta|deriv|time|vector|label_replace|topk|bottomk|clamp_min|clamp_max)$/.test(x)))] : [];
		out.push({
			kind: "alert",
			name: m[2],
			file,
			line: lineOf$1(text, m.index ?? 0),
			detail: [severity, expr && expr.length > 80 ? `${expr.slice(0, 77)}...` : expr].filter(Boolean).join(" · "),
			...metrics.length && { links: metrics.map((x) => ({
				rel: "metric",
				to: `metric:${x}`
			})) }
		});
	}
	return out;
}
/** Os SLOs: OpenSLO (`kind: SLO`), Sloth (`slos: - name:`) e o PrometheusServiceLevel. */
function slos(file, text) {
	const out = [];
	let offset = 0;
	for (const doc of text.split(/^---[^\n]*$/m)) {
		const at = offset;
		offset += doc.length + 4;
		if (/^kind\s*:\s*SLO\s*$/m.test(doc)) {
			const name = /^metadata\s*:\s*\n(?:\s+.*\n)*?\s+name\s*:\s*['"]?([\w.-]+)/m.exec(doc)?.[1];
			const target = /^\s+-?\s*target(?:Percent)?\s*:\s*([\d.]+)/m.exec(doc)?.[1];
			const window = /^\s+-?\s*duration\s*:\s*['"]?(\w+)/m.exec(doc)?.[1];
			if (name) out.push({
				kind: "slo",
				name,
				file,
				line: lineOf$1(text, at + doc.search(/^kind\s*:/m)),
				detail: [
					"OpenSLO",
					target && `meta ${target}`,
					window && `janela ${window}`
				].filter(Boolean).join(" · ")
			});
		}
		if (/^\s*slos\s*:/m.test(doc) && /^(?:version\s*:\s*["']?prometheus\/v1|kind\s*:\s*PrometheusServiceLevel)/m.test(doc)) for (const m of doc.matchAll(/^\s*-\s*name\s*:\s*['"]?([\w.-]+)['"]?\s*\n((?:\s{2,}[^\n]*\n?)*)/gm)) {
			const objective = /^\s+objective\s*:\s*([\d.]+)/m.exec(m[2] ?? "")?.[1];
			if (objective) out.push({
				kind: "slo",
				name: m[1],
				file,
				line: lineOf$1(text, at + (m.index ?? 0)),
				detail: `Sloth · meta ${objective}`
			});
		}
	}
	return out;
}
/** O dashboard do Grafana em JSON: o título, os painéis e as métricas que eles consultam. */
function dashboard(file, text) {
	if (!/"panels"\s*:/.test(text) || !/"title"\s*:/.test(text)) return [];
	let json;
	try {
		json = JSON.parse(text);
	} catch {
		return [];
	}
	const d = json.dashboard && typeof json.dashboard === "object" ? json.dashboard : json;
	if (typeof d.title !== "string" || !Array.isArray(d.panels)) return [];
	const panels = [];
	const walk = (list) => {
		for (const p of list) {
			panels.push(p);
			if (p && typeof p === "object" && Array.isArray(p.panels)) walk(p.panels);
		}
	};
	walk(d.panels);
	const metrics = /* @__PURE__ */ new Set();
	for (const p of panels) for (const t of p?.targets ?? []) {
		if (typeof t?.expr !== "string") continue;
		for (const m of t.expr.matchAll(/\b([a-zA-Z_:][\w:]*)\s*\{/g)) metrics.add(m[1]);
	}
	const at = text.indexOf("\"title\"");
	return [{
		kind: "dashboard",
		name: typeof d.uid === "string" && /^[\w.-]+$/.test(d.uid) ? d.uid : file.slice(file.lastIndexOf("/") + 1).replace(/(\.dashboard)?\.json$/i, ""),
		file,
		line: lineOf$1(text, Math.max(0, at)),
		detail: `Grafana · ${d.title} · ${panels.length} painéis`,
		...metrics.size && { links: [...metrics].map((x) => ({
			rel: "metric",
			to: `metric:${x}`
		})) }
	}];
}
/** O dashboard versionado: um .json numa pasta de dashboards ou do Grafana. */
const DASHBOARD_FILE = /(^|\/)(dashboards?|grafana)\/(?:[^/]+\/)*[^/]+\.json$|\.dashboard\.json$/i;
const YAML$1 = /\.ya?ml$/i;
const TERRAFORM = /\.tf$/i;
const observabilitySource = {
	id: "observability",
	kinds: [
		"metric",
		"span",
		"log-event",
		"alert",
		"dashboard",
		"slo"
	],
	matches: (file) => CODE$1.test(file) || YAML$1.test(file) || TERRAFORM.test(file) || DASHBOARD_FILE.test(file),
	facts(file, text) {
		if (DASHBOARD_FILE.test(file)) return dashboard(file, text);
		if (TERRAFORM.test(file)) return /vvcloud_app/.test(text) ? vvcloudTerraform(file, text) : [];
		if (YAML$1.test(file)) return [.../\balert\s*:/.test(text) ? alerts(file, text) : [], .../\bslos?\b|kind\s*:\s*SLO/.test(text) ? slos(file, text) : []];
		if (!/Meter|meter|Counter|Histogram|Gauge|Activity|[tT]racer|Span|LoggerMessage|Timed|Counted|prometheus|VVCloud|VVCLOUD_/.test(text)) return [];
		return codeFacts(file, text);
	},
	renameable: [
		"metric",
		"span",
		"log-event",
		"alert",
		"dashboard",
		"slo"
	],
	citation: (f) => citeByName(f.kind, f.name)
};

// packages/extractors/src/ecosystems.ts
/**
* O extrator oficial que lê um arquivo: cada arquivo cai em um só, para que a união dos oficiais dê os mesmos fatos que
* todas as fontes juntas (test/official-extractors.test.ts). A configuração vai com a linguagem que a lê (appsettings
* com o .NET, application.yml com o Java); o que é de nenhuma linguagem (SQL, Prisma, .env.example) vai com os contratos.
*/
/** O .env de exemplo e o de cada ambiente (o valor das flags; o .env e o .env.local, que guardam segredos, não). */
const ENV_FILE = /(^|\/)\.env\.(example|sample|template|development|dev|production|prod|staging|homolog|hml|test|qa)$/;
function ecosystemOf(file) {
	const f = file.toLowerCase();
	if (/\.(cs|fs|vb)$/.test(f) || /(^|\/)appsettings[^/]*\.json$/.test(f)) return "dotnet";
	if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(f)) return "node";
	if (/\.py$/.test(f)) return "python";
	if (/\.(java|kt|kts|scala)$/.test(f) || /(^|\/)application[^/]*\.(properties|ya?ml)$/.test(f)) return "java";
	if (/\.go$/.test(f)) return "go";
	if (/\.rb$/.test(f)) return "ruby";
	if (/\.php$/.test(f)) return "php";
	if (/\.(tf|template|ya?ml)$/.test(f) || CFN_FILE.test(f) || DASHBOARD_FILE.test(f)) return "iac";
	if (/\.(sql|prisma|proto|graphqls?|gql)$/.test(f) || ENV_FILE.test(f)) return "contratos";
}

// packages/extractors/src/flags.ts
/**
* Feature flags. Dois fatos: a flag que o código lê (`flag`, citável: `flag:Atividade`) e o valor dela num ambiente
* (`flag-value`, `Atividade@Production`, interno: o {{> flags}} monta a coluna de cada ambiente e o lint
* `code-flag-unread` acusa a flag configurada que o código não lê mais).
*
* O código lê uma flag pela seção de configuração das flags (`cfg.GetValue<bool>("Funcionalidades:Marcadores")`,
* `FeatureManagement:X`, `features.x`), pelo `IFeatureManager`/`[FeatureGate]` do .NET, pelos SDKs (OpenFeature,
* LaunchDarkly, Unleash, GrowthBook, Flagsmith, Django Waffle, FF4j) e pelas variáveis `FEATURE_X`, `FF_X`, `ENABLE_X`.
* O valor vem do appsettings.<Ambiente>.json, do application-<perfil>.yml/properties, do .env.<ambiente> e do
* environment do compose e do Kubernetes. Só ligado, desligado, condicional ou um número: nenhum outro valor sai.
*/
/** A seção de configuração das flags. */
const SECTION = /^(?:feature[-_]?(?:s|flags?|toggles?|management)|funcionalidades|flags|toggles)$/i;
const SECTION_SRC = "(?:Feature(?:s|Flags?|Toggles?|Management)|feature[-_.]?(?:s|flags?|toggles?)|Funcionalidades|funcionalidades|Flags|flags|Toggles|toggles)";
/** A variável de ambiente de uma flag. */
const ENV_FLAG = /^(?:FEATURE|FEATURES|FF|FLAG|ENABLE|FEATURE_FLAG)_[A-Z0-9_]+$/;
const PROVIDERS = [
	[/IFeatureManager|IVariantFeatureManager|FeatureGate|Microsoft\.FeatureManagement/, "FeatureManagement"],
	[/OpenFeature|openfeature/, "OpenFeature"],
	[/LaunchDarkly|launchdarkly|ldclient|LDClient|ld-client/, "LaunchDarkly"],
	[/[uU]nleash/, "Unleash"],
	[/GrowthBook|growthbook/, "GrowthBook"],
	[/[fF]lagsmith/, "Flagsmith"],
	[/\bwaffle\b/, "Django Waffle"],
	[/\bff4j\b|FF4j/, "FF4j"]
];
/** As chamadas dos SDKs: `need` é o SDK que o arquivo tem de usar (o nome da chamada é comum demais sem ele). */
const SDK_CALLS = [
	{
		re: /\b[gG]et(?:Boolean|String|Number|Integer|Double|Float|Object)(?:Value|Details)(?:Async)?\(\s*['"]([^'"\n]+)['"]/g,
		need: "OpenFeature"
	},
	{
		re: /\.(?:Boolean|String|Int|Float|Object)Value(?:Details)?\(\s*\w+\s*,\s*"([^"\n]+)"/g,
		need: "OpenFeature"
	},
	{
		re: /\b(?:variation|variationDetail|boolVariation|stringVariation|numberVariation|intVariation|doubleVariation|jsonVariation|bool_variation|BoolVariation|StringVariation|IntVariation|Float64Variation|JSONVariation)\(\s*['"]([^'"\n]+)['"]/g,
		need: "LaunchDarkly"
	},
	{ re: /\b(?:isEnabled|is_enabled|IsEnabled|IsEnabledAsync|getVariant|get_variant|GetVariantAsync)\(\s*['"]([^'"\n]+)['"]/g },
	{
		re: /\bIsEnabledAsync\(\s*nameof\(\s*(?:[\w.]+\.)?(\w+)\s*\)/g,
		need: "FeatureManagement"
	},
	{
		re: /\b(?:isOn|isOff|is_on|is_off|IsOn|IsOff|getFeatureValue|evalFeature|eval_feature)\(\s*['"]([^'"\n]+)['"]/g,
		need: "GrowthBook"
	},
	{
		re: /\b(?:hasFeature|has_feature|isFeatureEnabled|is_feature_enabled)\(\s*['"]([^'"\n]+)['"]/g,
		need: "Flagsmith"
	},
	{
		re: /\b(?:flag_is_active|switch_is_active|sample_is_active)\(\s*(?:\w+\s*,\s*)?['"]([^'"\n]+)['"]/g,
		by: "Django Waffle"
	},
	{
		re: /@waffle_(?:flag|switch)\(\s*['"]([^'"\n]+)['"]/g,
		by: "Django Waffle"
	},
	{
		re: /\bff4j\.check\(\s*"([^"\n]+)"/g,
		by: "FF4j"
	}
];
/** As flags que o código lê. */
function codeFlags(file, raw) {
	const text = C_LIKE.test(file) ? withoutComments(raw) : raw;
	const provider = PROVIDERS.find(([re]) => re.test(text))?.[1];
	const out = [];
	const seen = /* @__PURE__ */ new Set();
	const add = (name, index, detail) => {
		if (!name || seen.has(name)) return;
		seen.add(name);
		out.push({
			kind: "flag",
			name,
			file,
			line: lineOf$1(text, index),
			detail
		});
	};
	const key = new RegExp(`["'](?:\\$\\{)?(${SECTION_SRC})(:|__|\\.)([A-Za-z][\\w-]*)(?:\\.enabled)?(?::[^}"']*)?\\}?["']`, "g");
	for (const m of text.matchAll(key)) add(m[3], m.index ?? 0, `configuração ${m[1]}${m[2]}${m[3]}`);
	if (/FeatureGate/.test(text)) {
		for (const m of text.matchAll(/\[FeatureGate\(\s*(?:"([^"]+)"|nameof\(\s*(?:[\w.]+\.)?(\w+)\s*\))/g)) add(m[1] ?? m[2], m.index ?? 0, "FeatureManagement · [FeatureGate]");
		for (const m of text.matchAll(/\.WithFeatureGate\(\s*"([^"]+)"/g)) add(m[1], m.index ?? 0, "FeatureManagement · FeatureGate");
	}
	for (const { re, need, by } of SDK_CALLS) {
		if (need && provider !== need) continue;
		const who = by ?? need ?? provider;
		if (!who) continue;
		for (const m of text.matchAll(re)) add(m[1], m.index ?? 0, who);
	}
	for (const m of text.matchAll(/\b(?:process\.env\.|process\.env\[\s*['"]|os\.environ(?:\.get)?[[(]\s*['"]|os\.getenv\(\s*['"]|os\.Getenv\(\s*"|System\.getenv\(\s*"|ENV\[\s*['"]|ENV\.fetch\(\s*['"]|getenv\(\s*['"]|GetEnvironmentVariable\(\s*")([A-Z][A-Z0-9_]+)/g)) if (ENV_FLAG.test(m[1])) add(m[1], m.index ?? 0, "variável de ambiente");
	return out;
}
/** ligado, desligado, condicional ou o número; undefined para o resto (que não é flag ou pode ser segredo). */
function flagValue(v) {
	if (typeof v === "boolean") return v ? "ligada" : "desligada";
	if (typeof v === "number") return String(v);
	if (typeof v === "string") {
		const s = v.trim().replace(/^['"]|['"]$/g, "").toLowerCase();
		if (/^(true|on|yes|enabled|1)$/.test(s)) return "ligada";
		if (/^(false|off|no|disabled|0)$/.test(s)) return "desligada";
		if (/^\d+(\.\d+)?%?$/.test(s)) return s;
		return;
	}
	if (v && typeof v === "object") {
		const o = v;
		if ("EnabledFor" in o || "enabled_for" in o || "Variants" in o) return "condicional";
		if ("Enabled" in o || "enabled" in o) return flagValue(o["Enabled"] ?? o["enabled"]);
	}
}
/** O ambiente pelo nome do arquivo: appsettings.Production.json, application-prod.yml, .env.staging, docker-compose.prod.yml. */
function envOf(file) {
	const base = file.slice(file.lastIndexOf("/") + 1);
	const m = /^appsettings\.([\w-]+)\.json$/i.exec(base) ?? /^application-([\w-]+)\.(?:ya?ml|properties)$/i.exec(base) ?? /^\.env\.([\w-]+)$/i.exec(base) ?? /^(?:docker-)?compose[.-]([\w-]+)\.ya?ml$/i.exec(base);
	if (m) return m[1];
	if (/^(?:docker-)?compose\.ya?ml$/i.test(base)) return "compose";
	return "padrão";
}
const valueFact = (flag, env, value, file, line) => ({
	kind: "flag-value",
	name: `${flag}@${env}`,
	file,
	line,
	detail: value,
	attributes: {
		flag,
		env,
		value
	}
});
/** Os valores das flags num appsettings*.json: as chaves das seções de flags. */
function jsonValues(file, text) {
	let json;
	try {
		json = JSON.parse(text.replace(/^﻿/, "").replace(/^\s*\/\/.*$/gm, ""));
	} catch {
		return [];
	}
	if (!json || typeof json !== "object") return [];
	const env = envOf(file);
	const out = [];
	for (const [section, body] of Object.entries(json)) {
		if (!SECTION.test(section) || !body || typeof body !== "object") continue;
		const from = text.indexOf(`"${section}"`);
		for (const [flag, v] of Object.entries(body)) {
			const value = flagValue(v);
			if (!value) continue;
			const at = text.indexOf(`"${flag}"`, Math.max(0, from));
			out.push(valueFact(flag, env, value, file, lineOf$1(text, Math.max(0, at))));
		}
	}
	return out;
}
/** Os valores das flags num .properties, YAML do Spring, .env, compose ou manifesto do Kubernetes. */
function textValues(file, text) {
	const env = envOf(file);
	const out = [];
	const push = (flag, raw, index) => {
		const value = flagValue(raw);
		if (value && !out.some((f) => f.name === `${flag}@${env}`)) out.push(valueFact(flag, env, value, file, lineOf$1(text, index)));
	};
	const pair = new RegExp(`^[\\t -]*(?:export\\s+)?["']?(?:${SECTION_SRC}(?:\\.|__|:)([A-Za-z][\\w-]*?)(?:\\.enabled)?|([A-Z][A-Z0-9_]+))["']?\\s*[=:]\\s*([^\\n#]+)$`, "gm");
	for (const m of text.matchAll(pair)) {
		if (m[2] && !ENV_FLAG.test(m[2])) continue;
		push(m[1] ?? m[2], m[3], m.index ?? 0);
	}
	for (const m of text.matchAll(/^\s*-\s*name\s*:\s*['"]?([\w.-]+)['"]?\s*\n\s*value\s*:\s*([^\n#]+)$/gm)) {
		const k = new RegExp(`^${SECTION_SRC}(?:__|\\.)([A-Za-z][\\w-]*)$`).exec(m[1]);
		if (k) push(k[1], m[2], m.index ?? 0);
		else if (ENV_FLAG.test(m[1])) push(m[1], m[2], m.index ?? 0);
	}
	if (/\.ya?ml$/i.test(file)) for (const s of text.matchAll(/^([\w-]+)\s*:\s*\n((?:[ \t]+[^\n]*\n?)+)/gm)) {
		if (!SECTION.test(s[1])) continue;
		const start = (s.index ?? 0) + s[0].indexOf("\n") + 1;
		const indent = /^[ \t]+/.exec(s[2])[0].length;
		for (const c of s[2].matchAll(/^([ \t]+)([A-Za-z][\w-]*)[ \t]*:[ \t]*([^\n#]*)$/gm)) {
			if (c[1].length !== indent) continue;
			const value = c[3].trim() ? c[3] : /^\s+enabled\s*:\s*(\S+)/m.exec(s[2].slice((c.index ?? 0) + c[0].length))?.[1];
			if (value) push(c[2], value, start + (c.index ?? 0));
		}
	}
	return out;
}
const SETTINGS = /(^|\/)appsettings[^/]*\.json$/i;
const TEXT_SETTINGS = /(^|\/)application[^/]*\.properties$|\.ya?ml$/i;
const flagsSource = {
	id: "flags",
	kinds: ["flag", "flag-value"],
	matches: (file) => CODE$1.test(file) || SETTINGS.test(file) || TEXT_SETTINGS.test(file) || ENV_FILE.test(file),
	facts(file, text) {
		if (SETTINGS.test(file)) return jsonValues(file, text);
		if (CODE$1.test(file)) return /[Ff]eature|[Ff]lag|[Ff]uncionalidades|[Tt]oggle|ariation|[Uu]nleash|ENABLE_|FF_|waffle|ff4j|isOn\(/.test(text) ? codeFlags(file, text) : [];
		if (!/[Ff]eature|[Ff]uncionalidades|[Ff]lags?\b|[Tt]oggles|FEATURE|FF_|ENABLE_|FLAG_/.test(text)) return [];
		return textValues(file, text);
	},
	renameable: ["flag"],
	citation: (f) => f.kind === "flag" ? citeByName("flag", f.name) : void 0
};

// packages/extractors/src/graphql.ts
/**
* Operações GraphQL do schema em SDL (`schema.graphql`, `*.graphqls`, `*.gql`): cada campo de `type Query`,
* `type Mutation` e `type Subscription` (e dos `extend type`) é uma operação `query produtos`, `mutation criarPedido`.
* O GraphQL fica numa rota só (`POST /graphql`), então as rotas HTTP não diziam o que a API faz. Achado na etapa 5 do
* Open Backend (Saleor: 0 de 416 operações). As raízes renomeadas no `schema { }` do mesmo arquivo valem (a operação
* leva o nome do campo, e o `detail` o do tipo).
*/
/**
* As raízes que o arquivo usa: o `schema { query: Consulta }` manda; sem ele, os nomes de sempre e os que os geradores
* usam (`QueryRoot`, `RootQueryType`, `query_root` do Hasura, `MutationType`).
*/
function rootsOf(clean) {
	const roots = /* @__PURE__ */ new Map();
	const block = /\b(?:extend\s+)?schema\b[^{]*\{([^}]*)\}/.exec(clean);
	if (block) {
		for (const m of block[1].matchAll(/\b(query|mutation|subscription)\s*:\s*([A-Za-z_]\w*)/g)) roots.set(m[2], m[1]);
		return roots;
	}
	for (const m of clean.matchAll(/\b(?:extend\s+)?type\s+([A-Za-z_]\w*)/g)) {
		const op = /^(?:Root)?(Query|Mutation|Subscription)(?:Root|Type|_root)?$/i.exec(m[1])?.[1];
		if (op) roots.set(m[1], op.toLowerCase());
	}
	return roots;
}
const graphqlSource = {
	id: "graphql",
	kinds: ["operation"],
	matches: (file) => /\.(graphqls?|gql)$/i.test(file),
	facts(file, text) {
		const out = [];
		const clean = text.replace(/"""[\s\S]*?"""|"(?:[^"\\\n]|\\.)*"|#[^\n]*/g, (s) => s.replace(/[^\n]/g, " "));
		const roots = rootsOf(clean);
		for (const t of clean.matchAll(/\b(?:extend\s+)?type\s+([A-Za-z_]\w*)\b[^{]*\{/g)) {
			const op = roots.get(t[1]);
			if (!op) continue;
			let i = (t.index ?? 0) + t[0].length;
			let paren = 0;
			let atField = true;
			for (; i < clean.length; i++) {
				const c = clean[i];
				if (c === "}" && paren === 0) break;
				if (c === "(") paren++;
				else if (c === ")") paren--;
				else if (paren === 0 && atField && /[A-Za-z_]/.test(c)) {
					const name = /^[A-Za-z_]\w*/.exec(clean.slice(i))[0];
					out.push({
						kind: "operation",
						name: `${op} ${name}`,
						file,
						line: clean.slice(0, i).split("\n").length,
						detail: t[1]
					});
					i += name.length - 1;
					atField = false;
					continue;
				}
				if (c === "\n" && paren === 0) atField = true;
			}
		}
		return out;
	},
	renameable: ["operation"],
	citation: (f) => citeByName("operation", f.name)
};

// packages/extractors/src/integrations.ts
const SDKS = [
	{
		name: "s3",
		tech: "AWS S3",
		re: /\bnew\s+AmazonS3Client\b|\bIAmazonS3\b|\bnew\s+S3Client\s*\(|\bboto3\.(?:client|resource)\(\s*['"]s3['"]|\bnew\s+MinioClient\b|\bMinio\(|\bservices\.s3\.S3Client\b/g,
		when: [
			"S3",
			"s3",
			"Minio"
		]
	},
	{
		name: "smtp",
		tech: "SMTP",
		re: /\bnew\s+(?:MailKit\.Net\.Smtp\.|System\.Net\.Mail\.)?SmtpClient\s*\(|\bnodemailer\.createTransport\(|\bsmtplib\.SMTP(?:_SSL)?\(|\bJavaMailSender\b/g,
		when: [
			"SmtpClient",
			"nodemailer",
			"smtplib",
			"JavaMailSender"
		]
	},
	{
		name: "ses",
		tech: "AWS SES",
		re: /\bAmazonSimpleEmailService(?:V2)?Client\b|\bnew\s+SES(?:v2)?Client\s*\(|\bboto3\.client\(\s*['"]ses(?:v2)?['"]/g,
		when: [
			"SimpleEmail",
			"SES",
			"ses"
		]
	},
	{
		name: "sendgrid",
		tech: "SendGrid",
		re: /\bnew\s+SendGridClient\s*\(|@sendgrid\/mail|\bSendGridAPIClient\(/g,
		when: ["SendGrid", "sendgrid"]
	},
	{
		name: "fcm",
		tech: "Firebase Cloud Messaging",
		re: /\bFirebaseMessaging\b|firebase-admin\/messaging|\bmessaging\(\)\.send/g,
		when: [
			"FirebaseMessaging",
			"firebase-admin",
			"messaging()"
		]
	},
	{
		name: "fcm",
		tech: "Firebase Cloud Messaging",
		re: /fcm\.googleapis\.com/g,
		when: ["fcm.googleapis.com"],
		host: true
	},
	{
		name: "expo-push",
		tech: "Expo Push",
		re: /\bnew\s+Expo\s*\(|expo-server-sdk/g,
		when: ["Expo(", "expo-server-sdk"]
	},
	{
		name: "expo-push",
		tech: "Expo Push",
		re: /exp\.host\/--\/api\/v2\/push/g,
		when: ["exp.host"],
		host: true
	},
	{
		name: "apns",
		tech: "Apple Push (APNs)",
		re: /\bApnsClient\b|\bnew\s+apn\.Provider\(/g,
		when: ["Apns", "apn.Provider"]
	},
	{
		name: "apns",
		tech: "Apple Push (APNs)",
		re: /api(?:\.sandbox)?\.push\.apple\.com/g,
		when: ["push.apple.com"],
		host: true
	},
	{
		name: "web-push",
		tech: "Web Push",
		re: /\bwebpush\.sendNotification\(|\bWebPushClient\b|\bpywebpush\b/g,
		when: ["webpush", "WebPush"]
	},
	{
		name: "twilio",
		tech: "Twilio",
		re: /\bTwilioClient\.Init\(|\bnew\s+Twilio\s*\(|\btwilio\.rest\b|require\(['"]twilio['"]\)/g,
		when: ["Twilio", "twilio"]
	},
	{
		name: "stripe",
		tech: "Stripe",
		re: /\bnew\s+StripeClient\s*\(|\bStripeConfiguration\.ApiKey\b|\bnew\s+Stripe\s*\(|\bstripe\.api_key\s*=/g,
		when: ["Stripe", "stripe"]
	},
	{
		name: "mercadopago",
		tech: "Mercado Pago",
		re: /\bMercadoPagoConfig\b|\bmercadopago\.SDK\(/g,
		when: ["MercadoPago", "mercadopago"]
	},
	{
		name: "anthropic",
		tech: "Anthropic (IA)",
		re: /\bnew\s+AnthropicClient\b|\bnew\s+Anthropic\s*\(|\banthropic\.(?:Async)?Anthropic\(/g,
		when: ["Anthropic"]
	},
	{
		name: "anthropic",
		tech: "Anthropic (IA)",
		re: /api\.anthropic\.com/g,
		when: ["api.anthropic.com"],
		host: true
	},
	{
		name: "openai",
		tech: "OpenAI (IA)",
		re: /\bnew\s+(?:OpenAIClient|AzureOpenAIClient)\s*\(|\bnew\s+OpenAI\s*\(|\bopenai\.(?:Async)?OpenAI\(/g,
		when: ["OpenAI"]
	},
	{
		name: "openai",
		tech: "OpenAI (IA)",
		re: /api\.openai\.com/g,
		when: ["api.openai.com"],
		host: true
	},
	{
		name: "gemini",
		tech: "Google Gemini (IA)",
		re: /\bnew\s+GoogleGenerativeAI\s*\(|\bgenai\.Client\(|generativelanguage\.googleapis\.com/g,
		when: [
			"GoogleGenerativeAI",
			"genai",
			"generativelanguage"
		]
	},
	{
		name: "bedrock",
		tech: "AWS Bedrock (IA)",
		re: /\bAmazonBedrockRuntimeClient\b|\bnew\s+BedrockRuntimeClient\s*\(|\bboto3\.client\(\s*['"]bedrock-runtime['"]/g,
		when: ["Bedrock", "bedrock"]
	}
];
/** O host que não é uma API chamada: o próprio, os de exemplo e de schema, o escopo do OAuth, as lojas de app. */
const NOT_API = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|example\.(com|org)|[\w.-]*\.example|www\.w3\.org|schemas\.[\w.-]+|json-schema\.org|play\.google\.com|apps\.apple\.com|github\.com|tools\.ietf\.org)$/i;
const URL_LITERAL = /["'`]\$?(https?):\/\/([A-Za-z0-9.-]+\.[A-Za-z]{2,}|localhost)(?::\d+)?(\/[^"'`\s]*)?/g;
/** O nome da chave (o último trecho) com cara de endereço. */
const ADDRESS_KEY = /(^|[:._-])(url|uri|endpoint|host|baseaddress|base_url|baseurl|address|server|servidor|endereco)$/i;
/** A chave lida de configuração, de variável de ambiente ou de placeholder do Spring. */
const CONFIG_READ = /\b(?:cfg|config|configuration|_config|_configuration|Configuration|settings)\s*\[\s*"([^"]+)"\s*\]|\bGetValue(?:<[^>]+>)?\(\s*"([^"]+)"|\bprocess\.env\.([A-Z][A-Z0-9_]*)|\bprocess\.env\[\s*['"]([^'"]+)['"]\s*\]|\bos\.(?:environ\.get|getenv)\(\s*['"]([^'"]+)['"]|\bos\.environ\[\s*['"]([^'"]+)['"]\s*\]|\$\{([\w.-]+)(?::[^}]*)?\}|\bEnvironment\.GetEnvironmentVariable\(\s*"([^"]+)"/g;
/** A chave lida direto para uma variável de endereço: `var url = cfg["Pdf:Gotenberg"]`. */
const ADDRESS_VAR = /\b(?:url|uri|endpoint|host|baseUrl|baseAddress|base_url|serviceUrl|server)\s*(?:=>|=)\s*(?:\(?\s*)?(?:cfg|config|configuration|_config|_configuration|Configuration|settings)\s*\[\s*"([^"]+)"/gi;
/** As bases de um trecho de código: as chaves com cara de endereço e os hosts escritos. */
function integrationBases(code) {
	const keys = [];
	for (const m of code.matchAll(CONFIG_READ)) {
		const key = m.slice(1).find(Boolean);
		if (ADDRESS_KEY.test(key) || /_(URL|URI|HOST|ENDPOINT)$/.test(key)) keys.push(key);
	}
	for (const m of code.matchAll(ADDRESS_VAR)) keys.push(m[1]);
	const hosts = [];
	for (const m of code.matchAll(URL_LITERAL)) {
		const host = m[2].toLowerCase();
		if (NOT_API.test(host) || host.endsWith("googleapis.com") && m[3]?.startsWith("/auth/")) continue;
		hosts.push(host);
	}
	return [.../* @__PURE__ */ new Set([...keys, ...hosts])];
}
const detailOf = (tech, bases) => bases.length ? `${tech} · ${bases.join(", ")}` : tech;
/** O trecho entre o parêntese aberto em `open` e o que fecha (ou até `max` caracteres). */
function balanced(text, open, max = 1500) {
	let depth = 0;
	for (let i = open; i < Math.min(text.length, open + max); i++) if (text[i] === "(") depth++;
	else if (text[i] === ")" && --depth === 0) return text.slice(open, i + 1);
	return text.slice(open, open + max);
}
const DOTNET_PRIMARY = /\b(?:class|record)\s+(\w+)\s*\(([^)]*)\)/g;
const DOTNET_CTOR = /\bpublic\s+(\w+)\s*\(([^)]*)\)/g;
const HTTP_PARAM = /(?:^|[,(\s])HttpClient\s+\w+/;
const integrationsSource = {
	id: "integrations",
	kinds: ["integration"],
	matches: (file) => CODE$1.test(file),
	facts(file, raw) {
		const text = C_LIKE.test(file) ? withoutComments(raw) : raw;
		const out = /* @__PURE__ */ new Map();
		const add = (name, tech, index, bases) => {
			const hit = out.get(name);
			if (hit) {
				for (const b of bases) if (!hit.bases.includes(b)) hit.bases.push(b);
				return;
			}
			out.set(name, {
				kind: "integration",
				name,
				file,
				line: lineOf$1(text, index),
				tech,
				bases: [...bases]
			});
		};
		const fileBases = () => integrationBases(text);
		if (DOTNET.test(file) && text.includes("HttpClient")) {
			for (const re of [DOTNET_PRIMARY, DOTNET_CTOR]) for (const m of text.matchAll(re)) {
				if (!HTTP_PARAM.test(m[2])) continue;
				if (re === DOTNET_CTOR && !new RegExp(`\\bclass\\s+${m[1]}\\b`).test(text)) continue;
				add(m[1], "HttpClient", m.index ?? 0, fileBases());
			}
			for (const m of text.matchAll(/\bAdd(HttpClient|RefitClient)(?:<\s*(?:\w+\s*,\s*)?(\w+)\s*>)?\s*\(/g)) {
				const args = balanced(text, (m.index ?? 0) + m[0].length - 1);
				const chain = text.slice((m.index ?? 0) + m[0].length - 1, (m.index ?? 0) + m[0].length - 1 + args.length + 600).split(";")[0];
				const named = /^\(\s*"([^"]+)"/.exec(args)?.[1];
				const name = named ?? m[2];
				if (!name || !named && !/BaseAddress/.test(chain)) continue;
				add(name, m[1] === "RefitClient" ? "Refit" : "HttpClient", m.index ?? 0, integrationBases(chain));
			}
		}
		for (const m of text.matchAll(/@FeignClient\s*\(([^)]*)\)[\s\S]{0,200}?\binterface\s+(\w+)/g)) add(/\b(?:name|value)\s*=\s*"([^"]+)"/.exec(m[1])?.[1] ?? m[2], "Feign", m.index ?? 0, integrationBases(m[1]));
		for (const m of text.matchAll(/\b(?:const|let|var|export\s+const)\s+(\w+)\s*=\s*axios\.create\(\s*\{([^}]*)\}/g)) if (/baseURL/.test(m[2])) add(m[1], "axios", m.index ?? 0, integrationBases(m[2]));
		for (const m of text.matchAll(/^\s*(?:self\.)?(\w+)\s*=\s*httpx\.(?:Async)?Client\(([^)]*base_url[^)]*)\)/gm)) add(m[1], "httpx", m.index ?? 0, integrationBases(m[2]));
		const typed = out.size > 0;
		for (const sdk of SDKS) {
			if (sdk.host && typed || !sdk.when.some((w) => text.includes(w))) continue;
			sdk.re.lastIndex = 0;
			const m = sdk.re.exec(text);
			if (m) add(sdk.name, sdk.tech, m.index, sdk.host ? [] : fileBases());
		}
		return [...out.values()].map(({ bases, tech, ...f }) => ({
			...f,
			detail: detailOf(tech, bases)
		}));
	},
	citation: (f) => citeByName("integration", f.name)
};

// packages/extractors/src/jobs.ts
/**
* Jobs em segundo plano e agendados: .NET (`BackgroundService`, `IHostedService`, Quartz `IJob`, Hangfire
* `RecurringJob.AddOrUpdate`), Spring (`@Scheduled`), Agenda (`agenda.define`), Bree (`{ name, cron }`), Sidekiq e ActiveJob, APScheduler (`add_job`,
* `@scheduled_job`) e Celery (`@shared_task`, `@app.task`). O nome é a classe ou a função, que é o id.
*/
const jobsSource = {
	id: "jobs",
	kinds: ["job"],
	matches: (file) => CODE$1.test(file),
	facts(file, text) {
		const seen = /* @__PURE__ */ new Set();
		return scan(file, text, "job", [
			{
				re: /\bclass\s+(\w+)[^{;]{0,300}?:\s*[^{;]{0,300}?\bBackgroundService\b/g,
				name: (m) => m[1],
				detail: () => "BackgroundService",
				files: DOTNET,
				when: ["BackgroundService"]
			},
			{
				re: /\bclass\s+(\w+)[^{;]{0,300}?:\s*[^{;]{0,300}?\bIHostedService\b/g,
				name: (m) => m[1],
				detail: () => "IHostedService",
				files: DOTNET,
				when: ["IHostedService"]
			},
			{
				re: /\bclass\s+(\w+)[^{;]{0,300}?:\s*[^{;]{0,300}?\bIJob\b/g,
				name: (m) => m[1],
				detail: () => "Quartz",
				files: DOTNET,
				when: ["IJobExecutionContext"]
			},
			{
				re: /\bRecurringJob\.AddOrUpdate(?:<(\w+)>)?\(\s*(?:"([^"]+)")?/g,
				name: (m) => m[2] ?? m[1],
				detail: () => "Hangfire"
			},
			{
				re: /@Scheduled\(([^)]*)\)\s*(?:public\s+|protected\s+|private\s+)?(?:\w+\s+)*?void\s+(\w+)/g,
				name: (m) => m[2],
				detail: (m) => /(?:cron|fixedRate|fixedDelay)\s*=\s*"?([^",)]+)/.exec(m[1])?.[1]
			},
			{
				re: /\{\s*(?:name|nome)\s*:\s*['"]([^'"]+)['"]\s*,\s*(?:cron|schedule)\s*:\s*['"]([^'"]+)['"]/g,
				name: (m) => m[1],
				detail: (m) => m[2]
			},
			{
				re: /\bclass\s+(\w+)[^\n]*\n(?:[^\n]*\n){0,20}?\s*include\s+(?:ApplicationWorker|Sidekiq::(?:Worker|Job))\b/g,
				name: (m) => m[1],
				detail: () => "Sidekiq",
				when: ["ApplicationWorker", "Sidekiq::"]
			},
			{
				re: /\bclass\s+(\w+)\s*<\s*(?:ApplicationJob|ActiveJob::Base)\b/g,
				name: (m) => m[1],
				detail: () => "ActiveJob",
				when: ["ApplicationJob", "ActiveJob::Base"]
			},
			{
				re: /\bagenda\.define\(\s*['"]([^'"]+)['"]/g,
				name: (m) => m[1]
			},
			{
				re: /\.add_job\(\s*(\w+)/g,
				name: (m) => m[1],
				detail: () => "APScheduler"
			},
			{
				re: /@\w+\.scheduled_job\([^)]*\)\s*(?:async\s+)?def\s+(\w+)/g,
				name: (m) => m[1],
				detail: () => "APScheduler"
			},
			{
				re: /@(?:shared_task|\w+\.task)\b[^\n]*\n\s*(?:async\s+)?def\s+(\w+)/g,
				name: (m) => m[1],
				detail: () => "Celery"
			}
		]).filter((f) => !seen.has(f.name) && seen.add(f.name));
	},
	citation: (f) => citeByName("job", f.name)
};

// packages/extractors/src/kubernetes.ts
/**
* Kubernetes e Helm como infraestrutura: cada objeto de um manifesto (Deployment, StatefulSet, DaemonSet, Service,
* Ingress, CronJob, Job, HorizontalPodAutoscaler, ConfigMap...) vira um fato `infra` pelo `Tipo/nome`
* (`infra:Deployment/api`), com a imagem e as referências a outros objetos: o Service aos workloads pelo seletor, o
* Ingress aos Services, o HPA ao alvo, o workload aos ConfigMaps e PVCs. O {{> c4 containers}} desenha os workloads e o
* Ingress como os recursos do Terraform. No chart do Helm, o nome que vem de um template (`{{ include "x.fullname" . }}`)
* vira o nome do chart (a pasta do Chart.yaml), e o próprio Chart.yaml é o fato `Chart/<nome>` com a versão.
*/
const YAML = /\.ya?ml$/i;
/** Os tipos que o fato leva; o resto (Role, ServiceAccount, NetworkPolicy, CRDs) fica de fora. */
const KINDS = /* @__PURE__ */ new Set([
	"Deployment",
	"StatefulSet",
	"DaemonSet",
	"ReplicaSet",
	"Pod",
	"Job",
	"CronJob",
	"Service",
	"Ingress",
	"IngressRoute",
	"HTTPRoute",
	"Gateway",
	"HorizontalPodAutoscaler",
	"ConfigMap",
	"PersistentVolumeClaim",
	"Rollout",
	"KnativeService"
]);
const WORKLOADS = [
	"Deployment",
	"StatefulSet",
	"DaemonSet",
	"Rollout"
];
/** O nome do chart pela pasta: charts/api/templates/x.yaml → api. */
function chartOf(file) {
	return /(?:^|\/)([^/]+)\/templates\//.exec(file)?.[1];
}
/** O nome com os trechos do Helm trocados pelo nome do chart (`{{ .Release.Name }}-worker` → `api-worker`). */
function resolveName(raw, chart) {
	let name = raw.trim().replace(/^['"]|['"]$/g, "");
	if (name.includes("{{")) {
		if (!chart) return void 0;
		name = name.replace(/\{\{-?\s*\.Values\.(\w+)\.(?:name|fullname|nameOverride)\s*-?\}\}/g, (_, v) => v.toLowerCase());
		if (/\.Values\./.test(name)) return void 0;
		name = name.replace(/\{\{-?[^}]*\}\}/g, chart).replace(new RegExp(`(?:${chart}-)+${chart}`, "g"), chart);
	}
	return /^[\w.-]+$/.test(name) ? name : void 0;
}
/** O valor de uma chave de primeiro nível dentro de um bloco recuado (metadata.name, spec.scaleTargetRef.name). */
const field = (doc, key) => new RegExp(`^\\s+${key}\\s*:\\s*([^\\n#]+?)\\s*$`, "m").exec(doc)?.[1];
/** Os objetos de um manifesto (um ou mais documentos separados por `---`). */
function kubernetesObjects(file, text) {
	const out = [];
	const chart = chartOf(file);
	let offset = 0;
	for (const doc of text.split(/^---[^\n]*$/m)) {
		const at = offset;
		offset += doc.length + 4;
		const kind = /^kind\s*:\s*['"]?(\w+)['"]?\s*$/m.exec(doc)?.[1];
		if (!kind || !KINDS.has(kind) || !/^apiVersion\s*:/m.test(doc)) continue;
		const meta = /^metadata\s*:\s*\n((?:[ \t]+[^\n]*\n?)+)/m.exec(doc)?.[1] ?? "";
		const rawName = /^[ \t]{1,4}name\s*:\s*([^\n#]+?)\s*$/m.exec(meta)?.[1];
		const name = rawName && resolveName(rawName, chart);
		if (!name) continue;
		const refs = /* @__PURE__ */ new Set();
		const resolved = (raw) => raw ? resolveName(raw, chart) : void 0;
		if (kind === "Service") {
			const selector = /^spec\s*:[\s\S]*?^\s+selector\s*:\s*\n\s+(?:app|app\.kubernetes\.io\/name|name|component)\s*:\s*([^\n#]+)/m.exec(doc)?.[1];
			const target = resolved(selector) ?? name;
			for (const w of WORKLOADS) refs.add(`${w}/${target}`);
		}
		if (kind === "Ingress" || kind === "HTTPRoute" || kind === "IngressRoute") for (const m of doc.matchAll(/^\s+(?:service\s*:\s*\n\s+name|serviceName|-\s*name)\s*:\s*([^\n#]+)/gm)) {
			const s = resolved(m[1]);
			if (s) refs.add(`Service/${s}`);
		}
		if (kind === "HorizontalPodAutoscaler") {
			const ref = /scaleTargetRef\s*:\s*\n((?:\s+[^\n]*\n?){1,4})/.exec(doc)?.[1] ?? "";
			const k = /kind\s*:\s*(\w+)/.exec(ref)?.[1];
			const n = resolved(/name\s*:\s*([^\n#]+)/.exec(ref)?.[1]);
			if (k && n) refs.add(`${k}/${n}`);
		}
		for (const m of doc.matchAll(/^\s+-?\s*(configMapRef|configMapKeyRef|configMap|persistentVolumeClaim)\s*:\s*\n\s+(?:name|claimName)\s*:\s*([^\n#]+)/gm)) {
			const n = resolved(m[2]);
			if (n) refs.add(`${m[1].startsWith("config") ? "ConfigMap" : "PersistentVolumeClaim"}/${n}`);
		}
		for (const m of doc.matchAll(/^\s+value\s*:\s*['"]?(?:[a-z]+:\/\/)?(\{\{[^}]*\}\}|[a-z][a-z0-9-]*)(?:\.[\w.-]+)?:\d{2,5}\b/gm)) {
			const s = resolved(m[1]);
			if (s) refs.add(`Service/${s}`);
		}
		refs.delete(`${kind}/${name}`);
		const image = field(doc, "-?\\s*image")?.replace(/^['"]|['"]$/g, "");
		const cleanImage = image && !image.includes("{{") ? image : void 0;
		const line = lineOf$1(text, at + Math.max(0, doc.search(/^kind\s*:/m)));
		out.push({
			kind: "infra",
			name: `${kind}/${name}`,
			file,
			line,
			detail: cleanImage ? `k8s:${kind} · ${cleanImage}` : `k8s:${kind}`,
			attributes: {
				type: `k8s:${kind}`,
				refs: [...refs],
				...cleanImage && { image: cleanImage }
			}
		});
	}
	return out;
}
/** O Chart.yaml do Helm: o chart com a versão e as dependências. */
function helmChart(file, text) {
	const name = /^name\s*:\s*['"]?([\w.-]+)['"]?\s*$/m.exec(text)?.[1];
	if (!name || !/^apiVersion\s*:/m.test(text)) return [];
	const version = /^version\s*:\s*['"]?([\w.+-]+)['"]?\s*$/m.exec(text)?.[1];
	const deps = [...(/^dependencies\s*:\s*\n((?:[ \t-]+[^\n]*\n?)+)/m.exec(text)?.[1] ?? "").matchAll(/^\s*-?\s*name\s*:\s*['"]?([\w.-]+)/gm)].map((m) => `Chart/${m[1]}`);
	return [{
		kind: "infra",
		name: `Chart/${name}`,
		file,
		line: lineOf$1(text, text.search(/^name\s*:/m)),
		detail: version ? `helm:Chart · ${version}` : "helm:Chart",
		attributes: {
			type: "helm:Chart",
			refs: deps
		}
	}];
}
const kubernetesSource = {
	id: "kubernetes",
	kinds: ["infra"],
	matches: (file) => YAML.test(file),
	facts(file, text) {
		if (/(^|\/)Chart\.ya?ml$/.test(file)) return helmChart(file, text);
		if (!/^kind\s*:/m.test(text) || !/^apiVersion\s*:/m.test(text)) return [];
		return kubernetesObjects(file, text);
	},
	renameable: ["infra"],
	citation: (f) => citeByName("infra", f.name)
};

// packages/extractors/src/message-schemas.ts
/**
* A declaração dos tipos de mensagem que passam pelos canais (a classe, o record, a interface, o dataclass), lida do
* código para o `{{> events}}` e o AsyncAPI. Os nomes pedidos chegam pela config do extrator (`config.messages`).
*/
const CS_PROP = /\bpublic\s+(?:required\s+)?([\w<>?,[\]. ]+?)\s+(\w+)\s*\{\s*(?:get|init)/g;
const TS_PROP = /^\s*(?:readonly\s+|public\s+)?(\w+)(\?)?\s*:\s*([^;,\n]+?)\s*[;,]?\s*$/gm;
const PY_PROP = /^\s+(\w+)\s*:\s*([^=\n]+?)\s*(?:=.*)?$/gm;
/** O corpo entre chaves (ou parênteses) a partir da posição do abre, com o aninhamento. */
function block(text, open) {
	const [o, c] = text[open] === "(" ? ["(", ")"] : ["{", "}"];
	let depth = 0;
	for (let i = open; i < text.length && i < open + 2e4; i++) if (text[i] === o) depth++;
	else if (text[i] === c && --depth === 0) return text.slice(open + 1, i);
	return "";
}
/** Os parâmetros de um record posicional (`record X(Guid Id, string? Nome)`, `record X(String id, int n)`). */
function positional(params) {
	const out = [];
	let depth = 0;
	let cur = "";
	for (const ch of `${params},`) {
		if (ch === "<" || ch === "(" || ch === "[") depth++;
		if (ch === ">" || ch === ")" || ch === "]") depth--;
		if (ch === "," && depth === 0) {
			const m = /(?:\[[^\]]*\]\s*)*([\w<>?,[\]. ]+?)\s+(\w+)\s*(?:=.*)?$/.exec(cur.trim());
			if (m) out.push({
				name: m[2],
				type: m[1].replace(/\?$/, ""),
				...m[1].endsWith("?") && { optional: true }
			});
			cur = "";
		} else cur += ch;
	}
	return out;
}
/** A declaração de um tipo de mensagem num arquivo: record, classe, interface ou tipo com os campos. */
function messageSchemaInText(file, raw, name) {
	if (!raw.includes(name)) return void 0;
	const text = C_LIKE.test(file) ? withoutComments(raw) : raw;
	const re = new RegExp(String.raw`\b(?:record(?:\s+class|\s+struct)?|class|struct|interface|type)\s+${name}\b(?:\s*<[^>]*>)?`, "g");
	for (const m of text.matchAll(re)) {
		const after = (m.index ?? 0) + m[0].length;
		const rest = text.slice(after, after + 2e3);
		const line = lineOf$1(text, m.index ?? 0);
		if (/^\s*\(/.test(rest) && !/\.py$/i.test(file)) return {
			name,
			file,
			line,
			fields: positional(block(text, after + rest.indexOf("(")))
		};
		if (/\.py$/i.test(file)) return {
			name,
			file,
			line,
			fields: [...(/^[^\n]*:\s*\n((?:[ \t]+[^\n]*\n?)*)/.exec(rest)?.[1] ?? "").matchAll(PY_PROP)].filter((p) => !/^(def|class|return)$/.test(p[1])).map((p) => ({
				name: p[1],
				type: p[2].trim()
			}))
		};
		const open = rest.search(/[{=]/);
		if (open < 0) continue;
		const brace = rest.indexOf("{", open);
		if (brace < 0) continue;
		const body = block(text, after + brace);
		if (/\.(cs|vb|fs)$/i.test(file)) return {
			name,
			file,
			line,
			fields: [...body.matchAll(CS_PROP)].map((p) => ({
				name: p[2],
				type: p[1].trim().replace(/\?$/, ""),
				...p[1].trim().endsWith("?") && { optional: true }
			}))
		};
		if (/\.(java|kt)$/i.test(file)) return {
			name,
			file,
			line,
			fields: [...body.matchAll(/\b(?:private|protected|public)\s+(?:final\s+)?([\w<>?,[\]. ]+?)\s+(\w+)\s*[;=]/g)].map((p) => ({
				name: p[2],
				type: p[1].trim()
			}))
		};
		return {
			name,
			file,
			line,
			fields: [...body.replace(/\{[^{}]*\}/g, "{}").matchAll(TS_PROP)].filter((p) => !p[3].includes("=>")).map((p) => ({
				name: p[1],
				type: p[3].trim(),
				...p[2] && { optional: true }
			}))
		};
	}
}
/** A declaração dos tipos de mensagem pedidos em `config.messages` (sob demanda: só quando a leitura pede o tipo). */
const messageSchemaSource = {
	id: "message-schemas",
	kinds: ["message-schema"],
	onDemand: true,
	matches: (file) => CODE$1.test(file),
	facts(file, text, config) {
		const out = [];
		for (const name of [...new Set(config?.messages ?? [])].sort()) {
			const s = messageSchemaInText(file, text, name);
			if (s) out.push({
				kind: "message-schema",
				name,
				file,
				line: s.line,
				detail: JSON.stringify(s.fields)
			});
		}
		return out;
	}
};

// packages/extractors/src/outbox.ts
/**
* O outbox em tabela (transactional outbox): o código grava o evento numa tabela na mesma transação do dado, e um
* worker lê a tabela e despacha para o barramento. Nenhuma das duas pontas aparece como publicação ou fila: a gravação
* é um `Add`/`save`/`INSERT` e o worker é um `Where`/`find`/`SELECT`. Aqui as duas viram o canal do outbox:
*
* - quem grava publica no outbox (`publish` com o nome da tabela, do DbSet ou do repositório, e a tecnologia `outbox`),
*   com o tipo do evento gravado (`nameof(X)`, `typeof(X).Name`, `Type = "pedido.criado"`, `new X(...)` no argumento,
*   a coluna `type` do `INSERT`) como mensagem publicada nele;
* - o worker que lê a tabela e publica alguma coisa consome o outbox (`queue` com o nome da tabela, consumida pela
*   classe dele).
*
* Os nomes das duas pontas nem sempre são iguais (`OutboxMessages` no `Add` e `Set<OutboxMessage>()` no worker,
* `outboxRepository`): o modelo dos canais (core/docs/facts/channels.ts) junta os nomes com `outbox` que um contém o outro.
*/
const NOT_EVENT = /^(Outbox\w*|\w*Outbox|Uri|Url|Guid|DateTime|DateTimeOffset|Date|Dictionary|List|Object|String|JsonSerializerOptions|Timestamp|Instant|UUID|Map|HashMap|Array|Buffer|Error|Exception)$/;
/** O texto do argumento da chamada que abre em `open` (o índice do `(`), com os parênteses equilibrados; até 1.500 caracteres. */
function argsAt(text, open) {
	let depth = 0;
	const end = Math.min(text.length, open + 1500);
	for (let i = open; i < end; i++) {
		const c = text[i];
		if (c === "(") depth++;
		else if (c === ")" && --depth === 0) return text.slice(open + 1, i);
	}
	return text.slice(open + 1, end);
}
/** O tipo do evento gravado no outbox, pelo que o argumento diz. */
function outboxEventType(args) {
	const nameOf = /\bnameof\(\s*(?:[\w.]+\.)?([A-Z]\w*)\s*\)/.exec(args) ?? /\btypeof\(\s*(?:[\w.]+\.)?([A-Z]\w*)\s*\)\s*\.\s*(?:Name|FullName|AssemblyQualifiedName)\b/.exec(args);
	if (nameOf) return nameOf[1];
	const field = /\b(?:[eE]vent_?[tT]ype|[tT]ipo_?[eE]vento|[tT]ipo[A-Z]?\w*|[tT]ype|[mM]essage_?[tT]ype|[eE]vento|[eE]vent_?[nN]ame|[tT]opic|[tT]opico)\s*[:=]\s*(?:"|'|`)([\w.:/-]+)(?:"|'|`)/.exec(args);
	if (field) return field[1];
	for (const m of args.matchAll(/\bnew\s+([A-Z]\w*)\s*(?:<[^>()]*>)?\s*[({]/g)) if (!NOT_EVENT.test(m[1])) return m[1];
	for (const m of args.matchAll(/(?:^|[\s,(])([A-Z][a-z]\w*)\s*\(/g)) if (!NOT_EVENT.test(m[1]) && /[a-z][A-Z]/.test(m[1])) return m[1];
	for (const m of args.matchAll(/(?:"|')([A-Z][a-z]+(?:[A-Z][a-z0-9]*)+|[a-z][a-z0-9]*(?:[._:][a-z0-9]+)+)(?:"|')/g)) return m[1];
}
/**
* O argumento é só a variável (`_outbox.Add(evento)`, `outbox.save(msg)`): o tipo vem da declaração dela antes, no
* mesmo trecho (`var evento = new PedidoCriado(...)`; `var msg = new OutboxMessage(nameof(PedidoPago), ...)`).
*/
function declaredType(text, index, args) {
	const name = /^\s*(?:@|\$)?([A-Za-z_]\w*)\s*(?:,|$)/.exec(args)?.[1];
	if (!name) return void 0;
	const decl = [...text.slice(Math.max(0, index - 2e3), index).matchAll(new RegExp(String.raw`\b${name}\s*(?::\s*[\w<>.]+\s*)?=\s*(?:new\s+|await\s+)?([A-Z]\w*)\s*(?:<[^>()]*>)?\s*([({])`, "g"))].at(-1);
	if (!decl) return void 0;
	if (!NOT_EVENT.test(decl[1])) return decl[1];
	const open = Math.max(0, index - 2e3) + (decl.index ?? 0) + decl[0].length - 1;
	return decl[2] === "(" ? outboxEventType(argsAt(text, open)) : outboxEventType(text.slice(open, open + 800).split(/}\s*;|\n\s*\n/)[0]);
}
const WRITES = [
	{
		re: /\.\s*(\w*Outbox\w*)\s*\.\s*(?:Add|AddAsync|AddRange|AddRangeAsync|Attach)\s*\(/g,
		name: (m) => m[1]
	},
	{
		re: /\bSet\s*<\s*(\w*Outbox\w*)\s*>\s*\(\s*\)\s*\.\s*(?:Add|AddAsync|AddRange|AddRangeAsync)\s*\(/g,
		name: (m) => m[1]
	},
	{
		re: /\b(_?\w*[oO]utbox\w*)\s*(?:\.\s*objects)?\s*\.\s*(?:save|saveAll|saveAndFlush|persist|add|insert|insertOne|insertMany|create|createMany|Add|AddAsync|Insert|InsertAsync|Save|SaveAsync|Store|StoreAsync|Enqueue|EnqueueAsync|Append|AppendAsync)\s*\(/g,
		name: (m) => m[1]
	},
	{
		re: /\.\s*(?:add|Add|persist)\s*\(\s*(?:new\s+)?(\w*Outbox\w*)\s*\(/g,
		name: (m) => m[1]
	}
];
/** As gravações no outbox de um arquivo de código. */
function outboxWrites(text) {
	if (!/outbox/i.test(text)) return [];
	const out = [];
	for (const w of WRITES) for (const m of text.matchAll(w.re)) {
		const outbox = w.name(m).replace(/^_+/, "");
		if (/^(I?Outbox\w*(Service|Publisher|Dispatcher|Processor|Relay|Worker|Job|Options))$/.test(outbox)) continue;
		const args = argsAt(text, (m.index ?? 0) + m[0].length - 1);
		out.push({
			outbox,
			type: outboxEventType(args) ?? declaredType(text, m.index ?? 0, args),
			index: m.index ?? 0
		});
	}
	for (const m of text.matchAll(/\bINSERT\s+INTO\s+[`"[]?(?:\w+[`"\]]?\.[`"[]?)?(\w*outbox\w*)[`"\]]?/gi)) {
		const rest = text.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 600).replace(/["'`]\s*\+\s*@?["'`]/g, " ");
		const sql = /^\s*\(([^)]*)\)\s*VALUES\s*\(([^)]*)\)/i.exec(rest);
		const cols = sql ? sql[1].split(",").map((c) => c.trim().replace(/[`"[\]]/g, "")) : [];
		const vals = sql ? sql[2].split(",").map((v) => v.trim()) : [];
		const at = cols.findIndex((c) => /^(event_?type|type|tipo(_evento)?|message_?type|event_?name)$/i.test(c));
		const literal = at >= 0 ? /^'([^']+)'$/.exec(vals[at] ?? "")?.[1] : void 0;
		out.push({
			outbox: m[1],
			...literal && { type: literal },
			index: m.index ?? 0
		});
	}
	return out.sort((a, b) => a.index - b.index);
}
const READS = [
	{
		re: /\.\s*(\w*Outbox\w*)\s*\.\s*(?:Where|OrderBy|OrderByDescending|AsQueryable|AsNoTracking|Take|FirstOrDefaultAsync|ToListAsync|ToList|FromSql\w*)\b/g,
		name: (m) => m[1]
	},
	{
		re: /\bSet\s*<\s*(\w*Outbox\w*)\s*>\s*\(\s*\)\s*\.\s*(?:Where|OrderBy|AsQueryable|Take|FirstOrDefaultAsync|ToListAsync|FromSql\w*)\b/g,
		name: (m) => m[1]
	},
	{
		re: /\b(_?\w*[oO]utbox\w*)\s*(?:\.\s*objects)?\s*\.\s*(?:find\w*|get\w*|fetch\w*|list\w*|filter|select\w*|query\w*|Find\w*|Get\w*|Fetch\w*|List\w*|Query\w*|Dequeue\w*|dequeue\w*|claim\w*|Claim\w*|lock\w*|Lock\w*|poll\w*|Poll\w*)\s*\(/g,
		name: (m) => m[1]
	},
	{
		re: /\bquery\s*\(\s*(\w*Outbox\w*)\s*\)/g,
		name: (m) => m[1]
	},
	{
		re: /\bFROM\s+[`"[]?(?:\w+[`"\]]?\.[`"[]?)?(\w*outbox\w*)\b/gi,
		name: (m) => m[1]
	}
];
/** Quem despacha: publica, envia ou produz em algum lugar (o barramento, a fila, o tópico, o webhook). */
const DISPATCHES = /\.\s*(?:Publish|Send|Produce|Dispatch|Emit|publish|send|produce|dispatch|emit|basic_publish|sendToQueue|send_message|convertAndSend|Enfileirar|Publicar|Enviar)\w*\s*(?:<[^>()]*>)?\s*\(/;
/** O worker que lê o outbox e despacha: o arquivo tem a leitura e uma publicação. */
function outboxRelays(file, text) {
	if (!/outbox/i.test(text) || !DISPATCHES.test(text)) return [];
	const out = [];
	const base = file.split("/").pop().replace(/\.\w+$/, "");
	for (const r of READS) for (const m of text.matchAll(r.re)) {
		const before = text.slice(0, m.index ?? 0);
		const cls = [...before.matchAll(/\b(?:class|object|struct)\s+([A-Z]\w*)/g)].at(-1)?.[1];
		const fn = [...before.matchAll(/\b(?:def|function|func)\s+(\w+)/g)].at(-1)?.[1];
		out.push({
			outbox: r.name(m).replace(/^_+/, ""),
			by: cls ?? fn ?? base,
			index: m.index ?? 0
		});
	}
	return out;
}
/** O fato da gravação e o do evento gravado, como o messaging devolve os outros produtores. */
function outboxWriteFacts(file, text) {
	return outboxWrites(text).flatMap((w) => {
		const line = lineOf$1(text, w.index);
		return [{
			kind: "publish",
			name: w.outbox,
			file,
			line,
			detail: w.type ? `outbox, mensagem ${w.type}` : "outbox"
		}, ...w.type ? [{
			kind: "message",
			name: w.type,
			file,
			line,
			detail: `publicada em ${w.outbox}`
		}] : []];
	});
}

// packages/extractors/src/messaging.ts
const NOT_MESSAGE = /^(Uri|Url|URL|Dictionary|List|HashSet|Set|Map|Array|Object|TimeSpan|DateTime|DateTimeOffset|Date|Guid|Message|Message\w*Builder|ProducerRecord|Buffer|Promise|Error|Exception|CancellationToken\w*|JsonSerializerOptions|StringContent|MemoryStream|KeyValuePair|Headers?|MessageAttributeValue|PublishRequest|SendMessageRequest|PutEventsRequest\w*|\w*Command|\w*Options|\w*Request)$/;
/** O primeiro `new Tipo(` (ou `new Tipo {`) da instrução, a partir de `from`: o tipo da mensagem publicada. */
function newTypeAfter(text, from) {
	const end = text.indexOf(";", from);
	const stmt = text.slice(from, end < 0 ? from + 400 : Math.min(end, from + 400));
	for (const m of stmt.matchAll(/\bnew\s+([A-Z]\w*)\s*(?:<[^>()]*>)?\s*[({]/g)) if (!NOT_MESSAGE.test(m[1])) return m[1];
}
/** O último trecho de uma URL de fila (`https://sqs.../123/pedidos` → pedidos) ou o nome como está. */
const lastSegment = (s) => s.replace(/[?#].*$/, "").split(/[/:]/).filter(Boolean).pop() ?? s;
/** O destino de um `QueueUrl:`/`TopicArn:` (literal, variável de ambiente, chave de configuração ou identificador). */
const TARGET = String.raw`(?:process\.env\.(\w+)|os\.environ(?:\.get\(|\[)\s*['"](\w+)['"]|['"\`]([^'"\`]+)['"\`]|\w*[cC]onfig\w*\[\s*"([^"]+)"\s*\]|(?:this\.|_)?([A-Za-z]\w*))`;
const target = (m, at) => {
	const raw = m[at] ?? m[at + 1] ?? m[at + 2] ?? m[at + 3] ?? m[at + 4];
	return raw && (m[at + 2] ? lastSegment(raw) : raw);
};
const PRODUCERS = [
	{
		re: /\b(\w*(?:Enfileir|Enqueue|Publi|Send|Envi|Produc|Dispatch|Emit|Agend|Schedule)\w*)\s*(?:<[^>()]*>)?\(\s*([A-Z]\w*)\.(?:Nome|Name|Fila|Queue|Topico|Topic|Tipo|Type)\b/g,
		dest: (m) => m[2],
		tech: "fila"
	},
	{
		re: /\b(?:_?\w*[pP]ublish(?:Endpoint|er)|_?[bB]us|_?\w+Bus|context|_endpoint|endpoint|_session|session)\.(?:Publish|Send)(?:Async)?\s*(?:<\s*([A-Z]\w*)\s*>)?\(\s*(?:new\s+([A-Z]\w*))?/g,
		dest: (m) => m[1] ?? m[2],
		type: (m) => m[1] ?? m[2],
		tech: "barramento",
		files: DOTNET
	},
	{
		re: /\bGetSendEndpoint\(\s*new\s+Uri\(\s*\$?"(?:queue|exchange|topic|rabbitmq:\/\/[^"/]*\/)?:?([^"?]+)"/g,
		dest: (m) => lastSegment(m[1]),
		tech: "MassTransit"
	},
	{
		re: /\bBasicPublish(?:Async)?\(\s*(?:exchange:\s*)?"([^"]*)"\s*,\s*(?:routingKey:\s*)?"([^"]*)"/g,
		dest: (m) => m[1] || m[2],
		tech: "RabbitMQ"
	},
	{
		re: /\bbasic_publish\(\s*exchange\s*=\s*['"]([^'"]*)['"]\s*,\s*routing_key\s*=\s*['"]([^'"]+)['"]/g,
		dest: (m) => m[1] || m[2],
		tech: "RabbitMQ"
	},
	{
		re: /\.publish\(\s*['"]([^'"]*)['"]\s*,\s*['"]([^'"]+)['"]\s*,\s*Buffer\b/g,
		dest: (m) => m[1] || m[2],
		tech: "RabbitMQ"
	},
	{
		re: /\.sendToQueue\(\s*['"]([^'"]+)['"]/g,
		dest: (m) => m[1],
		tech: "RabbitMQ"
	},
	{
		re: /\b(?:\w*[rR]abbitTemplate|\w*[aA]mqpTemplate|\w*[jJ]msTemplate)\.(?:convertAndSend|send)\(\s*"([^"]+)"/g,
		dest: (m) => m[1],
		tech: "Spring"
	},
	{
		re: /\b\w*[sS]treamBridge\.send\(\s*"([^"]+)"/g,
		dest: (m) => m[1],
		tech: "Spring Cloud Stream"
	},
	{
		re: /\bProduce(?:Async)?\(\s*"([^"]+)"/g,
		dest: (m) => m[1],
		tech: "Kafka",
		files: DOTNET
	},
	{
		re: /\.send\(\s*\{\s*topic\s*:\s*['"]([^'"]+)['"]/g,
		dest: (m) => m[1],
		tech: "Kafka"
	},
	{
		re: /\b\w*[kK]afkaTemplate\.send\(\s*"([^"]+)"/g,
		dest: (m) => m[1],
		tech: "Kafka"
	},
	{
		re: /\bnew\s+ProducerRecord\s*(?:<[^>]*>)?\(\s*"([^"]+)"/g,
		dest: (m) => m[1],
		tech: "Kafka"
	},
	{
		re: /\bproducer\.(?:send|produce)\(\s*['"]([^'"]+)['"]/g,
		dest: (m) => m[1],
		tech: "Kafka"
	},
	{
		re: new RegExp(String.raw`\b(?:SendMessage(?:Batch)?(?:Async|Command)?|send_message(?:_batch)?)\b[\s\S]{0,300}?\b(?:QueueUrl|queue_url)\s*[:=]\s*${TARGET}`, "g"),
		dest: (m) => target(m, 1),
		tech: "SQS",
		when: ["QueueUrl", "queue_url"]
	},
	{
		re: new RegExp(String.raw`\b(?:PublishCommand|PublishRequest|PublishAsync|publish)\b[\s\S]{0,300}?\b(?:TopicArn|topic_arn)\s*[:=]\s*${TARGET}`, "g"),
		dest: (m) => target(m, 1),
		tech: "SNS",
		when: ["TopicArn", "topic_arn"]
	},
	{
		re: /\b(?:PutEvents\w*|put_events)\b[\s\S]{0,500}?\b(?:DetailType|detailType|detail_type)\s*[:=]\s*['"]([^'"]+)['"]/g,
		dest: (m) => m[1],
		tech: "EventBridge",
		when: [
			"DetailType",
			"detailType",
			"detail_type"
		]
	},
	{
		re: /\b[cC]reateSender\(\s*['"]([^'"]+)['"]/g,
		dest: (m) => m[1],
		tech: "Azure Service Bus"
	},
	{
		re: /\.topic\(\s*['"]([^'"]+)['"]\s*\)\s*\.publish/g,
		dest: (m) => m[1],
		tech: "Pub/Sub"
	},
	{
		re: /\bsend_task\(\s*['"]([^'"]+)['"]/g,
		dest: (m) => m[1],
		tech: "Celery"
	},
	{
		re: /\b_?\w*(?:[cC]ap\w*|[pP]ublisher|[bB]us)\.Publish(?:Async)?\s*(?:<[^>()]*>)?\(\s*(?:name:\s*)?"([^"]+)"/g,
		dest: (m) => m[1],
		tech: "CAP",
		files: DOTNET,
		when: ["ICapPublisher"]
	},
	{
		re: /\b(?:redis|nc|js|pubsub|publisher|_?redis\w*|_?nats\w*)\.[pP]ublish(?:Async)?\(\s*['"]([\w.:*>-]+)['"]/g,
		dest: (m) => m[1],
		tech: "pub/sub"
	}
];
/** Eventos de domínio: levantados (`AddDomainEvent(new X(...))`, `publishEvent(new X(...))`, `mediator.Publish(new X())`). */
const DOMAIN_RAISE = /\b(?:AddDomainEvent|RaiseDomainEvent|AddEvent|RegisterEvent|Raise|publishEvent|_?mediator\.Publish|_?[mM]ediator\.Publish|DomainEvents\.Raise)\s*\(\s*new\s+([A-Z]\w*)/g;
/** O consumidor de uma mensagem pelo tipo: `class X : IConsumer<PedidoCriado>`, `INotificationHandler<T>` (evento de domínio). */
const TYPED_HANDLER = /\bclass\s+(\w+)[^{;]{0,300}?\b(IConsumer|IHandleMessages|IMessageHandler|IIntegrationEventHandler|IEventHandler|INotificationHandler|IDomainEventHandler)\s*<\s*([A-Z]\w*)\s*>/g;
/** Spring: `@EventListener void on(PedidoCriado e)`. */
const SPRING_LISTENER = /@(?:Transactional)?EventListener\b[^\n]*\n\s*(?:public\s+|protected\s+|private\s+)?(?:\w+\s+)*?void\s+\w+\s*\(\s*(?:final\s+)?([A-Z]\w*)\s+\w+\s*\)/g;
/** Webhooks emitidos: o nome do evento (`EnviarWebhook("pedido.criado", ...)`, `webhooks.send('pedido.pago', x)`). */
const WEBHOOKS = [
	/\b\w*(?:Disparar|Enviar|Emitir|Notificar|Send|Dispatch|Trigger|Emit|Publish|Fire|Deliver|Enqueue)\w*Webhooks?\w*\s*(?:<[^>()]*>)?\(\s*(?:[^,;()]{0,80},\s*)?['"]([a-z][\w-]*(?:[.:/_][\w-]+)+)['"]/g,
	/\bwebhooks?\w*\.(?:send|dispatch|trigger|emit|publish|enqueue|deliver|notify|post|fire|enviar|disparar)\w*\(\s*(?:[^,;()]{0,80},\s*)?['"]([a-z][\w-]*(?:[.:/_][\w-]+)+)['"]/gi,
	/\bnew\s+\w*Webhook\w*\s*\(\s*['"]([a-z][\w-]*(?:[.:/_][\w-]+)+)['"]/g
];
function push(out, seen, fact) {
	const k = `${fact.kind}\u0000${fact.name}`;
	if (seen.has(k)) return;
	seen.add(k);
	out.push(fact);
}
const messagingSource = {
	id: "messaging",
	kinds: [
		"publish",
		"message",
		"webhook"
	],
	matches: (file) => CODE$1.test(file),
	facts(file, raw) {
		if (!/[oO]utbox|[pP]ubli|[sS]end|[pP]roduc|[eE]nfileir|[eE]nqueue|[wW]ebhook|[eE]vent|[cC]onsumer|[hH]andler|_task|[dD]ispatch|[eE]mit/.test(raw)) return [];
		const text = C_LIKE.test(file) ? withoutComments(raw) : raw;
		const out = [];
		const seen = /* @__PURE__ */ new Set();
		for (const p of PRODUCERS) {
			if (p.files && !p.files.test(file)) continue;
			if (p.when && !p.when.some((w) => text.includes(w))) continue;
			for (const m of text.matchAll(p.re)) {
				const dest = p.dest(m)?.trim();
				if (!dest || /[\s{}$]/.test(dest)) continue;
				const at = (m.index ?? 0) + m[0].length;
				const type = p.type?.(m) ?? (DOTNET.test(file) || /\.(java|kt|ts|js|php)$/i.test(file) ? newTypeAfter(text, at) : void 0);
				const line = lineOf$1(text, m.index ?? 0);
				push(out, seen, {
					kind: "publish",
					name: dest,
					file,
					line,
					detail: type ? `${p.tech}, mensagem ${type}` : p.tech
				});
				if (type) push(out, seen, {
					kind: "message",
					name: type,
					file,
					line,
					detail: `publicada em ${dest}`
				});
			}
		}
		for (const f of outboxWriteFacts(file, text)) push(out, seen, f);
		for (const m of text.matchAll(/(?:\bnew\s+Queue|@InjectQueue)\(\s*['"]([^'"]+)['"]/g)) if (/\.add(?:Bulk)?\(/.test(text)) push(out, seen, {
			kind: "publish",
			name: m[1],
			file,
			line: lineOf$1(text, m.index ?? 0),
			detail: "BullMQ"
		});
		for (const m of text.matchAll(DOMAIN_RAISE)) if (!NOT_MESSAGE.test(m[1])) push(out, seen, {
			kind: "message",
			name: m[1],
			file,
			line: lineOf$1(text, m.index ?? 0),
			detail: "evento de domínio"
		});
		for (const m of text.matchAll(TYPED_HANDLER)) {
			const domain = /Notification|Domain/.test(m[2]);
			push(out, seen, {
				kind: "message",
				name: m[3],
				file,
				line: lineOf$1(text, m.index ?? 0),
				detail: domain ? `evento de domínio, tratado por ${m[1]}` : `consumida por ${m[1]}`
			});
		}
		for (const m of text.matchAll(SPRING_LISTENER)) push(out, seen, {
			kind: "message",
			name: m[1],
			file,
			line: lineOf$1(text, m.index ?? 0),
			detail: "evento de domínio"
		});
		if (/webhook/i.test(text)) for (const re of WEBHOOKS) for (const m of text.matchAll(re)) push(out, seen, {
			kind: "webhook",
			name: m[1],
			file,
			line: lineOf$1(text, m.index ?? 0),
			detail: "emitido"
		});
		return out;
	},
	renameable: [
		"publish",
		"message",
		"webhook"
	],
	citation: (f) => citeByName(f.kind, f.name)
};

// packages/extractors/src/migrations.ts
const MIGRATION_FILE = new RegExp(`\\.(${MIGRATION_EXTENSIONS.join("|")})$`, "i");
/**
* Migrations: um fato por arquivo de migration (EF Core, Alembic, Knex, Rails, Flyway, golang-migrate), com as
* tabelas que ela cria no detalhe. O nome é o do arquivo (`20261027141841_Inicial`), que não muda.
*/
const migrationsSource = {
	id: "migrations",
	kinds: ["migration"],
	matches: (file) => MIGRATIONS_DIR.test(file) && MIGRATION_FILE.test(file) && !EF_GENERATED.test(file) && !/(^|\/)(__init__|index|env)\.\w+$/.test(file),
	facts(file, text) {
		if (file.endsWith(".cs") && !/:\s*Migration\b/.test(text)) return [];
		const created = [
			...text.matchAll(/\bCreateTable\(\s*(?:name:\s*)?"([^"]+)"/g),
			...text.matchAll(/\bcreate_table\(\s*['"]([\w.]+)['"]/g),
			...text.matchAll(/\bcreateTable\(\s*['"]([\w.]+)['"]/g),
			...text.matchAll(/\bcreate_table\s+[:"']([\w.]+)/g),
			...text.matchAll(/\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"[]?([\w.]+)/gi)
		].map((m) => m[1]);
		const at = /:\s*Migration\b|def\s+upgrade|exports\.up|\bup\s*\(|def\s+change|CREATE\s/i.exec(text);
		return [{
			kind: "migration",
			name: baseName(file),
			file,
			line: at ? lineOf$1(text, at.index) : 1,
			...created.length && { detail: `cria ${[...new Set(created)].join(", ")}` }
		}];
	},
	citation: (f) => kindCitation(f)
};

// packages/extractors/src/paths.ts
/**
* Caminhos de URL escritos no código como texto, em qualquer linguagem e sem framework: `"/pedidos/{id}"`,
* `r"^/pedidos/([\w-]+)/cancelamento$"`, `'/v1/frete'`. É o que um roteador caseiro (uma lista de regex, um switch)
* declara e o que as rotas de framework (code-http) não veem. O sync confere cada um contra o catálogo: o caminho novo
* que nenhum endpoint tem, o que saiu e segue no catálogo, o que trocou de nome.
*/
const pathsSource = {
	id: "paths",
	kinds: ["path"],
	matches: (file) => CODE$1.test(file) && !/\.d\.ts$|\.gen\.\w+$/i.test(file),
	facts(file, text) {
		if (/@generated|auto-generated|autogenerated|code generated|do not edit|não edite/i.test(text.split("\n", 8).join("\n"))) return [];
		const out = [];
		const seen = /* @__PURE__ */ new Set();
		for (const m of text.matchAll(/(['"`])\^?(\/[^'"`\s]*)\1/g)) {
			const path = pathOf(m[2]);
			if (!path || seen.has(path)) continue;
			seen.add(path);
			out.push({
				kind: "path",
				name: path,
				file,
				line: lineOf$1(text, m.index ?? 0)
			});
		}
		return out;
	},
	renameable: ["path"],
	citation: (f) => {
		const parts = f.name.split("/").filter(Boolean).map((s) => s === "{}" ? "(?:\\{[^}/\\s]*\\}|:[A-Za-z_]\\w*|<[^>/\\s]*>)" : s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
		return new RegExp(`(?<![\\w/])/${parts.join("/")}(?![\\w/-])`, "i");
	}
};
/** O caminho normalizado (`/pedidos/{}`), ou null quando o texto não é um caminho de API. */
function pathOf(raw) {
	const p = raw.replace(/^\^/, "").replace(/\$$/, "").replace(/\/\?$/, "").replace(/\((?:[^()]|\([^()]*\))*\)/g, "{}");
	if (/[\\[\]*+?|^$]/.test(p) || /\.[a-z0-9]{1,5}$/i.test(p) || !/[A-Za-z]/.test(p)) return null;
	const n = normalizePath(p);
	return /^\/(?:[\w.-]+|\{\})(?:\/(?:[\w.-]+|\{\}))*$/.test(n) ? n : null;
}

// packages/extractors/src/permissions.ts
const PERMISSION_CLASS = /\b(?:class|object|enum)\s+(\w*(?:Permiss|Permission|Polic|Scope|Escopo)\w*)\b[^{]*\{/g;
/**
* Permissões e políticas de acesso: as constantes de texto de uma classe de permissões (`Permissoes.EquipeGerir =
* "equipe.gerir"`, com o rótulo do catálogo quando a mesma classe tem `new(EquipeGerir, "Gerir equipe")`), as
* políticas do ASP.NET (`AddPolicy("x")`) e as permissões do Django (`permissions = [("x", "...")]`). O id é a
* constante, que fica quando o código da permissão muda.
*/
const permissionsSource = {
	id: "permissions",
	kinds: ["permission"],
	matches: (file) => CODE$1.test(file),
	facts(file, text) {
		const out = [];
		for (const c of text.matchAll(PERMISSION_CLASS)) {
			if (/claim/i.test(c[1])) continue;
			const start = (c.index ?? 0) + c[0].length;
			const rest = text.slice(start, start + 2e4);
			const next = /\b(?:class|object|enum)\s+\w+/.exec(rest);
			const body = next ? rest.slice(0, next.index) : rest;
			for (const m of body.matchAll(/\b(?:public\s+)?(?:const|static\s+readonly|static\s+final|val)\s+(?:string\s+|String\s+)?(\w+)\s*(?::\s*String\s*)?=\s*"([\w.:/-]+)"/g)) {
				if (/prefix/i.test(m[1]) || /[.:/_-]$/.test(m[2])) continue;
				const label = new RegExp(`\\bnew\\w*\\(\\s*${esc(m[1])}\\s*,\\s*"([^"]+)"`).exec(body)?.[1];
				out.push({
					kind: "permission",
					id: `${c[1]}.${m[1]}`,
					name: m[2],
					file,
					line: lineOf$1(text, start + (m.index ?? 0)),
					...label && { detail: label }
				});
			}
		}
		out.push(...scan(file, text, "permission", [{
			re: /\.AddPolicy\(\s*"([^"]+)"/g,
			name: (m) => m[1],
			detail: () => "política"
		}, {
			re: /\bpermissions\s*=\s*[[(]\s*\(\s*['"](\w+)['"]\s*,\s*['"]([^'"]+)['"]/g,
			name: (m) => m[1],
			detail: (m) => m[2]
		}]));
		const seen = /* @__PURE__ */ new Set();
		return out.filter((f) => !seen.has(f.name) && seen.add(f.name));
	},
	renameable: ["permission"],
	citation: (f) => citeByName("permission", f.name)
};

// packages/extractors/src/queues.ts
/** Um consumidor .NET: a classe que implementa ITrabalho, IConsumer, IHandler... e o nome do que ela consome. */
const CONSUMER_CLASS = /\bclass\s+(\w+)[^{;]{0,300}?:\s*[^{;]{0,300}?\bI\w*(?:Trabalho|Consumer|Handler|Worker|Processor)\w*\b[^{]*\{/g;
const CONSUMER_NAME = /\b(?:const\s+string|static\s+readonly\s+string|string)\s+(?:Nome|Name|Tipo|Type|Fila|Queue|Topico|Topic)\s*(?:=>|=)\s*"([^"]+)"|\b(?:Nome|Name|Tipo|Type|Fila|Queue|Topico|Topic)\s*=>\s*"([^"]+)"/;
const TYPED_CONSUMER = /\b(?:IConsumer|IHandleMessages|IMessageHandler|IIntegrationEventHandler)\s*<\s*([A-Z]\w*)\s*>/;
/**
* Filas e tópicos com quem os consome: consumidores .NET com o nome da fila (`class TrabalhoEmail : ITrabalho` com
* `Nome = "email"`), RabbitMQ (`QueueDeclare`, `@RabbitListener`, `assertQueue`), Kafka (`@KafkaListener`,
* `subscribe`), BullMQ (`new Worker('x')`), MassTransit (`ReceiveEndpoint`), Azure Service Bus (`CreateProcessor`),
* DotNetCore.CAP (`[CapSubscribe("x")]`) e o worker que despacha o outbox em tabela (outbox.ts).
* O id é a classe consumidora, quando há uma: ela fica quando a fila muda de nome.
*/
const queuesSource = {
	id: "queues",
	kinds: ["queue"],
	matches: (file) => CODE$1.test(file),
	facts(file, text) {
		const out = [];
		for (const m of DOTNET.test(file) ? text.matchAll(CONSUMER_CLASS) : []) {
			const body = text.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 3e3);
			const name = CONSUMER_NAME.exec(body);
			const typed = name ? void 0 : TYPED_CONSUMER.exec(m[0]);
			if (!name && !typed) continue;
			out.push({
				kind: "queue",
				id: m[1],
				name: name ? name[1] ?? name[2] : typed[1],
				file,
				line: lineOf$1(text, m.index ?? 0),
				detail: `consumida por ${m[1]}`
			});
		}
		out.push(...scan(file, text, "queue", [
			{
				re: /\bQueueDeclare\(\s*(?:queue:\s*)?"([^"]+)"/g,
				name: (m) => m[1]
			},
			{
				re: /@RabbitListener\(\s*queues\s*=\s*\{?\s*"([^"]+)"/g,
				name: (m) => m[1]
			},
			{
				re: /@KafkaListener\(\s*topics\s*=\s*\{?\s*"([^"]+)"/g,
				name: (m) => m[1]
			},
			{
				re: /\.assertQueue\(\s*['"]([^'"]+)['"]/g,
				name: (m) => m[1]
			},
			{
				re: /\.consume\(\s*['"]([^'"]+)['"]/g,
				name: (m) => m[1]
			},
			{
				re: /\.subscribe\(\s*\{\s*topics?\s*:\s*\[?\s*['"]([^'"]+)['"]/g,
				name: (m) => m[1]
			},
			{
				re: /\bnew\s+(?:Queue|Worker)\(\s*['"]([^'"]+)['"]/g,
				name: (m) => m[1]
			},
			{
				re: /\bReceiveEndpoint\(\s*"([^"]+)"/g,
				name: (m) => m[1]
			},
			{
				re: /\bCreateProcessor\(\s*"([^"]+)"/g,
				name: (m) => m[1]
			},
			{
				re: /\[CapSubscribe\(\s*"([^"]+)"/g,
				name: (m) => m[1],
				files: DOTNET
			}
		]));
		for (const r of outboxRelays(file, text)) out.push({
			kind: "queue",
			id: r.by,
			name: r.outbox,
			file,
			line: lineOf$1(text, r.index),
			detail: `consumida por ${r.by}, despacha o outbox`
		});
		const seen = /* @__PURE__ */ new Set();
		return out.filter((f) => !seen.has(f.name) && seen.add(f.name));
	},
	renameable: ["queue"],
	citation: (f) => citeByName("queue", f.name)
};

// packages/core/src/docs/facts/schedules.ts
/** O detalhe do fato: `expr · tz → alvo`. */
const scheduleDetail = (s) => `${s.expr}${s.tz ? ` · ${s.tz}` : ""}${s.target ? ` → ${s.target}` : ""}`;

// packages/extractors/src/schedules.ts
/**
* Agendamento: quando cada job roda. Um fato `schedule` por agenda, com a expressão, o fuso e o alvo no detalhe
* (`rate(5 minutes) · UTC → aws_lambda_function.limpeza`), lido de onde ela está:
*
* - IaC: EventBridge Scheduler (`aws_scheduler_schedule`, `AWS::Scheduler::Schedule`), regras do EventBridge
*   (`aws_cloudwatch_event_rule` com o `aws_cloudwatch_event_target`, `AWS::Events::Rule`), o evento `Schedule` de uma
*   função do SAM, o Cloud Scheduler (`google_cloud_scheduler_job`) e o CronJob do Kubernetes;
* - código: o `PeriodicTimer` e o `Timer` com período num `BackgroundService` (o alvo é a classe), o `[TimerTrigger]` do
*   Azure Functions, o `RecurringJob.AddOrUpdate` do Hangfire com o cron, o `WithCronSchedule` do Quartz, o
*   `cron.schedule` do node-cron e o `beat_schedule` do Celery.
*
* O intervalo do código vira duração ISO 8601 (`PT15M`). O `{{> jobs}}` junta cada agenda ao job que ela dispara (o
* mesmo nome, ou o alvo da IaC com uma palavra do nome do job) e mostra o horário legível no fuso.
*/
const UNITS = {
	Milliseconds: "MS",
	Seconds: "S",
	Minutes: "M",
	Hours: "H",
	Days: "D"
};
/** `TimeSpan.FromMinutes(15)` → `PT15M`; `FromDays(1)` → `P1D`. */
function isoDuration(unit, value) {
	const u = UNITS[unit];
	if (!u || !/^\d+(\.\d+)?$/.test(value)) return void 0;
	if (u === "D") return `P${value}D`;
	if (u === "MS") return `PT${Number(value) / 1e3}S`;
	return `PT${value}${u}`;
}
const attr = (body, name) => new RegExp(`^\\s*${name}\\s*=\\s*"([^"]*)"`, "m").exec(body)?.[1] ?? new RegExp(`"?${name}"?\\s*:\\s*['"]?([^'"\\n,}]+?)['"]?\\s*(?:,|$|\\n|})`, "m").exec(body)?.[1];
/** O alvo de um bloco do Terraform: o recurso citado no `arn` (a função, o serviço). */
const tfTarget = (body) => /\barn\s*=\s*([a-z][\w-]*\.[\w-]+)\./.exec(body)?.[1] ?? /\buri\s*=\s*"([^"]+)"/.exec(body)?.[1] ?? /\btopic_name\s*=\s*([a-z][\w-]*\.[\w-]+)/.exec(body)?.[1];
function terraformSchedules(file, text) {
	const blocks = terraformBlocks(text);
	const out = [];
	const fact = (b, s) => out.push({
		kind: "schedule",
		name: b.name,
		file,
		line: b.line,
		detail: scheduleDetail(s)
	});
	for (const b of blocks) if (b.type === "aws_scheduler_schedule") {
		const expr = attr(b.body, "schedule_expression");
		if (expr) fact(b, {
			expr,
			...attr(b.body, "schedule_expression_timezone") && { tz: attr(b.body, "schedule_expression_timezone") },
			...tfTarget(b.body) && { target: tfTarget(b.body) }
		});
	} else if (b.type === "aws_cloudwatch_event_rule") {
		const expr = attr(b.body, "schedule_expression");
		if (!expr) continue;
		const target = blocks.find((t) => t.type === "aws_cloudwatch_event_target" && t.body.includes(`${b.name}.`));
		const to = target && tfTarget(target.body);
		fact(b, {
			expr,
			tz: "UTC",
			...to && { target: to }
		});
	} else if (b.type === "google_cloud_scheduler_job") {
		const expr = attr(b.body, "schedule");
		if (expr) fact(b, {
			expr,
			...attr(b.body, "time_zone") && { tz: attr(b.body, "time_zone") },
			...tfTarget(b.body) && { target: tfTarget(b.body) }
		});
	}
	return out;
}
/** O recurso citado por `!GetAtt X.Arn`, `!Ref X` ou o JSON equivalente. */
const cfnRef = (body) => /!GetAtt\s+([\w-]+)\.Arn|!Ref\s+([\w-]+)|"Fn::GetAtt"\s*:\s*\[\s*"([\w-]+)"|"Ref"\s*:\s*"([\w-]+)"/.exec(body)?.slice(1).find(Boolean);
function cloudformationSchedules(file, text) {
	const out = [];
	for (const r of cloudformationBlocks(text)) {
		const fact = (name, line, s) => out.push({
			kind: "schedule",
			name,
			file,
			line,
			detail: scheduleDetail(s)
		});
		if (r.type === "AWS::Events::Rule" || r.type === "AWS::Scheduler::Schedule") {
			const expr = attr(r.body, "ScheduleExpression");
			if (!expr) continue;
			const tz = r.type === "AWS::Events::Rule" ? "UTC" : attr(r.body, "ScheduleExpressionTimezone");
			const to = cfnRef(r.body);
			fact(r.name, r.line, {
				expr,
				...tz && { tz },
				...to && { target: to }
			});
		} else if (/^(AWS::Serverless::Function|AWS::Lambda::Function)$/.test(r.type)) for (const m of r.body.matchAll(/^(\s*)([\w-]+)\s*:\s*\n\s*Type\s*:\s*['"]?(Schedule|ScheduleV2)['"]?\s*\n([\s\S]*?)(?=^\1[\w-]+\s*:|(?![\s\S]))/gm)) {
			const expr = attr(m[4], "ScheduleExpression") ?? attr(m[4], "Schedule");
			if (!expr) continue;
			const tz = m[3] === "ScheduleV2" ? attr(m[4], "ScheduleExpressionTimezone") : "UTC";
			fact(`${r.name}.${m[2]}`, r.line, {
				expr,
				...tz && { tz },
				target: r.name
			});
		}
	}
	return out;
}
/** Os CronJob do Kubernetes de um YAML (um ou mais documentos separados por `---`). */
function kubernetesSchedules(file, text) {
	const out = [];
	let offset = 0;
	for (const doc of text.split(/^---\s*$/m)) {
		const at = offset;
		offset += doc.length + 4;
		if (!/^kind\s*:\s*CronJob\s*$/m.test(doc)) continue;
		const name = /^metadata\s*:\s*\n(?:\s+.*\n)*?\s+name\s*:\s*['"]?([\w.{}\s-]+?)['"]?\s*$/m.exec(doc)?.[1]?.trim();
		const expr = /^\s+schedule\s*:\s*['"]?([^'"\n#]+?)['"]?\s*$/m.exec(doc)?.[1];
		if (!name || !expr) continue;
		const tz = /^\s+timeZone\s*:\s*['"]?([\w/+-]+)['"]?\s*$/m.exec(doc)?.[1];
		const image = /^\s+image\s*:\s*['"]?([^'"\s]+)/m.exec(doc)?.[1];
		out.push({
			kind: "schedule",
			name,
			file,
			line: lineOf$1(text, at + doc.search(/^kind\s*:/m)),
			detail: scheduleDetail({
				expr,
				...tz && { tz },
				target: image ? `${name} (${image})` : name
			})
		});
	}
	return out;
}
/** A classe que contém a posição (a última declarada antes dela). */
function enclosingClass(text, index) {
	let name;
	for (const m of text.slice(0, index).matchAll(/\b(?:class|record)\s+(\w+)/g)) name = m[1];
	return name;
}
function codeSchedules(file, raw) {
	const text = C_LIKE.test(file) ? withoutComments(raw) : raw;
	const out = [];
	const fact = (name, index, s) => {
		if (name) out.push({
			kind: "schedule",
			name,
			file,
			line: lineOf$1(text, index),
			detail: scheduleDetail(s)
		});
	};
	if (text.includes("PeriodicTimer") || text.includes("Timer(")) {
		for (const m of text.matchAll(/\bnew\s+PeriodicTimer\(\s*TimeSpan\.From(\w+)\(\s*([\d.]+)\s*\)/g)) {
			const cls = enclosingClass(text, m.index ?? 0);
			const expr = isoDuration(m[1], m[2]);
			if (expr) fact(cls, m.index ?? 0, {
				expr,
				...cls && { target: cls }
			});
		}
		for (const m of text.matchAll(/\bnew\s+(?:System\.Threading\.)?Timer\([^;]*?,[^;]*?,[^;]*?,\s*TimeSpan\.From(\w+)\(\s*([\d.]+)\s*\)\s*\)/g)) {
			const cls = enclosingClass(text, m.index ?? 0);
			const expr = isoDuration(m[1], m[2]);
			if (expr) fact(cls, m.index ?? 0, {
				expr,
				...cls && { target: cls }
			});
		}
	}
	for (const m of text.matchAll(/\[(?:Function|FunctionName)\(\s*(?:nameof\((\w+)\)|"([^"]+)")\s*\)\][\s\S]{0,300}?\[TimerTrigger\(\s*"([^"]+)"/g)) fact(m[2] ?? m[1], m.index ?? 0, { expr: m[3] });
	for (const m of text.matchAll(/@\w+\.timer_trigger\(\s*schedule\s*=\s*['"]([^'"]+)['"][^)]*\)\s*(?:@[^\n]*\n\s*)*(?:async\s+)?def\s+(\w+)/g)) fact(m[2], m.index ?? 0, { expr: m[1] });
	for (const m of text.matchAll(/\bRecurringJob\.AddOrUpdate(?:<(\w+)>)?\(\s*(?:"([^"]+)"\s*,)?([^;]*?),\s*(?:"([^"]+)"|Cron\.(\w+)\(([^)]*)\))([^;]*)\)\s*;/g)) {
		const expr = m[4] ?? `Cron.${m[5]}(${m[6]})`;
		const tz = /FindSystemTimeZoneById\(\s*"([^"]+)"/.exec(m[7])?.[1] ?? (/TimeZoneInfo\.Local/.test(m[7]) ? "local" : void 0);
		fact(m[2] ?? m[1], m.index ?? 0, {
			expr,
			...tz && { tz },
			...m[1] && { target: m[1] }
		});
	}
	for (const m of text.matchAll(/\.ForJob(?:<(\w+)>\(\)|\(\s*(?:"([^"]+)"|(\w+))\s*\))[\s\S]{0,400}?\.WithCronSchedule\(\s*"([^"]+)"/g)) {
		const job = m[1] ?? m[2] ?? m[3];
		fact(job, m.index ?? 0, {
			expr: m[4],
			...job && { target: job }
		});
	}
	for (const m of text.matchAll(/\bcron\.schedule\(\s*['"]([^'"]+)['"]\s*,\s*([\w.]+)?([^;\n]*)/g)) {
		const tz = /timezone\s*:\s*['"]([^'"]+)['"]/.exec(m[3])?.[1];
		const fn = m[2] && !/^(async|function)$/.test(m[2]) ? m[2].split(".").pop() : void 0;
		fact(fn ?? `cron ${m[1]}`, m.index ?? 0, {
			expr: m[1],
			...tz && { tz },
			...fn && { target: fn }
		});
	}
	for (const m of text.matchAll(/['"]([\w.:-]+)['"]\s*:\s*\{\s*['"]task['"]\s*:\s*['"]([\w.]+)['"]\s*,\s*['"]schedule['"]\s*:\s*(crontab\([^)]*\)|timedelta\([^)]*\)|[\d.]+)/g)) fact(m[1], m.index ?? 0, {
		expr: m[3],
		target: m[2].split(".").pop()
	});
	return out;
}
const K8S = /\.ya?ml$/i;
const schedulesSource = {
	id: "schedules",
	kinds: ["schedule"],
	matches: (file) => CODE$1.test(file) || isInfraFile(file) || K8S.test(file),
	facts(file, text) {
		if (isTerraform(file)) return terraformSchedules(file, text);
		const out = [];
		if (isCloudFormation(file, text)) out.push(...cloudformationSchedules(file, text));
		if (K8S.test(file) && text.includes("CronJob")) out.push(...kubernetesSchedules(file, text));
		if (CODE$1.test(file)) out.push(...codeSchedules(file, text));
		return out;
	},
	citation: (f) => citeByName("schedule", f.name)
};

// packages/extractors/src/states.ts
/**
* Os estados do domínio: cada enum de estado (`StatusExame`, `SituacaoGestacao`, `OrderState`, `FaseCiclo`) vira o fato
* `state` com os valores (`state:StatusExame`), dos enums do C#, Java, Kotlin, TypeScript (também a união de textos),
* Python, Go, PHP, Rails, Prisma, SQL (`CREATE TYPE ... AS ENUM`) e GraphQL. Os outros enums (tipo, categoria) não são
* estado e ficam de fora; o projeto que quer todos declara um padrão em `facts.patterns`. A cobertura conta o estado
* como citado quando o catálogo traz todos os valores dele (o `enum` de um schema de resposta).
*/
/** O nome de um enum de estado: status, situação, estado, fase, etapa, ciclo de vida. */
const STATE_NAME = /^(?:Status|Situacao|Situação|Estado|Fase|Etapa|State|Stage|Phase|Lifecycle)|(?:Status|Situacao|Situação|Estado|Fase|Etapa|State|Stage|Phase|Lifecycle|Statuses)(?:V\d+)?$/;
const MAX_VALUES = 30;
function fact(file, text, index, name, values) {
	const clean = [...new Set(values.map((v) => v.trim()).filter((v) => /^[\w.-]+$/.test(v)))];
	if (!STATE_NAME.test(name) || clean.length < 2) return void 0;
	const shown = clean.slice(0, MAX_VALUES);
	return {
		kind: "state",
		name,
		file,
		line: lineOf$1(text, index),
		detail: shown.join(", ") + (clean.length > shown.length ? ", ..." : ""),
		attributes: { values: shown }
	};
}
/** Os valores do corpo de um enum no estilo C (`A, B = 2, [Description] C`; no Java, até o `;` e sem os argumentos). */
function cValues(body) {
	return body.split(";")[0].replace(/\[[^\]]*\]|@\w+(?:\([^)]*\))?/g, " ").replace(/\([^)]*\)/g, "").split(",").map((v) => v.split("=")[0].trim());
}
function stateFacts(file, raw) {
	const text = C_LIKE.test(file) ? withoutComments(raw) : raw;
	const out = [];
	const push = (f) => f && !out.some((x) => x.name === f.name) && out.push(f);
	if (/\.(cs|java|kt|kts|ts|tsx|scala)$/i.test(file)) {
		for (const m of text.matchAll(/\benum\s+(?:class\s+)?(\w+)\b[^{;]*\{([^}]*)\}/g)) push(fact(file, text, m.index ?? 0, m[1], cValues(m[2])));
		for (const m of text.matchAll(/\btype\s+(\w+)\s*=\s*((?:\s*\|?\s*['"][\w.-]+['"])+)/g)) push(fact(file, text, m.index ?? 0, m[1], [...m[2].matchAll(/['"]([\w.-]+)['"]/g)].map((v) => v[1])));
	} else if (/\.py$/i.test(file)) for (const m of text.matchAll(/^class\s+(\w+)\(([^)]*\b(?:Enum|IntEnum|StrEnum|TextChoices|IntegerChoices)\b[^)]*)\)\s*:\s*\n((?:[ \t]+[^\n]*\n?|\s*\n)+)/gm)) push(fact(file, text, m.index ?? 0, m[1], [...m[3].matchAll(/^[ \t]+([A-Za-z_]\w*)\s*=/gm)].map((v) => v[1])));
	else if (/\.go$/i.test(file)) for (const t of text.matchAll(/^type\s+(\w+)\s+(?:string|int|int32|int64|uint8)\s*$/gm)) {
		const values = [...text.matchAll(new RegExp(`^\\s*(\\w+)\\s+${t[1]}\\s*=`, "gm"))].map((v) => v[1]);
		push(fact(file, text, t.index ?? 0, t[1], values));
	}
	else if (/\.php$/i.test(file)) for (const m of text.matchAll(/\benum\s+(\w+)(?:\s*:\s*\w+)?\s*\{([^}]*)\}/g)) push(fact(file, text, m.index ?? 0, m[1], [...m[2].matchAll(/\bcase\s+(\w+)/g)].map((v) => v[1])));
	else if (/\.rb$/i.test(file)) {
		const cls = /\bclass\s+(\w+)/.exec(text)?.[1];
		for (const m of text.matchAll(/^\s*enum\s+:?(\w+)\s*(?::|,|=>)?\s*(\{[^}]*\}|\[[^\]]*\])/gm)) {
			const name = `${cls ?? ""}${m[1][0].toUpperCase()}${m[1].slice(1)}`;
			push(fact(file, text, m.index ?? 0, name, [...m[2].matchAll(/:?(\w+)\s*(?::|=>|,|\]|\})/g)].map((v) => v[1]).filter((v) => !/^\d+$/.test(v))));
		}
	} else if (/\.(prisma|graphqls?|gql)$/i.test(file)) for (const m of text.matchAll(/^enum\s+(\w+)\s*\{([^}]*)\}/gm)) push(fact(file, text, m.index ?? 0, m[1], m[2].replace(/#[^\n]*|\/\/[^\n]*|"""[\s\S]*?"""|@[\w.]+(?:\([^)]*\))?/g, " ").split(/[\s,]+/)));
	else if (/\.sql$/i.test(file)) for (const m of text.matchAll(/\bCREATE\s+TYPE\s+(?:[\w"]+\.)?"?(\w+)"?\s+AS\s+ENUM\s*\(([^)]*)\)/gi)) {
		const name = m[1].replace(/(^|_)(\w)/g, (_, _u, c) => c.toUpperCase());
		push(fact(file, text, m.index ?? 0, STATE_NAME.test(m[1]) ? m[1] : name, [...m[2].matchAll(/'([^']+)'/g)].map((v) => v[1])));
	}
	return out;
}
const FILES = /\.(cs|java|kt|kts|ts|tsx|scala|py|go|php|rb|prisma|graphqls?|gql|sql)$/i;
const statesSource = {
	id: "states",
	kinds: ["state"],
	matches: (file) => FILES.test(file) && !/\.d\.ts$/i.test(file),
	facts(file, text) {
		if (!/[Ss]tatus|[Ss]tate|[Ee]stado|[Ss]itua|[Ff]ase|[Ee]tapa|[Ss]tage|[Pp]hase|[Ll]ifecycle|STATUS|STATE/.test(text)) return [];
		return stateFacts(file, text);
	},
	renameable: ["state"],
	citation: (f) => citeByName("state", f.name)
};

// packages/extractors/src/tables.ts
/**
* Tabelas que o modelo do código declara: EF Core (`ToTable("x")`, `[Table("x")]`), JPA (`@Table(name = "x")`),
* TypeORM (`@Entity('x')`), SQLAlchemy e Django (`__tablename__`, `db_table`), Sequelize (`tableName`), Prisma
* (`model X` e `@@map`), Rails (`create_table` no schema.rb, `self.table_name`) e SQL (`CREATE TABLE`). No EF, o snapshot do modelo
* (`*ModelSnapshot.cs`) é o estado atual do banco e pega as tabelas que o código nomeia por um método próprio; as
* migrations não contam, porque a tabela que saiu do modelo deixa de ser fato.
*/
const tablesSource = {
	id: "orm-tables",
	kinds: ["table"],
	matches: (file) => /ModelSnapshot\.cs$/i.test(file) || CODE$1.test(file) && !EF_GENERATED.test(file) && !(file.endsWith(".cs") && MIGRATIONS_DIR.test(file)) || /\.(prisma|sql)$/i.test(file),
	facts(file, text) {
		if (file.endsWith(".prisma")) return prisma(file, text);
		const implicit = file.endsWith(".py") ? djangoModels(file, text) : file.endsWith(".go") ? xormModels(file, text) : [];
		const entityBefore = (index) => {
			const last = [...text.slice(Math.max(0, index - 12e3), index).matchAll(/EntityTypeBuilder<(\w+)>|IEntityTypeConfiguration<(\w+)>|Entity<(\w+)(?:<[^>]*>)?>\(|Entity\(\s*"(?:[\w.]+\.)?(\w+)"/g)].at(-1);
			return last ? last[1] ?? last[2] ?? last[3] ?? last[4] : void 0;
		};
		const classAfter = (index) => /class\s+(\w+)/.exec(text.slice(index, index + 600))?.[1];
		const found = scan(file, text, "table", [
			{
				re: /\bToTable\(\s*"([^"]+)"/g,
				name: (m) => m[1],
				detail: (m) => entityBefore(m.index)
			},
			{
				re: /\[Table\(\s*"([^"]+)"/g,
				name: (m) => m[1],
				detail: (m) => classAfter(m.index)
			},
			{
				re: /@Table\(\s*(?:name\s*=\s*)?"([^"]+)"/g,
				name: (m) => m[1],
				detail: (m) => classAfter(m.index)
			},
			{
				re: /@Entity\(\s*(?:\{\s*name\s*:\s*)?['"]([^'"]+)['"]/g,
				name: (m) => m[1],
				detail: (m) => classAfter(m.index)
			},
			{
				re: /__tablename__\s*=\s*['"]([^'"]+)['"]/g,
				name: (m) => m[1]
			},
			{
				re: /\bdb_table\s*=\s*['"]([^'"]+)['"]/g,
				name: (m) => m[1]
			},
			{
				re: /\bself\.table_name\s*=\s*['"]([^'"]+)['"]/g,
				name: (m) => m[1]
			},
			{
				re: /\btableName\s*:\s*['"]([^'"]+)['"]/g,
				name: (m) => m[1]
			},
			{
				re: /\bcreate_table\s+[:"']([\w.]+)["']?/g,
				name: (m) => m[1]
			},
			{
				re: /\bcreateTable\(\s*['"]([\w.]+)['"]/g,
				name: (m) => m[1]
			},
			{
				re: /\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"[]?([\w.]+)[`"\]]?/gi,
				name: (m) => m[1]
			}
		]);
		const count = /* @__PURE__ */ new Map();
		for (const f of found) if (f.detail) count.set(f.detail, (count.get(f.detail) ?? 0) + 1);
		return [...found.map((f) => f.detail && count.get(f.detail) === 1 ? {
			...f,
			id: f.detail
		} : f), ...implicit];
	},
	renameable: ["table"],
	citation: (f) => citeByName("table", f.name)
};
function prisma(file, text) {
	const out = [];
	for (const m of text.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
		const mapped = /@@map\(\s*"([^"]+)"/.exec(m[2])?.[1];
		const line = text.slice(0, m.index ?? 0).split("\n").length;
		out.push({
			kind: "table",
			id: m[1],
			name: mapped ?? m[1],
			file,
			line,
			detail: m[1]
		});
	}
	return out;
}
const lineOf = (text, index) => text.slice(0, index).split("\n").length;
const snake = (name) => name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/([A-Z])([A-Z][a-z])/g, "$1_$2").toLowerCase();
/**
* Django sem db_table: `class Pedido(models.Model)` no app `loja` (a pasta do models.py ou do pacote models/) é a
* tabela `loja_pedido`. Modelo abstrato e proxy não têm tabela própria; com db_table, o padrão de cima já pegou.
*/
function djangoModels(file, text) {
	const at = /(?:^|\/)([\w]+)\/models(?:\.py$|\/)/.exec(file);
	if (!at || !/\bmodels\.Model\b/.test(text)) return [];
	const out = [];
	const classes = [...text.matchAll(/^class\s+(\w+)\(([^)]*)\):/gm)];
	classes.forEach((m, i) => {
		if (!/\bmodels\.Model\b/.test(m[2])) return;
		const body = text.slice((m.index ?? 0) + m[0].length, classes[i + 1]?.index ?? text.length);
		if (/\b(abstract|proxy)\s*=\s*True|\bdb_table\s*=/.test(body)) return;
		out.push({
			kind: "table",
			id: m[1],
			name: `${at[1]}_${m[1].toLowerCase()}`,
			file,
			line: lineOf(text, m.index ?? 0),
			detail: m[1]
		});
	});
	return out;
}
/** xorm (Gitea e afins): `db.RegisterModel(new(AccessToken))` é a tabela `access_token`, o nome em snake_case. */
function xormModels(file, text) {
	const out = [];
	for (const m of text.matchAll(/\bRegisterModel\(\s*new\((\w+)\)/g)) out.push({
		kind: "table",
		id: m[1],
		name: snake(m[1]),
		file,
		line: lineOf(text, m.index ?? 0),
		detail: m[1]
	});
	return out;
}

// packages/extractors/src/index.ts
/**
* Os extratores de fatos do VVPost: leem o código (rotas, tabelas, filas, configuração...) e ficam fora do núcleo. Os
* plugins oficiais por linguagem (official/<id> do vvpost-plugins) são montados daqui por
* scripts/build-official-extractors.mjs; a suíte os registra todos (test/setup-extractors.ts).
*/
const EXTRACTOR_SOURCES = [
	httpSource,
	tablesSource,
	migrationsSource,
	configSource,
	queuesSource,
	messagingSource,
	jobsSource,
	permissionsSource,
	accessSource,
	databaseSource,
	pathsSource,
	infraSource,
	errorsSource,
	integrationsSource,
	schedulesSource,
	graphqlSource,
	routeAccessSource,
	messageSchemaSource,
	flagsSource,
	kubernetesSource,
	limitsSource,
	observabilitySource,
	statesSource
];

// vvpost-extractor-contratos.ts
const ECOSYSTEM = "contratos";
const MAX = 2e4;
module.exports = { extractors: { [ECOSYSTEM]: { extract(ctx) {
	const config = ctx.config || {};
	const kinds = Array.isArray(config.kinds) && config.kinds.length ? config.kinds : void 0;
	const sources = EXTRACTOR_SOURCES.filter((s) => kinds ? s.kinds.some((k) => kinds.includes(k)) : !s.onDemand);
	const objects = [];
	for (const f of ctx.files) {
		if (ecosystemOf(f.path) !== ECOSYSTEM || !f.text || f.text.includes("\0")) continue;
		for (const s of sources) {
			if (!s.matches(f.path)) continue;
			for (const fact of s.facts(f.path, f.text, config)) {
				if (objects.length >= MAX) break;
				objects.push({
					kind: fact.kind,
					name: fact.name,
					file: fact.file,
					line: fact.line,
					...fact.detail && { detail: fact.detail },
					...fact.attributes && { attributes: fact.attributes },
					...fact.links && { links: fact.links }
				});
			}
		}
	}
	return { objects };
} } } };
