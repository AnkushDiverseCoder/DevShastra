import { describe, expect, it } from "vitest";

import { createNoteSchema, fieldErrors, listQuerySchema } from "@/lib/validation";

describe("createNoteSchema", () => {
  it("trims and defaults the body", () => {
    expect(createNoteSchema.parse({ title: "  Hi  " })).toEqual({ title: "Hi", body: "" });
  });

  it("reports a blank title by field", () => {
    const r = createNoteSchema.safeParse({ title: "   " });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error)).toEqual({ title: "Title is required." });
  });
});

describe("listQuerySchema", () => {
  it("coerces query strings and applies the default limit", () => {
    expect(listQuerySchema.parse({ cursor: "42" })).toEqual({ cursor: 42, limit: 20 });
  });

  it("rejects a limit over 100 and a negative cursor", () => {
    expect(listQuerySchema.safeParse({ limit: "500" }).success).toBe(false);
    expect(listQuerySchema.safeParse({ cursor: "-1" }).success).toBe(false);
  });
});
