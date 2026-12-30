import assert from "node:assert/strict";

const baseUrl = process.env.MANUS_WEBDEV_TEST_BASE_URL;
if (!baseUrl) throw new Error("Missing isolated test base URL");
const origin = "https://8328-ie3qh8ao5ol2uu6apqx0u-772ce7cb.sg1.manus.computer";
let cookies = "";

async function request(path, { method = "GET", body } = {}) {
  const response = await fetch(new URL(path, baseUrl), {
    method,
    headers: {
      origin,
      ...(cookies ? { cookie: cookies } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const setCookies = response.headers.getSetCookie?.() ?? [];
  if (setCookies.length) {
    const pairs = new Map(cookies.split("; ").filter(Boolean).map((item) => item.split(/=(.*)/s, 2)));
    for (const value of setCookies) {
      const pair = value.split(";", 1)[0];
      const [name, ...rest] = pair.split("=");
      if (name) pairs.set(name, rest.join("="));
    }
    cookies = [...pairs].map(([name, value]) => `${name}=${value}`).join("; ");
  }
  const text = await response.text();
  let payload;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = text; }
  return { response, payload };
}

const getTrpc = async (path) => request(`/api/trpc/${path}?input=${encodeURIComponent(JSON.stringify({ json: null }))}`);
const mutateTrpc = async (path, input) => request(`/api/trpc/${path}`, { method: "POST", body: { json: input } });
const suffix = `${Date.now().toString(36).slice(-6)}${Math.random().toString(36).slice(2, 8)}`;
const username = `tester${suffix}`;
const email = `${username}@example.invalid`;
const password = "Temporary-Only-Test-Password-2026!";

const signUp = await request("/api/auth/sign-up/email", {
  method: "POST",
  body: { name: username, username, email, password },
});
assert.equal(signUp.response.status, 200, `signup status ${signUp.response.status}; response ${JSON.stringify(signUp.payload)}`);
assert.ok(cookies.length > 0, "signup should establish Better Auth session cookie");

const userSummary = await getTrpc("auth.me");
assert.equal(userSummary.response.status, 200);
const user = userSummary.payload?.result?.data?.json;
assert.equal(user?.role, "user", "registration must not grant admin role");
assert.ok(user?.id, "signup should return a local account identity");

const status = await getTrpc("admin.bootstrapStatus");
assert.equal(status.response.status, 200);
assert.equal(status.payload?.result?.data?.json?.available, true);
assert.equal((await getTrpc("admin.summary")).response.status, 403, "regular accounts must not access admin summary");

const userSignOut = await request("/api/auth/sign-out", { method: "POST" });
assert.equal(userSignOut.response.status, 200, "local account should sign out");
cookies = "";
const userSignIn = await request("/api/auth/sign-in/username", { method: "POST", body: { username, password } });
assert.equal(userSignIn.response.status, 200, `regular username sign-in status ${userSignIn.response.status}; response ${JSON.stringify(userSignIn.payload)}`);
assert.equal((await getTrpc("auth.me")).payload?.result?.data?.json?.role, "user");
assert.equal((await getTrpc("admin.summary")).response.status, 403, "sign-in must not grant admin access");

const bootstrap = await mutateTrpc("admin.bootstrap", { token: process.env.GMAILOTP_ADMIN_BOOTSTRAP_TOKEN });
assert.equal(bootstrap.response.status, 200, `bootstrap status ${bootstrap.response.status}; response ${JSON.stringify(bootstrap.payload)}`);
assert.equal(bootstrap.payload?.result?.data?.json?.success, true);
const adminUser = (await getTrpc("auth.me")).payload?.result?.data?.json;
assert.equal(adminUser?.role, "admin");
const adminId = adminUser?.id;
assert.ok(adminId, "bootstrap should preserve the local account identity");
const adminSummary = await getTrpc("admin.summary");
assert.equal(adminSummary.response.status, 200);
const summary = adminSummary.payload?.result?.data?.json;
assert.equal(summary?.accounts?.length, 1);
assert.equal(summary.accounts[0].username, username);
assert.equal("password" in summary.accounts[0], false);
assert.equal("checkoutUrl" in (summary.topups?.[0] ?? {}), false);

const adminSignOut = await request("/api/auth/sign-out", { method: "POST" });
assert.equal(adminSignOut.response.status, 200, "administrator should sign out");
cookies = "";
const adminEmailSignIn = await request("/api/auth/sign-in/email", { method: "POST", body: { email, password } });
assert.equal(adminEmailSignIn.response.status, 200, `administrator email sign-in status ${adminEmailSignIn.response.status}; response ${JSON.stringify(adminEmailSignIn.payload)}`);
assert.equal((await getTrpc("auth.me")).payload?.result?.data?.json?.role, "admin");
assert.equal((await getTrpc("admin.summary")).response.status, 200, "administrator should retain access after email sign-in");

const selfDelete = await mutateTrpc("admin.deleteAccount", { userId: adminId });
assert.notEqual(selfDelete.response.status, 200, "administrator must not delete their own account");
assert.equal((await getTrpc("auth.me")).payload?.result?.data?.json?.role, "admin", "blocked self-delete must leave the administrator intact");

const deletedUsername = `remove${suffix}`;
const deletedEmail = `${deletedUsername}@example.invalid`;
const regularSignUp = await request("/api/auth/sign-up/email", {
  method: "POST",
  body: { name: deletedUsername, username: deletedUsername, email: deletedEmail, password },
});
assert.equal(regularSignUp.response.status, 200, `second account signup status ${regularSignUp.response.status}; response ${JSON.stringify(regularSignUp.payload)}`);
const deletedUser = (await getTrpc("auth.me")).payload?.result?.data?.json;
assert.equal(deletedUser?.role, "user");
const regularSignOut = await request("/api/auth/sign-out", { method: "POST" });
assert.equal(regularSignOut.response.status, 200);
cookies = "";
const adminSignInAgain = await request("/api/auth/sign-in/username", { method: "POST", body: { username, password } });
assert.equal(adminSignInAgain.response.status, 200);

const deleteResult = await mutateTrpc("admin.deleteAccount", { userId: deletedUser.id });
assert.equal(deleteResult.response.status, 200, `admin delete status ${deleteResult.response.status}; response ${JSON.stringify(deleteResult.payload)}`);
assert.equal(deleteResult.payload?.result?.data?.json?.success, true);
const summaryAfterDelete = (await getTrpc("admin.summary")).payload?.result?.data?.json;
assert.ok(!summaryAfterDelete.accounts.some((account) => account.id === deletedUser.id), "deleted account must be absent from the admin account list");
const deletedUserLogin = await request("/api/auth/sign-in/email", { method: "POST", body: { email: deletedEmail, password } });
assert.notEqual(deletedUserLogin.response.status, 200, "deleted account must no longer be able to sign in");

const replay = await mutateTrpc("admin.bootstrap", { token: process.env.GMAILOTP_ADMIN_BOOTSTRAP_TOKEN });
assert.notEqual(replay.response.status, 200, "bootstrap token must not be reusable");
console.log("isolated Better Auth username/email sign-in, role isolation, one-time bootstrap, admin summary, protected self-delete, and regular-account deletion passed");
