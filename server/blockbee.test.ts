import { describe, expect, it } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { isEligibleBscUsdtSettlement, parseBlockBeeForm, verifyBlockBeePostSignature } from "./blockbee";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 1024 });
const publicPem = publicKey.export({ type: "spki", format: "pem" }).toString();
const signBody = (body: Buffer) => sign("RSA-SHA256", body, privateKey).toString("base64");

describe("BlockBee webhook safety helpers", () => {
  it("verifies a signature over the exact raw bytes and rejects modified bytes", () => {
    const body = Buffer.from("payment_id=p-1&is_paid=1&status=done", "utf8");
    expect(verifyBlockBeePostSignature(body, signBody(body), publicPem)).toBe(true);
    expect(verifyBlockBeePostSignature(Buffer.from(body.toString() + " "), signBody(body), publicPem)).toBe(false);
    expect(verifyBlockBeePostSignature(body, undefined, publicPem)).toBe(false);
    expect(verifyBlockBeePostSignature(body, signBody(body), undefined)).toBe(false);
  });

  it("accepts only completed BSC USDT events with positive fiat amount, txid, and payment id", () => {
    const event = { payment_id: "p-1", is_paid: "1", status: "done", paid_coin: "bep20_usdt", paid_amount_fiat: "10.00", txid: "0xabc" };
    expect(isEligibleBscUsdtSettlement(event)).toBe(true);
    expect(isEligibleBscUsdtSettlement({ ...event, paid_coin: "trc20_usdt" })).toBe(false);
    expect(isEligibleBscUsdtSettlement({ ...event, status: "partially_paid" })).toBe(false);
    expect(isEligibleBscUsdtSettlement({ ...event, paid_amount_fiat: "0" })).toBe(false);
    expect(isEligibleBscUsdtSettlement({ ...event, paid_amount_fiat: "10.001" })).toBe(false);
    expect(isEligibleBscUsdtSettlement({ ...event, txid: "" })).toBe(false);
  });

  it("parses signed form payload fields without acting on them", () => {
    const body = Buffer.from("payment_id=p-1&is_paid=1&status=done&paid_coin=bep20_usdt&paid_amount_fiat=4.25&txid=0xabc");
    expect(parseBlockBeeForm(body)).toEqual({ payment_id: "p-1", is_paid: "1", status: "done", paid_coin: "bep20_usdt", paid_amount_fiat: "4.25", txid: "0xabc" });
  });
});
