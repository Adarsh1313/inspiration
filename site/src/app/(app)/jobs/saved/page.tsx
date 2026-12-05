import type { Metadata } from "next";
import { JobPasteBar } from "@/components/jobs/job-paste-bar";
import { SavedList } from "@/components/jobs/saved-list";
import { PageHeader } from "@/components/page-header";
import { readJobs } from "@/lib/jobs-store";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Saved postings" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const jobs = await readJobs(await serverClient()).catch(() => null);
  return (
    <>
      <PageHeader title="Saved postings" lede="The older paste list: links, text or screenshots you saved by hand, with a status each." />
      <JobPasteBar />
      <SavedList jobs={jobs} />
    </>
  );
}
