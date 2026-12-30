import { useEffect, useMemo, useState } from "react";
import { Apple, ArrowDownUp, ArrowRight, BadgeCheck, BookOpen, Clock3, Code2, Globe2, Instagram, Mail, MessageCircle, Music2, RefreshCw, Search, Send, ShieldCheck, ShoppingBag, Sparkles, UsersRound } from "lucide-react";

type Lang = "en" | "zh";
type Provider = "server1" | "server2";
type Service = { id: string; name: string; provider: Provider; priceUsd: number | null; stock: number | null; active: boolean };
type Catalog = { services: Service[]; fx: { vndToUsd: number; updatedAt: string } | null };

const text = {
  en: {
    navServices: "Services", navDocs: "API docs", navDashboard: "Dashboard", signIn: "Account",
    overline: "GMAIL OTP ROUTING", title: "One inbox.\nEvery code, clearly routed.", intro: "Browse Gmail OTP services", browse: "Browse services", docs: "Explore API docs", live: "AVAILABLE SERVICES", preview: "PREVIEW · ORDERS OFF", catalog: "Service catalog", catalogTitle: "Find your service", catalogInfo: "Explore available services and final prices.", all: "All services", s1: "Server 1", s2: "Server 2", search: "Search services…", sort: "Apple → Facebook → A–Z", noResults: "No services match your search.", loading: "Loading available services…", unavailable: "Catalog temporarily unavailable. Try refreshing.", source: "Server", price: "Price", perOrder: "per order", stock: "Stock", unknownStock: "Availability checked on order", order: "Manual order", coming: "Orders not enabled", quote: "FX quote", markup: "Final price", updated: "Rate timestamp", oneRefund: "No-code refund: 15 min", twoRefund: "No-code refund: usually within 30 min", note: "Refund windows differ by route. Mailbox access duration is not confirmed here. No order or payment is processed in this preview.", steps: "A simple bridge for your workflow", choose: "Choose a service", chooseText: "Compare available service routes and current USD price.", create: "Create an order", createText: "Manual checkout and API ordering will be enabled after account and payment setup.", retrieve: "Retrieve the code", retrieveText: "The planned OTP link belongs to gmailotp; internal configuration stays private.", devTitle: "A small API. A cleaner integration.", devText: "One planned API surface for service discovery, orders, and gmailotp-hosted OTP retrieval.", footer: "A clear bridge between services and your inbox workflow.", retry: "Refresh catalog", noFx: "USD conversion unavailable", provider1: "", provider2: "", priceUnavailable: "Price unavailable", minStock: "in stock"
  },
  zh: {
    navServices: "服务目录", navDocs: "API 文档", navDashboard: "控制台", signIn: "账户",
    overline: "GMAIL OTP 路由", title: "一个收件箱。\n验证码，清晰可达。", intro: "浏览 Gmail OTP 服务并查看清晰的美元最终价格。", browse: "浏览服务", docs: "查看 API 文档", live: "可用服务", catalog: "服务目录", catalogTitle: "查找所需服务", catalogInfo: "浏览可用服务及最终价格。", all: "全部服务", s1: "服务器 1", s2: "服务器 2", search: "搜索服务…", sort: "Apple → Facebook → A–Z", noResults: "没有符合条件的服务。", loading: "正在加载服务…", unavailable: "目录暂时不可用，请刷新重试。", source: "服务器", price: "价格", perOrder: "每单", stock: "库存", unknownStock: "下单时确认可用性", order: "手动下单", coming: "尚未开放下单", quote: "汇率报价", markup: "最终价格", updated: "汇率时间", oneRefund: "无验证码退款：15 分钟（服务说明）", twoRefund: "无验证码退款：通常 30 分钟内（服务说明）", note: "各服务退款时限不同。此处未确认邮箱可用时长。本预览不会创建订单或处理付款。", steps: "为你的工作流程搭建简单桥接", choose: "选择服务", chooseText: "查看可用服务渠道和当前美元价格。", create: "创建订单", createText: "完成账户与付款设置后，将开放手动和 API 下单。", retrieve: "获取验证码", retrieveText: "计划中的 OTP 链接由 gmailotp 提供；内部配置不会向客户展示。", devTitle: "简洁 API，轻松集成。", devText: "通过统一 API 查询服务、管理订单并从 gmailotp 获取验证码。", footer: "清晰连接服务与收件箱工作流。", retry: "刷新目录", noFx: "美元换算暂不可用", provider1: "", provider2: "", priceUnavailable: "价格暂不可用", minStock: "有库存", preview: "预览 · 暂未开放下单"
  }
} as const;

