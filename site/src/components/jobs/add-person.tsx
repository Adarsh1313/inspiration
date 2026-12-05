"use client";

import { useState } from "react";
import { addPerson, type AddRole } from "@/app/(app)/jobs/actions";
import { useAct } from "@/components/jobs/pipeline";

const ROLES: [AddRole, string][] = [["founder", "Founder"], ["manager", "Hiring manager"], ["close", "Close to the role"], ["hr", "HR"]];

/** Name, email, role, LinkedIn. Saving queues a draft for that person right away. */
export function AddPerson({ jobId }: { jobId: string }) {
  const [f, setF] = useState({ name: "", email: "", role: "founder" as AddRole, linkedin: "" });
  const { act, pending, error } = useAct();
  return (
    <form
      className="addp"
      onSubmit={(e) => {
        e.preventDefault();
        act(async () => {
          const r = await addPerson(jobId, f);
          if (r.ok) setF({ name: "", email: "", role: "founder", linkedin: "" });
          return r;
        });
      }}
    >
      <input className="input" value={f.name} placeholder="Name" aria-label="Name" onChange={(e) => setF({ ...f, name: e.target.value })} />
      <input className="input" type="email" required value={f.email} placeholder="Email" aria-label="Email" onChange={(e) => setF({ ...f, email: e.target.value })} />
      <select className="input" value={f.role} aria-label="Role" onChange={(e) => setF({ ...f, role: e.target.value as AddRole })}>
        {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <input className="input" value={f.linkedin} placeholder="LinkedIn URL (optional)" aria-label="LinkedIn URL" onChange={(e) => setF({ ...f, linkedin: e.target.value })} />
      <button type="submit" className="btn secondary" disabled={pending || !f.email.trim()}>Add person</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
