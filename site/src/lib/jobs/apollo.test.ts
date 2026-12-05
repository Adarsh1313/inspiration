import { describe, expect, it } from "vitest";
import { apolloSql, cleanOrgName, mapApollo } from "./apollo";

const list = [
  { id: "a1", name: "Mohammed Roshan", title: "Co-Founder", email: "m@gosats.io", organization_name: "GoSats - The simplest onramp to Digital Assets in India", account: { domain: "gosats.io" } },
  { id: "a2", name: "Roshni Aslam", title: "Co-Founder", organization_name: "GoSats - The simplest onramp to Digital Assets in India" },
  { id: "a3", name: "Archi Agrawal", title: "Human Resources Manager", email: "a@binocs.co", organization_name: "Binocs.co" },
  { id: "a4", name: "No Org", title: "CEO" },
];

describe("mapApollo", () => {
  it("cleans org names", () => {
    expect(cleanOrgName("GoSats - The simplest onramp")).toBe("GoSats");
    expect(cleanOrgName("Explorex Technologies, Inc. (YC S20)")).toBe("Explorex Technologies");
  });
  it("groups by company, guesses role, skips rows without an org", () => {
    const m = mapApollo(list);
    expect(m.companies).toHaveLength(2);
    expect(m.contacts).toHaveLength(3);
    expect(m.contacts[2]).toMatchObject({ person_role: "hr", email_source: "apollo" });
    expect(m.contacts[1].email_source).toBeNull();
  });
  it("emits idempotent SQL with escaped quotes", () => {
    const sql = apolloSql(mapApollo([{ id: "x", name: "D'Souza", organization_name: "Acme" }]));
    expect(sql).toContain("on conflict (name_key)");
    expect(sql).toContain("on conflict (apollo_id) do nothing");
    expect(sql).toContain("'D''Souza'");
  });
});
