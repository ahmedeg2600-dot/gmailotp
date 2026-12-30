import { useState, type FormEvent } from "react";
import { trpc } from "@/lib/trpc";

type Lang = "en" | "zh";

export default function Contact({ lang }: { lang: Lang }) {
  const zh = lang === "zh";
  const [username, setUsername] = useState("");
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const submitMutation = trpc.contact.submit.useMutation();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    try {
      await submitMutation.mutateAsync({ username: username.trim(), problem: problem.trim() });
      setNotice(zh ? "已提交。" : "Message submitted.");
      setUsername(""); setProblem("");
    } catch { setNotice(zh ? "提交失败，请稍后重试。" : "Submission failed. Please try again later."); }
  }
  return <main className="account-page"><section className="account-card">
    <div className="eyebrow"><i className="eyebrow-dot"/>{zh ? "联系我们" : "CONTACT"}</div>
    <h1>{zh ? "描述你遇到的问题" : "Tell us about the problem"}</h1>
    <p>{zh ? "请填写用户名和问题说明。" : "Please provide your username and a description of the problem."}</p>
    <form onSubmit={submit}>
      <label>{zh ? "用户名" : "Username"}<input required maxLength={64} value={username} onChange={e => setUsername(e.target.value)}/></label>
      <label>{zh ? "问题" : "Problem"}<textarea required maxLength={5000} rows={7} value={problem} onChange={e => setProblem(e.target.value)}/></label>
      <button className="btn btn-primary" disabled={submitMutation.isPending}>{submitMutation.isPending ? (zh ? "提交中…" : "Submitting…") : (zh ? "提交" : "Submit")}</button>
      {notice && <p role="status">{notice}</p>}
    </form>
  </section></main>;
}
