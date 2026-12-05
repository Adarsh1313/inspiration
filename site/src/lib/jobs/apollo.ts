// Pure: map a saved Apollo contact (read via apollo_contacts_search) onto hub company + contact rows. No I/O, no credits.
import { companyKey, guessPersonRole, type PersonRole } from "./pipeline";

export type ApolloContact = {
  id: string;
  name: string;
  title?: string | null;
  email?: string | null;
  linkedin_url?: string | null;
  organization_name?: string | null;
  account?: { name?: string | null; domain?: string | null } | null;
};

export type HubCompanyRow = { name: string; name_key: string; domain: string | null };
export type HubContactRow = { apollo_id: string; company_key: string; name: string; title: string | null; email: string | null; linkedin_url: string | null; person_role: PersonRole; source: "apollo"; email_source: "apollo" | null };

/** "GoSats - The simplest onramp" -> "GoSats". Keeps "(YC S20)" tags out of the display name. */
export function cleanOrgName(n: string): string {
  return n.split(/\s+[-–|]\s+/)[0].replace(/\s*\(YC\s+[SWFX]\d{2}\)/i, "").replace(/,?\s+Inc\.?$/i, "").trim();
}

export function mapApollo(list: ApolloContact[]): { companies: HubCompanyRow[]; contacts: HubContactRow[] } {
  const companies = new Map<string, HubCompanyRow>();
  const contacts: HubContactRow[] = [];
  for (const c of list) {
    const org = (c.organization_name || c.account?.name || "").trim();
    if (!org || !c.name) continue;
    const name = cleanOrgName(org);
    const key = companyKey(name);
    if (!companies.has(key)) companies.set(key, { name, name_key: key, domain: c.account?.domain ?? null });
    contacts.push({
      apollo_id: c.id,
      company_key: key,
      name: c.name,
      title: c.title ?? null,
      email: c.email ?? null,
      linkedin_url: c.linkedin_url ?? null,
      person_role: guessPersonRole(c.title),
      source: "apollo",
      email_source: c.email ? "apollo" : null,
    });
  }
  return { companies: [...companies.values()], contacts };
}

const q = (s: string | null) => (s == null ? "null" : `'${s.replace(/'/g, "''")}'`);

/** Idempotent SQL: companies upsert on name_key, contacts skip when apollo_id exists. */
export function apolloSql(m: ReturnType<typeof mapApollo>): string {
  const co = m.companies.map((c) => `insert into companies (name, name_key, domain, sources) values (${q(c.name)}, ${q(c.name_key)}, ${q(c.domain)}, array['apollo']) on conflict (name_key) do update set domain = coalesce(companies.domain, excluded.domain);`);
  const ct = m.contacts.map(
    (p) =>
      `insert into contacts (company_id, name, title, linkedin_url, email, email_source, person_role, source, apollo_id) select id, ${q(p.name)}, ${q(p.title)}, ${q(p.linkedin_url)}, ${q(p.email)}, ${q(p.email_source)}, ${q(p.person_role)}, 'apollo', ${q(p.apollo_id)} from companies where name_key = ${q(p.company_key)} on conflict (apollo_id) do nothing;`,
  );
  return [...co, ...ct].join("\n");
}
