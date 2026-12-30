import assert from "node:assert/strict";

const baseUrl = process.env.MANUS_WEBDEV_TEST_BASE_URL;
if (!baseUrl) throw new Error("Missing isolated test base URL");
const origin = "https://8328-ie3qh8ao5ol2uu6apqx0u-772ce7cb.sg1.manus.computer";

function session() {
  let cookies = "";
  return {
    async request(path, { method = "GET", body } = {}) {
      const response = await fetch(new URL(path, baseUrl), {
        method,
        headers: { origin, ...(cookies ? { cookie: cookies } : {}), ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "manual",
      });
      const setCookies = response.headers.getSetCookie?.() ?? [];
      if (setCookies.length) {
        const pairs = new Map(cookies.split("; ").filter(Boolean).map(item => item.split(/=(.*)/s, 2)));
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
    },
    clear() { cookies = ""; },
  };
}

const getTrpc = async (client, path) => client.request(`/api/trpc/${path}?input=${encodeURIComponent(JSON.stringify({ json: null }))}`);
const mutateTrpc = async (client, path, input) => client.request(`/api/trpc/${path}`, { method: "POST", body: { json: input } });
const suffix = `${Date.now().toString(36).slice(-6)}${Math.random().toString(36).slice(2, 8)}`;
const password = "Temporary-Only-Test-Password-2026!";
const adminName = `admin${suffix}`;
const userName = `user${suffix}`;
const admin = session();
const user = session();

const signUp = async (client, username) => {
  const result = await client.request("/api/auth/sign-up/email", { method: "POST", body: { name: username, username, email: `${username}@example.invalid`, password } });
  assert.equal(result.response.status, 200, `signup failed: ${JSON.stringify(result.payload)}`);
  return (await getTrpc(client, "auth.me")).payload?.result?.data?.json;
};

const adminIdentity = await signUp(admin, adminName);
assert.equal(adminIdentity?.role, "user");
const bootstrap = await mutateTrpc(admin, "admin.bootstrap", { token: process.env.GMAILOTP_ADMIN_BOOTSTRAP_TOKEN });
assert.equal(bootstrap.response.status, 200, `bootstrap failed: ${JSON.stringify(bootstrap.payload)}`);
assert.equal((await getTrpc(admin, "auth.me")).payload?.result?.data?.json?.role, "admin");

const userIdentity = await signUp(user, userName);
assert.equal(userIdentity?.role, "user");
const userMessage = await mutateTrpc(user, "contact.submit", { username: userName, problem: "Isolated test problem; do not reply by email." });
assert.equal(userMessage.response.status, 200);
const regularSummary = await getTrpc(user, "admin.summary");
assert.equal(regularSummary.response.status, 403, "regular users must not read Contact messages");

const adminSummary = await getTrpc(admin, "admin.summary");
assert.equal(adminSummary.response.status, 200);
const messages = adminSummary.payload?.result?.data?.json?.messages ?? [];
const message = messages.find(item => item.username === userName);
assert.ok(message, "admin should see the submitted Contact message");
assert.equal("email" in message, false);
assert.equal("reply" in message, false);
assert.equal("automaticReply" in message, false);

const publicCatalog = await (await fetch(new URL("/api/v1/services", baseUrl))).json();
assert.ok(publicCatalog.services.length > 0);
assert.ok(publicCatalog.services.some(item => item.provider === "server1"));
assert.ok(publicCatalog.services.some(item => item.provider === "server2"));
assert.ok(publicCatalog.services.every(item => !("upstreamPrice" in item) && !("upstreamCurrency" in item)));
const server2Only = await (await fetch(new URL("/api/v1/services?provider=server2", baseUrl))).json();
assert.ok(server2Only.services.length > 0);
assert.ok(server2Only.services.every(item => item.provider === "server2"));
const invalidFilter = await fetch(new URL("/api/v1/services?provider=private", baseUrl));
assert.equal(invalidFilter.status, 400);

const reference = publicCatalog.services.find(item => typeof item.priceUsd === "number");
assert.ok(reference, "catalog should contain at least one priced service");
const setDiscount = await mutateTrpc(admin, "admin.setDiscount", { userId: userIdentity.id, percent: 20 });
assert.equal(setDiscount.response.status, 200);
user.clear();
const userSignIn = await user.request("/api/auth/sign-in/email", { method: "POST", body: { email: `${userName}@example.invalid`, password } });
assert.equal(userSignIn.response.status, 200);
const personalized20 = await getTrpc(user, "catalog.personalized");
assert.equal(personalized20.response.status, 200);
assert.equal(personalized20.payload?.result?.data?.json?.discountPercent, 20);
const discounted20 = personalized20.payload.result.data.json.services.find(item => item.id === reference.id);
assert.equal(discounted20.priceUsd, Math.round(reference.priceUsd * 0.8 * 100) / 100);
assert.equal(personalized20.response.headers.get("cache-control"), "private, no-store");

const updateDiscount = await mutateTrpc(admin, "admin.setDiscount", { userId: userIdentity.id, percent: 35 });
assert.equal(updateDiscount.response.status, 200);
const personalized35 = await getTrpc(user, "catalog.personalized");
assert.equal(personalized35.payload?.result?.data?.json?.discountPercent, 35);

const removeDiscount = await mutateTrpc(admin, "admin.removeDiscount", { userId: userIdentity.id });
assert.equal(removeDiscount.response.status, 200);
const personalizedRemoved = await getTrpc(user, "catalog.personalized");
assert.equal(personalizedRemoved.payload?.result?.data?.json?.discountPercent, 0);
const restored = personalizedRemoved.payload.result.data.json.services.find(item => item.id === reference.id);
assert.equal(restored.priceUsd, reference.priceUsd, "removing a discount restores the public preview price");

console.log("isolated Contact privacy, no-email/no-auto-reply shape, both-server catalog API, provider filtering, discount set/update/remove, private pricing cache, and public catalog isolation passed");
