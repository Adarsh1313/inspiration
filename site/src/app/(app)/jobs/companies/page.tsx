import type { Metadata } from "next";
import Link from "next/link";
import { CompaniesBook } from "@/components/jobs/companies-book";
import { JobsTop } from "@/components/jobs/jobs-top";
import { Suspense } from "react";
import { parseWindow } from "@/lib/jobs/funnel";
import { bookRows } from "@/lib/jobs/companies";
import { readPipeline } from "@/lib/jobs/store";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Companies" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ window?: string }> }) {
  const sp = await searchParams;
  const supabase = await serverClient();
  const [data, mail, notes] = await Promise.all([
    readPipeline(supabase).catch(() => null),
    supabase.from("outreach_emails").select("company,recipient,sent_at,replied").order("sent_at", { ascending: false }).limit(1000),
    supabase.from("companies").select("id,notes,jobs_url"),
  ]);
  const extra = new Map((notes.data ?? []).map((c) => [c.id as string, c as { notes: string | null; jobs_url: string | null }]));
  const rows = data
    ? bookRows(
        data.companies.map((c) => ({ ...c, notes: extra.get(c.id)?.notes ?? null, jobs_url: extra.get(c.id)?.jobs_url ?? null })),
        data.contacts.map((p) => ({ ...p })),
        (mail.data ?? []) as { company: string | null; recipient: string; sent_at: string; replied: boolean }[],
      )
    : [];
  const withPeople = rows.filter((r) => r.people.length).length;
  return (
    <>
      <Suspense fallback={null}><JobsTop current="companies" title="Companies" lede={`A lookup book, not a to-do list. ${rows.length} companies · ${withPeople} with contacts.`} window={parseWindow(sp.window)} windowParam={sp.window ?? null} /></Suspense>
      {!data && <p className="error" role="alert">Could not load companies.</p>}
      <CompaniesBook rows={rows} contacts={data?.contacts ?? []} />
    </>
  );
}
