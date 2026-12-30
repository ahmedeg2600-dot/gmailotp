import { ArrowLeft, ArrowRight, BookOpen, Code2, Copy, ShieldCheck } from "lucide-react";
import { useState } from "react";

type Lang = "en" | "zh";

const text = {
  en: {
    over: "DEVELOPER CENTER", title: "One API for both service servers.", intro: "Use one stable endpoint to read the normalized Gmail OTP catalog from Server 1 and Server 2. This page documents the API that is available now, not future order or payment features.", status: "LIVE · CATALOG API", back: "Back to services", onPage: "ON THIS PAGE", quick: "Quick start", auth: "Authentication", services: "Services", response: "Response", errors: "Errors", future: "Not enabled yet", copied: "Copied", copy: "Copy", baseText: "Replace YOUR_HOST with the deployed site host. The local preview uses the same path on its own host.", authText: "The catalog endpoint is public and does not require an API key. Do not put provider credentials, database credentials, or private tokens in browser code.", servicesText: "Returns all customer-safe services collected from both upstream servers. Provider identities and upstream URLs are intentionally not exposed; use the generic server field to distinguish the route.", filterText: "Use provider=server1 or provider=server2 to request only one server. Omit it to receive both.", responseText: "The response contains opaque public IDs, sanitized names, generic server labels, final USD prices, stock when supplied, active status, and the FX quote when available.", errorsText: "A temporary upstream failure returns 502. An invalid provider filter returns 400. Retry 502 responses with backoff; do not treat an unavailable catalog as an empty catalog.", futureText: "Orders, OTP retrieval, wallet changes, checkout, API-key issuance, and payment settlement are not enabled. The current API is read-only catalog discovery.", cta: "Browse services", guide: "Customer-facing data only; never rely on source URLs or internal IDs." 
  },
  zh: {
    over: "开发者中心", title: "一个 API 连接两个服务服务器。", intro: "使用一个稳定端点读取 Server 1 和 Server 2 的标准化 Gmail OTP 服务目录。本页只记录当前可用 API，不虚构未来的下单或支付功能。", status: "已上线 · 目录 API", back: "返回服务目录", onPage: "本页内容", quick: "快速开始", auth: "身份验证", services: "服务目录", response: "响应格式", errors: "错误处理", future: "尚未启用", copied: "已复制", copy: "复制", baseText: "将 YOUR_HOST 替换为部署后的网站域名。本地预览使用同一路径。", authText: "目录端点是公开的，不需要 API 密钥。不要把供应商凭据、数据库凭据或私密令牌放进浏览器代码。", servicesText: "返回来自两个上游服务器、经过安全清理的服务。不会暴露供应商身份或上游 URL；使用通用 server 字段区分路线。", filterText: "使用 provider=server1 或 provider=server2 只请求一个服务器；省略参数则返回两个服务器。", responseText: "响应包含不透明的公开 ID、清理后的名称、通用服务器标签、最终美元价格、可用库存以及可用时的汇率报价。", errorsText: "上游临时失败返回 502；无效的 provider 返回 400。对 502 使用退避重试，不要把暂时不可用当成空目录。", futureText: "下单、验证码读取、钱包变更、结账、API 密钥签发和支付结算尚未启用。当前 API 只读，用于查询服务目录。", cta: "浏览服务", guide: "只包含面向客户的数据；不要依赖来源 URL 或内部 ID。"
  }
};

