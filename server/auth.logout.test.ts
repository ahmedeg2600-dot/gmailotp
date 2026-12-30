import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function createContext(user: NonNullable<TrpcContext["user"]>): TrpcContext {
  return {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

describe("local-auth account boundary", () => {
  const user = {
    id: "local-user-1",
    role: "user",
    name: "Sample User",
    email: "sample@example.invalid",
  };

  it("returns only the local account identity through auth.me", async () => {
    const result = await appRouter.createCaller(createContext(user)).auth.me();
    expect(result).toEqual(user);
    expect(result && "openId" in result).toBe(false);
    expect(result && "teamRole" in result).toBe(false);
  });

  it("rejects a regular local account from the admin summary", async () => {
    const caller = appRouter.createCaller(createContext(user));
    await expect(caller.admin.summary()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
