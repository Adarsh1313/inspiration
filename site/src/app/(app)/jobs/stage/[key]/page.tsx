import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pipeline } from "@/components/jobs/pipeline";
import { PageHeader } from "@/components/page-header";
import { readPipeline } from "@/lib/jobs/store";
import { serverClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const STAGE_PAGES = {
  shortlisted: { title: "Shortlisted", lede: "Roles you said Yes to, by company, with their people and drafts.", keep: () => true },
  contacts: { title: "Need contacts", lede: "You said Yes, but nobody has an email yet. Add people, or let Find people run.", keep: (s: string) => s === "people" },
  ready: { title: "Email ready", lede: "People found; drafts waiting in Gmail. Review and send from there.", keep: (s: string) => s === "ready" || s === "drafted" },
  interview: { title: "Interview", lede: "Roles that reached an interview.", keep: (s: string) => s === "interview" },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params;
  return { title: STAGE_PAGES[key as keyof typeof STAGE_PAGES]?.title ?? "Jobs" };
}

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const page = STAGE_PAGES[key as keyof typeof STAGE_PAGES];
  if (!page) notFound();
  const data = await readPipeline(await serverClient()).catch(() => null);
  const roles = (data?.roles ?? []).filter((r) => r.triage === "yes" && r.stage !== "closed" && page.keep(r.stage));
  return (
    <>
      <p className="hint"><Link className="link" href="/jobs">Jobs</Link> › {page.title}</p>
      <PageHeader title={`${page.title} · ${roles.length}`} lede={page.lede} />
      {!data ? <p className="error" role="alert">Could not load the pipeline.</p> : roles.length === 0 ? <div className="placeholder">Nothing here.</div> : <Pipeline roles={roles} contacts={data.contacts} drafts={data.drafts} />}
    </>
  );
}