function CodeBlock({ code, label, copyLabel }: { code: string; label: string; copyLabel: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return <div className="code-block"><div className="code-head"><span>{label}</span><button onClick={copy}><Copy size={13}/>{copied ? copyLabel : "Copy"}</button></div><pre><code>{code}</code></pre></div>;
}

export default function Docs({ lang }: { lang: Lang }) {
  const t = text[lang];
  const base = "https://YOUR_HOST";
  const curl = `curl -sS '${base}/api/v1/services' \\\n  -H 'Accept: application/json'`;
  const filteredCurl = `curl -sS '${base}/api/v1/services?provider=server2' \\\n  -H 'Accept: application/json'`;
  const javascript = `const response = await fetch('${base}/api/v1/services');\nif (!response.ok) throw new Error(\`gmailotp API failed: \${response.status}\`);\nconst catalog = await response.json();\nfor (const service of catalog.services) {\n  console.log(service.provider, service.name, service.priceUsd);\n}`;
  const python = `import requests\n\nresponse = requests.get('${base}/api/v1/services', timeout=20)\nresponse.raise_for_status()\ncatalog = response.json()\nfor service in catalog['services']:\n    print(service['provider'], service['name'], service['priceUsd'])`;
  const sample = `{
  "services": [
    {
      "id": "svc_opaque_public_id",
      "name": "Apple",
      "provider": "server1",
      "priceUsd": 0.12,
      "stock": null,
      "active": true
    }
  ],
  "fx": {
    "vndToUsd": 0.000039,
    "updatedAt": "provider timestamp"
  }
}`;
  return <main className="docs-page container">
    <div className="docs-back"><a href="/"><ArrowLeft size={15}/>{t.back}</a><span><BookOpen size={14}/> v1 · {t.status}</span></div>
    <div className="docs-hero"><div className="eyebrow"><Code2 size={14}/>{t.over}</div><h1>{t.title}</h1><p>{t.intro}</p><div className="draft-banner"><span><ShieldCheck size={15}/></span><div><strong>{t.status}</strong><small>{t.baseText}</small></div></div></div>
    <div className="docs-layout"><aside className="docs-sidebar"><strong>{t.onPage}</strong><a href="#quickstart">{t.quick}</a><a href="#auth">{t.auth}</a><a href="#services">{t.services}</a><a href="#response">{t.response}</a><a href="#errors">{t.errors}</a><a href="#future">{t.future}</a></aside>
      <div className="docs-content">
        <section id="quickstart" className="docs-section"><div className="section-kicker">01 / {t.quick}</div><h2>{lang === "en" ? "Read the catalog" : "读取服务目录"}</h2><p>{t.baseText}</p><CodeBlock label="CURL · ALL SERVERS" code={curl} copyLabel={t.copied}/><CodeBlock label="CURL · SERVER 2 ONLY" code={filteredCurl} copyLabel={t.copied}/></section>
        <section id="auth" className="docs-section"><div className="section-kicker">02 / {t.auth}</div><h2>{lang === "en" ? "Public read access" : "公开只读访问"}</h2><p>{t.authText}</p><CodeBlock label="HTTP" code="Accept: application/json" copyLabel={t.copied}/><div className="inline-note"><ShieldCheck size={16}/>{t.guide}</div></section>
        <section id="services" className="docs-section"><div className="section-kicker">03 / {t.services}</div><h2>GET /api/v1/services</h2><div className="endpoint-row"><span className="method get">GET</span><code>/api/v1/services</code><span className="endpoint-state">LIVE</span></div><p>{t.servicesText}</p><p>{t.filterText}</p><div className="endpoint-row"><span className="method get">GET</span><code>/api/v1/services?provider=server1|server2</code><span className="endpoint-state">OPTIONAL FILTER</span></div></section>
        <section id="response" className="docs-section"><div className="section-kicker">04 / {t.response}</div><h2>{lang === "en" ? "Stable JSON shape" : "稳定的 JSON 格式"}</h2><p>{t.responseText}</p><CodeBlock label="JSON · EXAMPLE" code={sample} copyLabel={t.copied}/><CodeBlock label="JAVASCRIPT" code={javascript} copyLabel={t.copied}/><CodeBlock label="PYTHON" code={python} copyLabel={t.copied}/></section>
        <section id="errors" className="docs-section"><div className="section-kicker">05 / {t.errors}</div><h2>{lang === "en" ? "Errors and retry behavior" : "错误与重试"}</h2><p>{t.errorsText}</p><CodeBlock label="ERROR · 400" code='{ "error": "invalid_provider", "message": "provider must be server1 or server2" }' copyLabel={t.copied}/><CodeBlock label="ERROR · 502" code='{ "error": "catalog_unavailable" }' copyLabel={t.copied}/></section>
        <section id="future" className="docs-section"><div className="section-kicker">06 / {t.future}</div><h2>{lang === "en" ? "Scope and safety" : "范围与安全"}</h2><p>{t.futureText}</p><div className="inline-note"><ShieldCheck size={16}/>{t.guide}</div></section>
        <a href="/" className="btn btn-primary docs-cta">{t.cta}<ArrowRight size={16}/></a>
      </div>
    </div>
  </main>;
}
