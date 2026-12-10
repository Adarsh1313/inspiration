import { Skeleton } from "@/components/ui/skeleton";

// Shown the instant a nav link is clicked, so a slow server render never looks like a dead click.
export default function Loading() {
  return <Skeleton />;
}
