import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/access";
import { runBrief } from "@/lib/brief-data";
import { originOf, serviceClient } from "@/lib/supabase-service";

export const maxDuration = 30;

/** Vercel cron at 7:15 IST: build, store and email the morning brief. Only callable with CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? "";
  if (!secret || !safeEqual(given, secret)) return new NextResponse("Unauthorized", { status: 401 });
  const base = process.env.HUB_URL ?? originOf(req);
  const r = await runBrief(serviceClient(), new Date(), base, true);
  return NextResponse.json({ day: r.day, emailed: r.emailed, error: r.error });
}
