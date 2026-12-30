import { useState } from "react";
import { Link } from "wouter";
import { Trash2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";

type Lang = "en" | "zh";
type Summary = {
  accounts: { id: string; username: string | null; email: string; createdAt: Date; role: string }[];
  wallets: { id: number; userId: string; currency: string; createdAt: Date }[];
  topups: { id: number; walletId: number; expectedUsd: string; creditedUsd: string | null; status: string; createdAt: Date; settledAt: Date | null }[];
  ledger: { id: number; walletId: number; topupId: number | null; amountUsd: string; entryType: string; createdAt: Date }[];
  discounts: { userId: string; percent: string }[];
  messages: { id: number; userId: string | null; username: string; problem: string; createdAt: Date }[];
};

export default function Admin({ lang }: { lang: Lang }) {
  const zh = lang === "zh";
  const auth = useAuth();
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [deleteMessage, setDeleteMessage] = useState("");
  const [discountValues, setDiscountValues] = useState<Record<string, string>>({});
  const [discountMessage, setDiscountMessage] = useState("");
  const summary = trpc.admin.summary.useQuery(undefined, { enabled: auth.user?.role === "admin", retry: false });
  const status = trpc.admin.bootstrapStatus.useQuery(undefined, { enabled: !!auth.user && auth.user.role !== "admin", retry: false });
  const bootstrapMutation = trpc.admin.bootstrap.useMutation();
  const deleteMutation = trpc.admin.deleteAccount.useMutation();
  const discountMutation = trpc.admin.setDiscount.useMutation();
  const removeDiscountMutation = trpc.admin.removeDiscount.useMutation();

  async function saveDiscount(userId: string) {
    const percent = Number(discountValues[userId]);
    if (!Number.isFinite(percent) || percent <= 0 || percent > 99.99) {
      setDiscountMessage(zh ? "请输入 0.01 至 99.99 之间的折扣百分比。" : "Enter a discount percentage from 0.01 to 99.99."); return;
    }
    try { await discountMutation.mutateAsync({ userId, percent }); setDiscountMessage(zh ? "预览折扣已保存。" : "Preview discount saved."); await summary.refetch(); }
    catch { setDiscountMessage(zh ? "保存折扣失败。" : "Unable to save discount."); }
  }

  async function removeDiscount(userId: string) {
    try { await removeDiscountMutation.mutateAsync({ userId }); setDiscountMessage(zh ? "折扣已移除。" : "Discount removed."); await summary.refetch(); }
    catch { setDiscountMessage(zh ? "移除折扣失败。" : "Unable to remove discount."); }
  }

  async function bootstrap(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await bootstrapMutation.mutateAsync({ token });
      setToken("");
      setMessage(zh ? "管理员已创建。" : "Administrator created.");
      await auth.refresh();
      await status.refetch();
      await summary.refetch();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Bootstrap failed");
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount(account: Summary["accounts"][number]) {
    const label = account.username || account.email;
    const confirmed = window.confirm(zh
      ? `确定永久删除账户 ${label} 吗？此操作无法撤销，且有账本/充值记录的账户不能删除。`
      : `Permanently delete ${label}? This cannot be undone. Accounts with top-up or ledger history cannot be deleted.`);
    if (!confirmed) return;

    setDeleteMessage("");
    try {
      await deleteMutation.mutateAsync({ userId: account.id });
      setDeleteMessage(zh ? `已永久删除账户 ${label}。` : `Account ${label} was permanently deleted.`);
      await summary.refetch();
    } catch (cause) {
      setDeleteMessage(cause instanceof Error ? cause.message : (zh ? "删除失败；没有完成账户删除。" : "Deletion failed; the account was not deleted."));
    }
  }

  if (auth.loading) return <main className="account-page"><section className="account-card">{zh ? "正在加载…" : "Loading…"}</section></main>;

  if (!auth.user) return <main className="account-page"><section className="account-card">
    <h1>{zh ? "管理面板" : "Admin panel"}</h1>
    <p>{zh ? "请先登录账户。" : "Sign in to your local account to continue."}</p>
    <Link className="btn btn-primary" href="/account">{zh ? "前往登录" : "Sign in"}</Link>
  </section></main>;

  if (auth.user.role !== "admin") return <main className="account-page"><section className="account-card">
    <h1>{zh ? "管理面板" : "Admin panel"}</h1>
    <p>{zh ? "当前账户不是管理员。" : "This account is not an administrator."}</p>
    {status.data?.available && <>
      <p>{zh ? "尚无管理员。使用一次性引导密钥创建首位管理员。" : "No administrator exists. Use the one-time bootstrap token to create the first administrator."}</p>
      <form onSubmit={bootstrap}>
        <label>{zh ? "一次性引导密钥" : "One-time bootstrap token"}
          <input required type="password" autoComplete="off" value={token} onChange={event => setToken(event.target.value)}/>
        </label>
        <button className="btn btn-primary" disabled={busy}>{zh ? "创建管理员" : "Create administrator"}</button>
      </form>
    </>}
    {message && <p role="status">{message}</p>}
    <Link href="/account" className="small-link">{zh ? "切换账户" : "Switch account"}</Link>
  </section></main>;

  const data = summary.data as Summary | undefined;
  return <main className="account-admin"><div className="admin-content">
    <div className="dashboard-heading">
      <div>
        <div className="eyebrow"><i className="eyebrow-dot"/>{zh ? "管理" : "ADMINISTRATION"}</div>
        <h1>{zh ? "管理面板" : "Admin panel"}</h1>
        <p>{zh ? "账户、钱包与账本概览" : "Account, wallet, and ledger overview"}</p>
      </div>
      <button className="btn btn-outline" onClick={() => auth.logout().then(() => window.location.assign("/account"))}>{zh ? "退出登录" : "Sign out"}</button>
    </div>
    <nav className="admin-tabs">
      <a href="#accounts">{zh ? "账户" : "Accounts"}</a>
      <a href="#messages">{zh ? "联系消息" : "Contact messages"}</a>
      <a href="#wallets">{zh ? "钱包" : "Wallets"}</a>
      <a href="#ledger">{zh ? "账本" : "Ledger"}</a>
    </nav>
    {summary.isLoading ? <p>{zh ? "正在加载…" : "Loading…"}</p> : summary.error ? <p role="alert">{zh ? "无法加载管理数据。" : "Unable to load admin data."}</p> : data && <>
      <section id="accounts" className="admin-section">
        <h2>{zh ? "账户" : "Accounts"} ({data.accounts.length})</h2>
        <p>{zh ? "只能删除普通账户；已有充值或账本记录的账户及管理员账户受保护。" : "Only regular accounts can be deleted. Accounts with top-up/ledger history and administrator accounts are protected."}</p>
        <p>{zh ? "每个普通账户可设置一个预览折扣；结账功能启用前不构成承诺。" : "One preview discount per regular account; non-binding until checkout exists."}</p>
        {deleteMessage && <p role="status">{deleteMessage}</p>}
        {discountMessage && <p role="status">{discountMessage}</p>}
        <div className="admin-table-wrap"><table><thead><tr>
          <th>ID</th><th>{zh ? "用户名" : "Username"}</th><th>Email</th><th>{zh ? "角色" : "Role"}</th><th>{zh ? "创建时间" : "Created"}</th><th>{zh ? "折扣 %" : "Discount %"}</th><th>{zh ? "操作" : "Action"}</th>
        </tr></thead><tbody>{data.accounts.map(account => <tr key={account.id}>
          <td>{account.id}</td><td>{account.username || "—"}</td><td>{account.email}</td><td>{account.role}</td><td>{new Date(account.createdAt).toLocaleString()}</td>
          <td>{account.role === "user" ? <><input aria-label={zh ? "折扣百分比" : "Discount percentage"} type="number" min="0.01" max="99.99" step="0.01" value={discountValues[account.id] ?? data.discounts.find(d => d.userId === account.id)?.percent ?? ""} onChange={e => setDiscountValues(values => ({ ...values, [account.id]: e.target.value }))}/><button className="btn btn-outline" disabled={discountMutation.isPending} onClick={() => void saveDiscount(account.id)}>{zh ? "保存" : "Set / update"}</button>{data.discounts.some(d => d.userId === account.id) && <button className="btn btn-outline" disabled={removeDiscountMutation.isPending} onClick={() => void removeDiscount(account.id)}>{zh ? "移除" : "Remove"}</button>}</> : "—"}</td>
          <td>{account.role === "user" && account.id !== auth.user?.id && <button className="btn btn-outline" disabled={deleteMutation.isPending} onClick={() => void deleteAccount(account)} aria-label={zh ? `删除账户 ${account.username || account.email}` : `Delete account ${account.username || account.email}`}><Trash2 size={14}/>{zh ? "永久删除" : "Delete account"}</button>}</td>
        </tr>)}</tbody></table></div>
      </section>
      <section id="messages" className="admin-section">
        <h2>{zh ? "联系消息" : "Contact messages"} ({data.messages.length})</h2>
        {!data.messages.length ? <p>{zh ? "暂无消息。" : "No messages."}</p> : <div className="admin-table-wrap"><table><thead><tr><th>{zh ? "用户名" : "Username"}</th><th>{zh ? "问题" : "Problem"}</th><th>{zh ? "提交时间" : "Submitted"}</th></tr></thead><tbody>{data.messages.map(item => <tr key={item.id}><td>{item.username}</td><td style={{ whiteSpace: "pre-wrap", minWidth: 280 }}>{item.problem}</td><td>{new Date(item.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div>}
      </section>
      <section id="wallets" className="admin-section">
        <h2>{zh ? "钱包" : "Wallets"} ({data.wallets.length})</h2>
        <div className="admin-table-wrap"><table><thead><tr><th>ID</th><th>{zh ? "用户" : "User"}</th><th>{zh ? "币种" : "Currency"}</th><th>{zh ? "创建时间" : "Created"}</th></tr></thead><tbody>
          {data.wallets.map(wallet => <tr key={wallet.id}><td>{wallet.id}</td><td>{wallet.userId}</td><td>{wallet.currency}</td><td>{new Date(wallet.createdAt).toLocaleString()}</td></tr>)}
        </tbody></table></div>
      </section>
      <section id="ledger" className="admin-section">
        <h2>{zh ? "充值" : "Top-ups"} ({data.topups.length})</h2>
        <div className="admin-table-wrap"><table><thead><tr><th>ID</th><th>{zh ? "钱包" : "Wallet"}</th><th>{zh ? "金额" : "Amount USD"}</th><th>{zh ? "状态" : "Status"}</th><th>{zh ? "创建时间" : "Created"}</th></tr></thead><tbody>
          {data.topups.map(topup => <tr key={topup.id}><td>{topup.id}</td><td>{topup.walletId}</td><td>{topup.creditedUsd || topup.expectedUsd}</td><td>{topup.status}</td><td>{new Date(topup.createdAt).toLocaleString()}</td></tr>)}
        </tbody></table></div>
        <h2>{zh ? "账本条目" : "Ledger entries"} ({data.ledger.length})</h2>
        <div className="admin-table-wrap"><table><thead><tr><th>ID</th><th>{zh ? "钱包" : "Wallet"}</th><th>{zh ? "充值 ID" : "Top-up ID"}</th><th>{zh ? "金额" : "Amount USD"}</th><th>{zh ? "类型" : "Type"}</th><th>{zh ? "创建时间" : "Created"}</th></tr></thead><tbody>
          {data.ledger.map(entry => <tr key={entry.id}><td>{entry.id}</td><td>{entry.walletId}</td><td>{entry.topupId ?? "—"}</td><td>{entry.amountUsd}</td><td>{entry.entryType}</td><td>{new Date(entry.createdAt).toLocaleString()}</td></tr>)}
        </tbody></table></div>
      </section>
    </>}
  </div></main>;
}
