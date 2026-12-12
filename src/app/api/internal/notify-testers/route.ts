import { NextRequest, NextResponse } from "next/server";
import { notifyTesters, type AppSlug } from "@/lib/testers/notify-testers";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Notify every tester of an app that a new build has shipped — entry
 * point called from CI (see the "Notify testers" step in
 * .github/workflows/mobile-ci.yml and mobile-supplier-ci.yml), right
 * after a production build is successfully submitted to Play's closed
 * testing track.
 *
 * Auth: a shared secret header, same pattern as CRON_SECRET elsewhere in
 * this codebase, but deliberately a separate secret (TESTER_NOTIFY_SECRET)
 * since the caller here is GitHub Actions, not Vercel Cron. Fails closed
 * (500) if the secret isn't configured, rather than running
 * unauthenticated.
 *
 * Body: { "app": "sanatix" | "sanatix-supplier", "version": "1.2.3" }
 */
export async function POST(req: NextRequest) {
  const secret = process.env.TESTER_NOTIFY_SECRET;
  if (!secret) {
    console.error("[notify-testers] TESTER_NOTIFY_SECRET is not set — refusing to run unauthenticated.");
    return NextResponse.json({ error: "Server misconfigured: TESTER_NOTIFY_SECRET is not set" }, { status: 500 });
  }
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { app?: string; version?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { app, version } = body;
  if (app !== "sanatix" && app !== "sanatix-supplier") {
    return NextResponse.json({ error: "app must be 'sanatix' or 'sanatix-supplier'" }, { status: 400 });
  }
  if (!version || typeof version !== "string") {
    return NextResponse.json({ error: "version is required" }, { status: 400 });
  }

  try {
    const result = await notifyTesters(app as AppSlug, version);
    return NextResponse.json(result);
  } catch (err) {
    console.error("[notify-testers] run failed:", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
