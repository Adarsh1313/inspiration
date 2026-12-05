import type { Metadata } from "next";
import Link from "next/link";
import { ReviewBoard } from "@/components/jobs/review-board";
import { PageHeader } from "@/components/page-header";
import { resolveExperience } from "@/lib/jobs/experience";
import { ROLE_COLUMNS, readUnchecked, type Role } from "@/lib/jobs/store";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "To review" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const supabase = await serverClient();
  const [roles, links] = await Promise.all([
    supabase.from("job_postings").select(ROLE_COLUMNS).eq("triage", "new").order("found_at", { ascending: false }).limit(500),
    readUnchecked(supabase).catch(() => []),
  ]);
  return (
    <>
      <p className="hint"><Link className="link" href="/jobs">Jobs</Link> › To review</p>
      <PageHeader title="To review" lede="No score. One question decides most rejects, is it too senior, so experience is the filter and every card shows the line it came from." />
      {roles.error && <p className="error" role="alert">Could not load roles: {roles.error.message}</p>}
      <ReviewBoard roles={((roles.data ?? []) as Role[]).map(withExperience)} links={links} showAll={show === "all"} showLinks={show === "links"} />
    </>
  );
}

/** Roles saved before experience was resolved get it worked out on read (nothing is written). */
function withExperience(r: Role): Role {
  if (r.exp_bucket) return r;
  const e = resolveExperience({ title: r.role, boardField: r.years_asked, jd: r.jd_text });
  return { ...r, years_min: e.min, years_max: e.max, exp_evidence: e.evidence, exp_source: e.source, exp_bucket: e.bucket };
}
