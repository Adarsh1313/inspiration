import Link from "next/link";
import { Info } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { AREA_INFO } from "@/lib/command-info";
import { readCommandCenter, urgency, type Area, type CommandCenter, type Step } from "@/lib/command-center";
import { serverClient } from "@/lib/supabase";
import { readWeek } from "@/lib/week";
import { WeekStrip } from "@/components/command/week-strip";

export default async function CommandCenterPage() {
  const now = new Date();
  const db = await serverClient();
  const [cc, week] = await Promise.all([readCommandCenter(db, now).catch(() => null), readWeek(db, now).catch(() => null)]);
  if (!cc) return (<><PageHeader title="Command center" lede="What needs you, and what is running on its own." /><p className="error" role="alert">Could not load. Refresh in a moment.</p></>);
  return (
    <>
      <PageHeader title="Command center" lede="What needs you, and what is running on its own." />
      <Scoreboard cc={cc} />
      {week && <WeekStrip days={week} />}
      <Health cc={cc} />
      <div className="cc-areas">{cc.areas.map((a) => <AreaRow key={a.id} area={a} />)}</div>
    </>
  );
}

function Scoreboard({ cc }: { cc: CommandCenter }) {
  const s = cc.scoreboard;
  return (
    <p className="cc-score" aria-label="This week">
      <span className="cc-score-label">This week</span>
      <b>{s.approved}</b> roles approved <i aria-hidden>·</i> <b>{s.sent}</b> emails sent <i aria-hidden>·</i> <b>{s.replies}</b> replies
    </p>
  );
}

function Health({ cc }: { cc: CommandCenter }) {
  return (
    <ul className="cc-health" aria-label="System health">
      {cc.health.map((h) => (
        <li key={h.id} data-ok={h.ok}>
          <span className="cc-dot" aria-hidden />
          <span className="cc-health-label">{h.label}</span>
          <span className="cc-health-detail">{h.detail}</span>
          {h.cta && <Link className="cc-cta" href={h.cta.href}>{h.cta.label}</Link>}
        </li>
      ))}
    </ul>
  );
}

function AreaRow({ area }: { area: Area }) {
  const info = AREA_INFO[area.id];
  return (
    <section className="cc-area" aria-labelledby={`cc-${area.id}`}>
      <div className="cc-area-head">
        <h2 id={`cc-${area.id}`} className="cc-area-title"><Link href={area.href}>{area.label}</Link></h2>
        {info && (
          <details className="cc-info">
            <summary aria-label={`About ${area.label}`}><Info size={14} strokeWidth={1.5} /></summary>
            <div className="cc-info-body">
              <p>{info.purpose}</p>
              <p className="cc-info-h">Use it to</p>
              <ul>{info.uses.map((u) => <li key={u}>{u}</li>)}</ul>
              <p className="cc-info-h">On its own</p>
              <ul>{info.auto.map((u) => <li key={u}>{u}</li>)}</ul>
            </div>
          </details>
        )}
      </div>
      <ol className="cc-steps">{area.steps.map((s) => <StepView key={s.id} step={s} />)}</ol>
    </section>
  );
}

function StepView({ step }: { step: Step }) {
  const active = step.count > 0;
  const u = urgency(step.ageDays);
  return (
    <li className="cc-step" data-kind={step.kind} data-active={active} data-urgency={u}>
      <span className="cc-step-kind">{step.kind === "you" ? "You" : "Auto"}</span>
      <span className="cc-step-label">{step.label}</span>
      {active && step.kind === "you" && <span className="cc-step-count">{step.count}</span>}
      {active && step.cta && step.kind === "you" ? (
        <Link className="cc-cta" href={step.cta.href}>
          {step.cta.label}
          {step.ageDays !== null && step.ageDays > 0 && <span className="cc-age"> · {step.ageDays} d</span>}
        </Link>
      ) : step.note ? (
        <span className="cc-step-note">{step.note}</span>
      ) : null}
    </li>
  );
}
