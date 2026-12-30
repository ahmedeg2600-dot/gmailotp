import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import { authClient } from "@/lib/auth-client";
import { useAuth } from "@/_core/hooks/useAuth";

type Lang = "en" | "zh";

type AuthResult = { error?: { message?: string } | null };

export default function Account({ lang }: { lang: Lang }) {
  const zh = lang === "zh";
  const auth = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [identity, setIdentity] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      let result: AuthResult;
      if (mode === "signup") {
        result = await authClient.signUp.email({ name: username.trim(), username: username.trim(), email: email.trim(), password });
      } else {
        const loginId = identity.trim();
        result = loginId.includes("@")
          ? await authClient.signIn.email({ email: loginId, password })
          : await authClient.signIn.username({ username: loginId, password });
      }

      if (result.error) {
        throw new Error(mode === "login"
          ? (zh ? "اسم المستخدم/البريد أو كلمة السر غير صحيحة." : "Invalid username/email or password.")
          : (result.error.message || (zh ? "تعذر إنشاء الحساب." : "Unable to create account.")));
      }
      window.location.assign("/dashboard");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : (zh ? "تعذر إتمام العملية." : "Unable to complete the request."));
    } finally {
      setBusy(false);
    }
  }

  if (auth.loading) {
    return <main className="account-page"><section className="account-card">{zh ? "正在检查账户…" : "Checking account…"}</section></main>;
  }

  if (auth.user) {
    return <main className="account-page"><section className="account-card">
      <div className="eyebrow"><i className="eyebrow-dot"/>{zh ? "已登录账户" : "SIGNED-IN ACCOUNT"}</div>
      <h1>{zh ? "你已经登录" : "You’re already signed in"}</h1>
      <p>{zh ? `当前账户：${auth.user.name}。` : `Signed in as ${auth.user.name}.`}</p>
      <p>{zh ? `账户角色：${auth.user.role === "admin" ? "管理员" : "用户"}。` : `Role: ${auth.user.role === "admin" ? "Administrator" : "User"}.`}</p>
      <div className="hero-actions">
        {auth.user.role === "admin" && <Link className="btn btn-primary" href="/admin">{zh ? "打开管理面板" : "Open admin panel"}</Link>}
        <Link className="btn btn-outline" href="/dashboard">{zh ? "打开控制台" : "Open dashboard"}</Link>
        <button className="btn btn-quiet" onClick={() => auth.logout().then(() => window.location.assign("/account"))}>{zh ? "退出登录" : "Sign out"}</button>
      </div>
    </section></main>;
  }

  return <main className="account-page"><section className="account-card">
    <div className="eyebrow"><i className="eyebrow-dot"/>{zh ? "本地账户" : "LOCAL ACCOUNT"}</div>
    <h1>{mode === "login" ? (zh ? "登录" : "Sign in") : (zh ? "创建账户" : "Create account")}</h1>
    <p>{zh ? "使用用户名或邮箱和密码访问账户。" : "Access your account with your username or email and password."}</p>
    <form onSubmit={submit}>
      {mode === "login" ? <label>{zh ? "用户名或邮箱" : "Username or email"}
        <input required autoComplete="username" value={identity} onChange={event => setIdentity(event.target.value)}/>
      </label> : <>
        <label>{zh ? "用户名" : "Username"}
          <input required autoComplete="username" value={username} onChange={event => setUsername(event.target.value)}/>
        </label>
        <label>{zh ? "电子邮箱" : "Email"}
          <input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)}/>
        </label>
      </>}
      <label>{zh ? "密码" : "Password"}
        <input required minLength={8} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={event => setPassword(event.target.value)}/>
      </label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="btn btn-primary" disabled={busy}>
        {busy ? (zh ? "请稍候…" : "Please wait…") : mode === "login" ? (zh ? "登录" : "Sign in") : (zh ? "注册" : "Create account")}
      </button>
    </form>
    <button className="text-button" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(""); }}>
      {mode === "login" ? (zh ? "没有账户？注册" : "New here? Create an account") : (zh ? "已有账户？登录" : "Already registered? Sign in")}
    </button>
  </section></main>;
}
