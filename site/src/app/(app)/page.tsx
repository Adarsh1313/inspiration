import { redirect } from "next/navigation";

/** The Command center is gone (hub v4): Today holds health, the brief and the runs. */
export default function Page() {
  redirect("/today");
}
