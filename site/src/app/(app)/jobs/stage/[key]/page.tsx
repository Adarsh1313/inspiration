import { redirect } from "next/navigation";

/** Stage lists moved into Jobs › Pipeline. */
export default function Page() {
  redirect("/jobs?tab=pipeline");
}
