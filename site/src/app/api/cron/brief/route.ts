import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/access";
import { runBrief } from "@/lib/brief-data";
import { serviceClient } from "@/lib/supabase-service";

export const maxDuration = 30;

/** Fallback at 7:15 IST (the 6:00 laptop batch builds it first): build and store the brief. Page only, no email. */
export async function GET(req: Request) {
  const given = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? "";
  // CRON_SECRET (Vercel's fallback cron) or the hub token (the 6:00 laptop batch). Rebuilding a brief is idempotent.
  const ok = [process.env.CRON_SECRET, process.env.HUB_READ_TOKEN].some((t) => !!t && safeEqual(given, t));
  if (!ok) return new NextResponse("Unauthorized", { status: 401 });
  const r = await runBrief(serviceClient(), new Date());
  return NextResponse.json({ day: r.day });
}
