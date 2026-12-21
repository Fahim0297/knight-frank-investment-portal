import { describe, expect, it } from "vitest";
import { enquiryForm, ndaForm } from "@/lib/portal/investor-rules";

describe("confidentiality agreement form", () => {
  it("needs a typed name and the box ticked", () => {
    const empty = ndaForm.safeParse({ signedName: " ", agree: undefined });
    expect(empty.success).toBe(false);
    expect(empty.error?.issues.map((i) => i.path[0]).sort()).toEqual(["agree", "signedName"]);
  });
  it("tidies the typed name", () => {
    expect(ndaForm.parse({ signedName: "  Demo   Investor ", agree: "on" }).signedName).toBe("Demo Investor");
  });
});

describe("enquiry form", () => {
  const base = { topic: "arrange_call", contactMethod: "email", message: "Please call me." };
  it("accepts an email enquiry without a phone number", () => {
    expect(enquiryForm.safeParse(base).success).toBe(true);
  });
  it("needs a phone number when phone is chosen", () => {
    const r = enquiryForm.safeParse({ ...base, contactMethod: "phone", phone: "" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["phone"]);
    expect(enquiryForm.safeParse({ ...base, contactMethod: "phone", phone: "+971 4 123 4567" }).success).toBe(true);
  });
  it("rejects unknown topics, empty and very long messages", () => {
    expect(enquiryForm.safeParse({ ...base, topic: "anything" }).success).toBe(false);
    expect(enquiryForm.safeParse({ ...base, message: "   " }).success).toBe(false);
    expect(enquiryForm.safeParse({ ...base, message: "x".repeat(2001) }).success).toBe(false);
  });
});
