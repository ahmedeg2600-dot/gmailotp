import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Route, Switch, useLocation } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { loginErrorMessage } from "./const";
import { ThemeProvider } from "./contexts/ThemeContext";
import Dashboard from "./pages/Dashboard";
import Docs from "./pages/Docs";
import Home from "./pages/Home";
import Account from "./pages/Account";
import Admin from "./pages/Admin";
import Contact from "./pages/Contact";
import { authClient } from "./lib/auth-client";
import { ArrowRight, Code2, LayoutDashboard, Mail } from "lucide-react";

type Lang = "en" | "zh";

function SiteHeader({ lang, onLang }: { lang: Lang; onLang: (value: Lang) => void }) {
  const [path] = useLocation();
  const { data: session } = authClient.useSession();
  const isAdmin = (session?.user as { role?: string } | undefined)?.role === "admin";
  const text = lang === "en" ? { services: "Services", docs: "API docs", dash: "Dashboard", enter: "Open workspace", account: "Account", contact: "Contact", admin:"Admin" } : { services: "服务目录", docs: "API 文档", dash: "控制台", enter: "打开工作区", account:"账户", contact:"联系我们", admin:"管理" };
  return <header className="site-header"><div className="container header-inner"><a href="/" className="brand"><span className="brand-mark"><Mail size={18}/><i/></span><span>gmailotp</span><small>OTP ROUTING</small></a><nav className="top-nav"><a className={path === "/" ? "nav-link active" : "nav-link"} href="/">{text.services}</a><a className={path === "/docs" ? "nav-link active" : "nav-link"} href="/docs"><Code2 size={14}/>{text.docs}</a><a className={path === "/dashboard" ? "nav-link active" : "nav-link"} href="/dashboard"><LayoutDashboard size={14}/>{text.dash}</a><a className={path === "/account" ? "nav-link active" : "nav-link"} href="/account">{text.account}</a><a className={path === "/contact" ? "nav-link active" : "nav-link"} href="/contact">{text.contact}</a>{isAdmin && <a className={path === "/admin" ? "nav-link active" : "nav-link"} href="/admin">{text.admin}</a>}</nav><div className="header-actions"><div className="language-switch" aria-label="Language"><button className={lang === "en" ? "selected" : ""} onClick={() => onLang("en")}>EN</button><button className={lang === "zh" ? "selected" : ""} onClick={() => onLang("zh")}>中文</button></div><a className="header-cta" href="/dashboard">{text.enter}<ArrowRight size={14}/></a></div></div></header>;
}

function Router({ lang }: { lang: Lang }) {
  return <Switch>
    <Route path="/" component={() => <Home lang={lang}/>}/>
    <Route path="/docs" component={() => <Docs lang={lang}/>}/>
    <Route path="/dashboard" component={() => <Dashboard lang={lang}/>}/>
    <Route path="/account" component={() => <Account lang={lang}/>}/>
    <Route path="/admin" component={() => <Admin lang={lang}/>}/>
    <Route path="/contact" component={() => <Contact lang={lang}/>}/>
    <Route path="/404" component={NotFound}/>
    <Route component={NotFound}/>
  </Switch>;
}

function App() {
  const [lang, setLang] = useState<Lang>(() => typeof window === "undefined" ? "en" : (window.localStorage.getItem("mailbridge-lang") === "zh" ? "zh" : "en"));
  useEffect(() => { window.localStorage.setItem("mailbridge-lang", lang); document.documentElement.lang = lang === "en" ? "en" : "zh-CN"; }, [lang]);
  useEffect(() => { const message = loginErrorMessage(); if (message) toast.error(message); }, []);
  return <ErrorBoundary><ThemeProvider defaultTheme="dark"><TooltipProvider><Toaster/><SiteHeader lang={lang} onLang={setLang}/><Router lang={lang}/></TooltipProvider></ThemeProvider></ErrorBoundary>;
}
export default App;
