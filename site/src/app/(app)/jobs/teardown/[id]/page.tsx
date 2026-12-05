import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { JdBody } from "@/components/jobs/pipeline";
import { formatDate } from "@/lib/format";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Teardown" };
export const dynamic = "force-dynamic";

/** The founder teardown for a company: the file attached to founder drafts. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data } = await (await serverClient()).from("companies").select("name,teardown_md,teardown_at").eq("id", id).maybeSingle();
  if (!data?.teardown_md) notFound();
  return (
    <>
      <p className="hint"><Link className="link" href="/jobs?tab=pipeline">Pipeline</Link> › Teardown</p>
      <PageHeader title={`${data.name} teardown`} lede={`Written ${formatDate(data.teardown_at)}. Attached to founder drafts only.`} />
      <JdBody text={data.teardown_md.replace(/^#+\s*/gm, "")} />
    </>
  );
}