function serviceIcon(name: string) {
  const key = name.toLowerCase();
  const props = { size: 20, strokeWidth: 2, "aria-hidden": true as const };
  if (key.includes("apple")) return <Apple {...props}/>;
  if (key.includes("facebook")) return <UsersRound {...props}/>;
  if (key.includes("instagram")) return <Instagram {...props}/>;
  if (key.includes("telegram")) return <Send {...props}/>;
  if (key.includes("tiktok")) return <Music2 {...props}/>;
  if (key.includes("whatsapp")) return <MessageCircle {...props}/>;
  if (key.includes("amazon")) return <ShoppingBag {...props}/>;
  if (key.includes("chatgpt") || key.includes("openai")) return <Sparkles {...props}/>;
  return <Globe2 {...props}/>;
}
function iconTone(name: string) {
  const key = name.toLowerCase();
  if (key.includes("apple")) return "tone-apple";
  if (key.includes("facebook")) return "tone-facebook";
  if (key.includes("instagram")) return "tone-instagram";
  if (key.includes("telegram")) return "tone-telegram";
  if (key.includes("tiktok")) return "tone-tiktok";
  return "tone-default";
}
function rank(name: string) {
  const n = name.toLowerCase();
  return n.includes("apple") ? 0 : n.includes("facebook") ? 1 : 2;
}
function money(value: number | null, lang: Lang) {
  return value === null ? (lang === "en" ? "Unavailable" : "暂不可用") : new Intl.NumberFormat(lang === "en" ? "en-US" : "zh-CN", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

export default function Home({ lang }: { lang: Lang }) {
  const t = text[lang];
  const [data, setData] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | Provider>("all");
  const [query, setQuery] = useState("");
  const refresh = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/catalog", { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("catalog request failed");
      setData(await response.json() as Catalog);
    } catch { setData(null); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); const timer = window.setInterval(() => void refresh(), 10 * 60 * 1000); return () => window.clearInterval(timer); }, []);

  const services = useMemo(() => (data?.services ?? []).filter(s => filter === "all" || s.provider === filter).filter(s => s.name.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name) || a.provider.localeCompare(b.provider)), [data, filter, query]);
  const fxDate = data?.fx?.updatedAt ? new Date(data.fx.updatedAt).toLocaleString(lang === "en" ? "en-US" : "zh-CN", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC" : t.noFx;

  return <main>
    <section className="hero-wrap"><div className="hero-grid-lines" aria-hidden="true"/><div className="container hero-content"><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-dot"/>{t.overline}</div><h1>{t.title.split("\n").map((line, i) => <span key={line}>{i === 1 ? <em>{line}</em> : line}<br/></span>)}</h1><p>{t.intro}</p><div className="hero-actions"><a className="btn btn-primary" href="#catalog">{t.browse}<ArrowRight size={16}/></a><a className="btn btn-quiet" href="/docs"><Code2 size={16}/>{t.docs}</a></div><div className="hero-trust"><ShieldCheck size={15}/><span>{t.preview}</span><span className="trust-divider"/><span>{lang === "en" ? "Final price" : "最终价格"}</span></div></div>
      </div></section>

    <section className="catalog-section container" id="catalog"><div className="section-heading"><div><div className="eyebrow subtle">{t.catalog}</div><h2>{t.catalogTitle}</h2><p>{t.catalogInfo}</p></div><button className="btn btn-outline" onClick={() => void refresh()}><RefreshCw size={14}/>{t.retry}</button></div>
      <div className="catalog-toolbar"><div className="filter-tabs"><button className={filter === "all" ? "filter-tab active" : "filter-tab"} onClick={() => setFilter("all")}>{t.all}<span>{data?.services.length ?? 0}</span></button><button className={filter === "server1" ? "filter-tab active" : "filter-tab"} onClick={() => setFilter("server1")}>{t.s1}<span>{data?.services.filter(s => s.provider === "server1").length ?? 0}</span></button><button className={filter === "server2" ? "filter-tab active" : "filter-tab"} onClick={() => setFilter("server2")}>{t.s2}<span>{data?.services.filter(s => s.provider === "server2").length ?? 0}</span></button></div><label className="search-box"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder={t.search}/><kbd>⌘ K</kbd></label></div>
      {loading && !data ? <div className="empty-state"><RefreshCw size={22} className="spin"/><p>{t.loading}</p></div> : !data ? <div className="empty-state"><Search size={22}/><p>{t.unavailable}</p><button className="btn btn-outline" onClick={() => void refresh()}>{t.retry}</button></div> : <div className="service-grid">{services.map(s => <article className="service-card" key={`${s.provider}:${s.id}`}><div className="service-card-top"><span className={`service-logo ${iconTone(s.name)}`} aria-label={`${s.name} service icon`}>{serviceIcon(s.name)}</span><span className={`source-chip ${s.provider === "server2" ? "source-chip-violet" : ""}`}><i/>{s.provider === "server1" ? t.s1 : t.s2}</span></div><div className="service-title-row"><h3>{s.name}</h3><span className="category-tag">Gmail OTP</span></div><div className="service-detail-line"><span>{t.source}</span><strong>{s.provider === "server1" ? t.s1 : t.s2}</strong></div><div className="service-price-row"><div><span>{t.price}</span><strong>{money(s.priceUsd, lang)}</strong><small>{t.perOrder} </small></div><span className="availability"><span className={s.stock === 0 ? "stock-dot off" : "stock-dot"}/>{s.stock === null ? t.unknownStock : `${s.stock.toLocaleString()} ${t.minStock}`}</span></div><div className="refund-line"><Clock3 size={13}/>{s.provider === "server1" ? t.oneRefund : t.twoRefund}</div><button className="btn btn-disabled" disabled><BadgeCheck size={15}/>{t.order} · {t.coming}</button></article>)}</div>}
      {!loading && data && !services.length && <div className="empty-state"><Search size={22}/><p>{t.noResults}</p></div>}
      <div className="notice-card"><span className="notice-symbol"><ShieldCheck size={18}/></span><div><strong>{lang === "en" ? "Clear pricing & service terms" : "清晰价格与服务条款"}</strong><p>{t.note} </p></div><span className="preview-chip">{t.preview}</span></div>
    </section>
    <section className="how-section"><div className="container"><div className="section-heading"><div><div className="eyebrow subtle">{lang === "en" ? "HOW IT WORKS" : "使用流程"}</div><h2>{t.steps}</h2></div></div><div className="steps-grid"><div className="step-card"><span className="step-num">01</span><div className="step-icon"><Sparkles size={19}/></div><h3>{t.choose}</h3><p>{t.chooseText}</p></div><div className="step-connector"/><div className="step-card"><span className="step-num">02</span><div className="step-icon"><Mail size={19}/></div><h3>{t.create}</h3><p>{t.createText}</p></div><div className="step-connector"/><div className="step-card"><span className="step-num">03</span><div className="step-icon"><Code2 size={19}/></div><h3>{t.retrieve}</h3><p>{t.retrieveText}</p></div></div></div></section>
    <section className="api-cta container"><div className="api-cta-mark"><BookOpen size={24}/></div><div><div className="eyebrow">{lang === "en" ? "FOR DEVELOPERS" : "面向开发者"}</div><h2>{t.devTitle}</h2><p>{t.devText}</p></div><a href="/docs" className="btn btn-primary">{t.docs}<ArrowRight size={16}/></a><div className="api-cta-glow"/></section>
    <footer className="site-footer container"><div className="footer-brand"><span className="brand-mark small"><Mail size={16}/></span><strong>gmailotp</strong></div><span>{t.footer}</span><div className="footer-links"><a href="/docs">{t.navDocs}</a><a href="/dashboard">{t.navDashboard}</a></div></footer>
  </main>;
}
