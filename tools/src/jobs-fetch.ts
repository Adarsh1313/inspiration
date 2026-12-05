// pnpm jobs:fetch [--dry-run] [--limit N]   fetch jobs from the free sources and write them to the hub.
import { cli, connect } from "./env";
import { fetchJobs } from "./jobs-fetch/run";
import { trialSources } from "./jobs-fetch/trial-sources";

cli(async () => {
  const client = await connect();
  try {
    const i = process.argv.indexOf("--limit");
    console.log(await fetchJobs(client, { dryRun: process.argv.includes("--dry-run"), extra: process.argv.includes("--no-trials") ? undefined : trialSources, limit: i > 0 ? Number(process.argv[i + 1]) : undefined }));
  } finally {
    await client.end();
  }
});
