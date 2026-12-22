// The assistant answering from a seeded Postgres database. Skipped unless TEST_DATABASE_URL is set.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prepareTestDatabase, TEST_DB } from "../support/test-database";

describe.skipIf(!TEST_DB)("assistant (database)", () => {
  let answer: typeof import("@/lib/assistant/answer");
  let table: import("@/lib/portal/money").CurrencyTable;
  let userId: string;
  const ask = (message: string, stateHref: string | null = null, contextHref: string | null = null) =>
    answer.answerQuestion({ message, stateHref, contextHref, userId, currency: "GBP", table });

  beforeAll(async () => {
    const db = await prepareTestDatabase();
    const { users } = await import("@/db/schema");
    [{ id: userId }] = await db.insert(users).values({ name: "Assistant Tester", email: `assistant-${Date.now()}@example.com` }).returning({ id: users.id });
    answer = await import("@/lib/assistant/answer");
    table = await (await import("@/lib/portal/queries")).getCurrencyTable();
  }, 120_000);

  afterAll(async () => {
    const { db } = await import("@/db");
    const { users } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    if (userId) await db.delete(users).where(eq(users.id, userId));
  });

  it("answers each of the brief's example questions from the database", async () => {
    const [logistics, hotels, compare, income] = await Promise.all(answer.EXAMPLE_QUESTIONS.map((q) => ask(q)));

    expect(logistics.total).toBeGreaterThan(0);
    expect(logistics.chips).toEqual(expect.arrayContaining(["Industrial & Logistics", "Europe", "Yield above 6.5%"]));
    expect(logistics.results.every((r) => (r.yieldPct ?? 0) > 6.5)).toBe(true);
    expect(logistics.viewAllHref).toBe("/opportunities?region=europe&asset=industrial&yield_min=6.5");

    expect(hotels.total).toBeGreaterThan(0);
    expect(hotels.chips).toEqual(expect.arrayContaining(["Hotels", "Middle East", "Up to AED 500m"]));

    expect(compare.comparison).toBe(true);
    expect(compare.results).toHaveLength(3);
    const yields = compare.results.map((r) => r.yieldPct ?? 0);
    expect(yields).toEqual([...yields].sort((a, b) => b - a));
    expect(compare.text).toMatch(/^Here are the three highest-yielding office opportunities in the UK/);

    expect(income.chips).toEqual(expect.arrayContaining(["Income-producing", "Freehold only", "Yield above 6%"]));
    expect(income.results.every((r) => r.tenure === "Freehold" && (r.yieldPct ?? 0) > 6)).toBe(true);
  });

  it("refines the previous answer and starts from the page being viewed", async () => {
    const first = await ask("hotels in the Middle East");
    const freehold = await ask("only freehold", first.stateHref);
    expect(freehold.stateHref).toBe("/opportunities?region=middle-east&asset=hotels&tenure=freehold");
    const fromPage = await ask("only freehold", null, "/opportunities?region=uk&asset=offices");
    expect(fromPage.stateHref).toBe("/opportunities?region=uk&asset=offices&tenure=freehold");
    const ignored = await ask("only freehold", null, "https://evil.example/opportunities");
    expect(ignored.stateHref).toBe("/opportunities?asset=all&tenure=freehold");
  });

  it("suggests how to widen a search that finds nothing", async () => {
    const r = await ask("hotels in Europe under £1m");
    expect(r.total).toBe(0);
    expect(r.alternative?.text).toMatch(/^Without the price limit there (is|are) /);
    expect(r.alternative?.href).toBe("/opportunities?region=europe&asset=hotels");
    expect(r.results.length).toBeGreaterThan(0);
    expect(r.results.every((c) => c.place.length > 0)).toBe(true);
  });

  it("counts, keeps a record of questions and limits the rate", async () => {
    const count = await ask("How many hotels are there in Asia?");
    expect(count.text).toMatch(/^There (is|are) \w+ hotel opportunit(y|ies) in Asia\.$/);
    const { db } = await import("@/db");
    const { assistantQueries } = await import("@/db/schema");
    const { eq, sql } = await import("drizzle-orm");
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(assistantQueries).where(eq(assistantQueries.userId, userId));
    const [logged] = await db.select().from(assistantQueries).where(eq(assistantQueries.userId, userId)).limit(1);
    expect(logged).toMatchObject({ engine: "rules", model: null });
    expect(n).toBeGreaterThanOrEqual(8);
    for (let i = n; i < 30; i++) await ask("offices");
    expect((await ask("offices")).text).toMatch(/^You have asked a lot of questions/);
  });
});
