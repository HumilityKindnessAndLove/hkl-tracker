import { createHmac, timingSafeEqual } from "node:crypto";

function matches(actual: string, expected: string) {
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isCron(request: Request) {
  const secret = process.env.CRON_SECRET;
  return (
    !!secret &&
    matches(request.headers.get("authorization") ?? "", `Bearer ${secret}`)
  );
}

function signature(job: string, secret: string) {
  return createHmac("sha256", secret)
    .update(`brevo-import:${job}`)
    .digest("hex");
}

export function callbackUrl(job: string) {
  const secret = process.env.CRON_SECRET;
  const base = process.env.NEXT_PUBLIC_SITE_URL;
  if (!secret || !base) throw new Error("Missing Brevo callback configuration");
  const url = new URL("/api/webhooks/brevo-import-complete", base);
  if (url.protocol !== "https:" || url.username || url.password)
    throw new Error("Invalid callback origin");
  url.searchParams.set("job", job);
  url.searchParams.set("signature", signature(job, secret));
  return url.href;
}

export function verifiedJob(request: Request) {
  const secret = process.env.CRON_SECRET;
  const params = new URL(request.url).searchParams;
  const job = params.get("job");
  if (
    !secret ||
    !job ||
    !matches(params.get("signature") ?? "", signature(job, secret))
  )
    return null;
  return job;
}
