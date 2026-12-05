import { redirect } from "next/navigation";

/** To review moved into Jobs › New. */
export default function Page() {
  redirect("/jobs?tab=new");
}
