// Gerado por scripts/build-official-extractors.mjs do victorverdoodt/vvpost-community (VVPost 0.5.2-beta) a partir de
// packages/core/src/docs/facts (integrations.ts, schedules.ts). Não edite à mão.
// packages/core/src/docs/facts/shared.ts
/** A linha (a partir de 1) de um índice do texto. */
let lastText = "";
let breaks = [];
/** A linha (de 1) de uma posição do texto. */
function lineOf(text, index) {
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
/** Arquivos de código que as fontes embutidas leem. */
/** Os arquivos do .NET, onde os padrões de classe (`class X : BackgroundService`) fazem sentido. */
const DOTNET = /\.(cs|vb|fs)$/i;
const CODE = /\.(cs|fs|vb|ts|tsx|js|jsx|mjs|cjs|py|go|java|kt|kts|rb|php|scala)$/i;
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

// packages/core/src/docs/facts/integrations.ts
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
	matches: (file) => CODE.test(file),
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
				line: lineOf(text, index),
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

// packages/core/src/docs/facts/infra.ts
/** O nome na nuvem de uma fila ou tópico, do corpo do recurso: o código publica e consome por ele. */
function physicalName(body) {
	const m = /^[ \t]*(?:name|queue_name|topic_name)\s*=\s*"([^"$]+)"|^\s*(?:QueueName|TopicName|Name|EventBusName)\s*:\s*['"]?([\w.-]+)['"]?\s*$|"(?:QueueName|TopicName|EventBusName)"\s*:\s*"([\w.-]+)"/m.exec(body);
	return m?.[1] ?? m?.[2] ?? m?.[3];
}
const TF = /\.tf$/i;
const CFN_FILE = /(^|\/)(template|serverless|samtemplate|stack|infra)[\w.-]*\.(ya?ml|json|template)$|\.template$|(^|\/)(cloudformation|cfn|cdk\.out)\/[^/]+\.(ya?ml|json)$|\.cfn\.(ya?ml|json)$/i;
const CFN_MARK = /AWS::|AWSTemplateFormatVersion/;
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
			line: lineOf(text, m.index ?? 0),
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
				line: lineOf(text, Math.max(0, at)),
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
					line: lineOf(text, at),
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
	]
];
/** O papel do recurso no C4 (o que roda código, a porta da API, o banco, o armazenamento, a fila) e o rótulo do serviço. */
function infraRole(type) {
	const hit = ROLES.find(([re]) => re.test(type));
	return hit ? {
		role: hit[1],
		tech: hit[2]
	} : null;
}

// packages/core/src/docs/facts/schedules.ts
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
/** O detalhe do fato: `expr · tz → alvo`. */
const scheduleDetail = (s) => `${s.expr}${s.tz ? ` · ${s.tz}` : ""}${s.target ? ` → ${s.target}` : ""}`;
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
			line: lineOf(text, at + doc.search(/^kind\s*:/m)),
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
			line: lineOf(text, index),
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
	matches: (file) => CODE.test(file) || isInfraFile(file) || K8S.test(file),
	facts(file, text) {
		if (isTerraform(file)) return terraformSchedules(file, text);
		const out = [];
		if (isCloudFormation(file, text)) out.push(...cloudformationSchedules(file, text));
		if (K8S.test(file) && text.includes("CronJob")) out.push(...kubernetesSchedules(file, text));
		if (CODE.test(file)) out.push(...codeSchedules(file, text));
		return out;
	},
	citation: (f) => citeByName("schedule", f.name)
};

// ../../../tmp/vvpost-extractors-JYdL9X/vvpost-extractor-node.ts
const SOURCES = [integrationsSource, schedulesSource];
const FILES = /\.(ts|tsx|js|jsx|mjs|cjs)$/i;
const MAX = 2e4;
module.exports = { extractors: { "node": { extract(ctx) {
	const objects = [];
	for (const f of ctx.files) {
		if (!FILES.test(f.path)) continue;
		for (const s of SOURCES) {
			if (!s.matches(f.path)) continue;
			for (const fact of s.facts(f.path, f.text)) if (objects.length < MAX) objects.push({
				kind: fact.kind,
				name: fact.name,
				file: fact.file,
				line: fact.line,
				...fact.detail && { detail: fact.detail }
			});
		}
	}
	return { objects };
} } } };
