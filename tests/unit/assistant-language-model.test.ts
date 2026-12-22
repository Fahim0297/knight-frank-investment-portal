import { describe, expect, it, vi } from "vitest";
import type { Lexicon } from "@/lib/assistant/interpret";
import { interpretWithModel, type ModelSettings } from "@/lib/assistant/language-model";

vi.mock("server-only", () => ({}));

const lexicon: Lexicon = {
  regions: [{ id: "europe", name: "Europe" }, { id: "middle-east", name: "Middle East" }],
  countries: [{ code: "AE", name: "United Arab Emirates", regionId: "middle-east" }],
  cities: [{ name: "Dubai", countryCode: "AE", regionId: "middle-east" }],
  assetClasses: [{ id: "industrial", shortName: "Industrial & Logistics" }, { id: "hotels", shortName: "Hotels" }],
  table: { GBP: { code: "GBP", symbol: "£", unitsPerGbp: 1 }, EUR: { code: "EUR", symbol: "€", unitsPerGbp: 1.2 } },
  defaultCurrency: "GBP",
};

const toolCall = (args: unknown) => ({
  choices: [{ message: { content: null, tool_calls: [{ type: "function", function: { name: "set_search_criteria", arguments: JSON.stringify(args) } }] } }],
});
const respond = (...bodies: (object | number)[]) => {
  const fetchImpl = vi.fn<typeof fetch>();
  for (const body of bodies) {
    fetchImpl.mockResolvedValueOnce(typeof body === "number" ? new Response("{}", { status: body }) : new Response(JSON.stringify(body)));
  }
  return fetchImpl;
};
const settings = (fetchImpl: typeof fetch, extra: Partial<ModelSettings> = {}): ModelSettings => ({
  baseUrl: "https://api.groq.com/openai/v1",
  models: ["openai/gpt-oss-20b", "qwen/qwen3.8-27b"],
  timeoutMs: 2000,
  fetchImpl,
  ...extra,
});

const europeLogistics = {
  mode: "search",
  refine_previous: false,
  region_id: "europe",
  asset_class: "industrial",
  price_min: { value: 60_000_000, currency: "EUR" },
  yield_min_pct: 6,
  freehold_only: true,
};

describe("open language model reader", () => {
  it("turns a tool call into a search, converting money to GBP", async () => {
    const fetchImpl = respond(toolCall(europeLogistics));
    const read = await interpretWithModel("logistics in Europe over €60m yielding 6%+, freehold", lexicon, null, settings(fetchImpl));
    expect(read?.model).toBe("openai/gpt-oss-20b");
    expect(read?.intent.view).toMatchObject({ regionId: "europe", asset: "industrial" });
    expect(read?.intent.view.filters).toMatchObject({ priceMin: 50_000_000, yieldMin: 6, tenure: ["freehold"] });
    expect(read?.intent.currencyHint).toBe("EUR");
  });

  it("sends an OpenAI-compatible request with the key only as a bearer token", async () => {
    const fetchImpl = respond(toolCall(europeLogistics));
    await interpretWithModel("logistics in Europe", lexicon, null, settings(fetchImpl, { apiKey: "test-key", baseUrl: "https://example.test/v1/" }));
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://example.test/v1/chat/completions");
    expect((init?.headers as Record<string, string>).authorization).toBe("Bearer test-key");
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({ model: "openai/gpt-oss-20b", tool_choice: "required" });
    expect(body.tools[0].function.name).toBe("set_search_criteria");
    expect(JSON.stringify(body)).not.toContain("test-key");
  });

  it("sends no authorisation header for a local server without a key", async () => {
    const fetchImpl = respond(toolCall(europeLogistics));
    await interpretWithModel("x", lexicon, null, settings(fetchImpl, { baseUrl: "http://localhost:11434/v1" }));
    expect(fetchImpl.mock.calls[0][1]?.headers).not.toHaveProperty("authorization");
  });

  it("reads criteria written as JSON text, as some local models do", async () => {
    const fetchImpl = respond({ choices: [{ message: { content: `Here you go:\n${JSON.stringify({ mode: "search", refine_previous: false, cities: ["dubai"], asset_class: "hotels" })}` } }] });
    const read = await interpretWithModel("hotels in dubai", lexicon, null, settings(fetchImpl));
    expect(read?.intent.view).toMatchObject({ regionId: "middle-east", asset: "hotels" });
    expect(read?.intent.view.filters.cities).toEqual(["Dubai"]);
  });

  it("moves to the next model when the first is rate-limited", async () => {
    const fetchImpl = respond(429, toolCall(europeLogistics));
    const read = await interpretWithModel("x", lexicon, null, settings(fetchImpl));
    expect(read?.model).toBe("qwen/qwen3.8-27b");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("ignores values it does not recognise instead of trusting them", async () => {
    const fetchImpl = respond(toolCall({ mode: "dance", refine_previous: false, region_id: "atlantis", asset_class: "castles", sort: "random" }));
    const read = await interpretWithModel("x", lexicon, null, settings(fetchImpl));
    expect(read?.intent.mode).toBe("search");
    expect(read?.intent.view).toMatchObject({ regionId: null, countryCode: null, asset: "all" });
  });

  it("returns null so the built-in rules answer when no model can", async () => {
    expect(await interpretWithModel("x", lexicon, null, settings(respond(500, 503)))).toBeNull();
    expect(await interpretWithModel("x", lexicon, null, settings(respond({ choices: [] }, { choices: [{ message: { content: "no idea" } }] })))).toBeNull();
    const offline = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    expect(await interpretWithModel("x", lexicon, null, settings(offline))).toBeNull();
  });

  it("refines the previous search when the model says it is a follow-up", async () => {
    const previous = { regionId: "europe", countryCode: null, asset: "industrial", filters: undefined };
    const fetchImpl = respond(toolCall({ mode: "search", refine_previous: true, freehold_only: true }));
    const read = await interpretWithModel("only freehold", lexicon, previous, settings(fetchImpl));
    expect(read?.intent.refined).toBe(true);
    expect(read?.intent.view).toMatchObject({ regionId: "europe", asset: "industrial" });
    expect(read?.intent.view.filters.tenure).toEqual(["freehold"]);
  });
});
