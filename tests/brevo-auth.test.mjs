import assert from "node:assert/strict";
import test from "node:test";
import { callbackUrl, isCron, verifiedJob } from "../lib/brevo-auth.ts";

test("cron fails closed without a secret or a matching authorization header", () => {
  delete process.env.CRON_SECRET;
  const request = (token) =>
    new Request("https://example.test", {
      headers: { authorization: `Bearer ${token}` },
    });
  assert.equal(isCron(request("undefined")), false);
  process.env.CRON_SECRET = "test-only";
  assert.equal(isCron(request("wrong")), false);
  assert.equal(isCron(request("test-only")), true);
});
test("callback authenticates exactly one job without disclosing the cron secret", () => {
  process.env.CRON_SECRET = "test-only";
  process.env.NEXT_PUBLIC_SITE_URL = "https://example.test";
  const url = new URL(callbackUrl("job1"));
  assert.equal(url.href.includes("test-only"), false);
  assert.equal(verifiedJob(new Request(url)), "job1");
  url.searchParams.set("job", "job2");
  assert.equal(verifiedJob(new Request(url)), null);
  url.searchParams.delete("signature");
  assert.equal(verifiedJob(new Request(url)), null);
  process.env.NEXT_PUBLIC_SITE_URL = "http://example.test";
  assert.throws(() => callbackUrl("job1"));
});
