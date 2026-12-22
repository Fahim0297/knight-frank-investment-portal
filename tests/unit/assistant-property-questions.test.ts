import { describe, expect, it } from "vitest";
import { factsIn, findProperties, readPropertyQuestion } from "@/lib/assistant/property-questions";

const properties = [
  { slug: "ebro", name: "Ebro Valley Logistics Park" },
  { slug: "jermyn", name: "88 Jermyn Street" },
  { slug: "hadrians", name: "Hadrian's Tower" },
  { slug: "gateway", name: "Gateway Logistics Park" },
  { slug: "dfw", name: "DFW Gateway Logistics Center" },
  { slug: "bq", name: "B&Q Sunderland" },
  { slug: "vw", name: "VW Vans, Bath Road" },
  { slug: "lusail", name: "Lusail Marina Quarter" },
  { slug: "northside", name: "Northside Shopping Centre" },
  { slug: "durr", name: "Dürr HQ" },
];
const places = ["Sunderland", "Bath", "Lusail", "Europe", "UK", "Dubai", "London", "Zaragoza"];
const find = (q: string) => findProperties(q, properties, places);
const read = (q: string, current: string | null = null) => readPropertyQuestion(q, properties, places, current);

describe("finding the properties a question names", () => {
  it("knows a property by its full name or the name people use for it", () => {
    expect(find("Is Ebro Valley Logistics Park freehold?")).toEqual(["ebro"]);
    expect(find("what's the WAULT on ebro valley")).toEqual(["ebro"]);
    expect(find("Tell me about 88 Jermyn Street")).toEqual(["jermyn"]);
    expect(find("tell me about jermyn street")).toEqual(["jermyn"]);
    expect(find("How big is Hadrian's Tower?")).toEqual(["hadrians"]);
    expect(find("Durr HQ income")).toEqual(["durr"]);
    expect(find("Is VW Vans let?")).toEqual(["vw"]);
  });

  it("lists several in the order they are mentioned", () => {
    expect(find("Compare Northside Shopping Centre with Ebro Valley")).toEqual(["northside", "ebro"]);
    expect(find("DFW Gateway or Gateway Logistics Park?")).toEqual(["dfw", "gateway"]);
  });

  it("does not mistake places or ordinary words for property names", () => {
    expect(find("Show me retail in Sunderland")).toEqual([]);
    expect(find("Hotels in Lusail under AED 500m")).toEqual([]);
    expect(find("offices near Bath")).toEqual([]);
    expect(find("logistics with a gateway location")).toEqual([]); // single words count only as names
    expect(find("Show me logistics in Europe yielding above 6.5%")).toEqual([]);
  });
});

describe("reading a question about a property", () => {
  it("picks out the facts asked for", () => {
    expect(factsIn("Is it freehold, and what's the WAULT?")).toEqual(["tenure", "wault"]);
    expect(factsIn("What is the rent and the yield?")).toEqual(["yield", "income"]);
    expect(factsIn("Who are the tenants?")).toEqual(["tenants"]);
    expect(factsIn("Tell me about it")).toEqual([]);
  });

  it("answers about a named property, compares several, or finds similar ones", () => {
    expect(read("Is Ebro Valley freehold?")).toEqual({ kind: "about", slug: "ebro", facts: ["tenure"] });
    expect(read("Tell me about 88 Jermyn Street")).toEqual({ kind: "about", slug: "jermyn", facts: [] });
    expect(read("Compare Ebro Valley and Northside Shopping Centre")).toEqual({ kind: "compare", slugs: ["ebro", "northside"] });
    expect(read("Show me properties like Ebro Valley")).toEqual({ kind: "similar", slug: "ebro" });
  });

  it("takes a short follow-up to mean the property in view", () => {
    expect(read("Is it freehold?", "ebro")).toEqual({ kind: "about", slug: "ebro", facts: ["tenure"] });
    expect(read("What's the WAULT?", "ebro")).toEqual({ kind: "about", slug: "ebro", facts: ["wault"] });
    expect(read("Who is it let to?", "ebro")).toMatchObject({ kind: "about", slug: "ebro" });
    expect(read("Anything similar?", "ebro")).toEqual({ kind: "similar", slug: "ebro" });
  });

  it("leaves searches to the search, even on a property page", () => {
    expect(read("Show me all logistics assets in Europe yielding above 6.5%.", "ebro")).toBeNull();
    expect(read("Freehold offices in London", "ebro")).toBeNull();
    expect(read("Hotels in Dubai under AED 500m", "ebro")).toBeNull();
    expect(read("Is it freehold?")).toBeNull();
  });
});
