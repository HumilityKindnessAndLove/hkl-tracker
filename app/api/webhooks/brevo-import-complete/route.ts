import { NextResponse } from "next/server";
import { verifiedJob } from "@/lib/brevo-auth";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const job = verifiedJob(request);
  if (!job)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const type = request.headers.get("content-type")?.split(";")[0].trim();
  let processId: string;
  try {
    const body =
      type === "application/x-www-form-urlencoded"
        ? Object.fromEntries(new URLSearchParams(await request.text()))
        : await request.json();
    processId = String(body.proc_success ?? "");
    if (!/^\d{1,24}$/.test(processId)) throw new Error();
  } catch {
    return NextResponse.json(
      { error: "Invalid import result" },
      { status: 400 },
    );
  }

  const db = await createClient();
  const { data: sync, error } = await db
    .from("brevo_syncs")
    .select("id,status")
    .eq("id", job)
    .eq("brevo_process_id", processId)
    .maybeSingle();
  if (error)
    return NextResponse.json({ error: "Lookup failed" }, { status: 500 });
  if (sync?.status === "completed") return NextResponse.json({ ok: true });
  if (sync?.status !== "processing")
    return NextResponse.json({ error: "No matching import" }, { status: 409 });

  const now = new Date().toISOString();
  const { error: submissionError } = await db
    .from("form_submissions")
    .update({ brevo_status: "success", brevo_sent_at: now, brevo_error: null })
    .eq("brevo_processed_by_sync_id", job)
    .eq("brevo_status", "processing");
  if (submissionError)
    return NextResponse.json(
      { error: "Submission update failed" },
      { status: 500 },
    );
  const { error: jobError } = await db
    .from("brevo_syncs")
    .update({
      status: "completed",
      completed_at: now,
      brevo_metadata: { proc_success: processId, webhook_received_at: now },
    })
    .eq("id", job)
    .eq("brevo_process_id", processId)
    .eq("status", "processing");
  if (jobError)
    return NextResponse.json(
      { error: "Import update failed" },
      { status: 500 },
    );
  return NextResponse.json({ ok: true });
}
