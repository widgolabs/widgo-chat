import { expect, test } from "vitest";

test("package entry resolves", async () => {
  const mod = await import("../../src");
  expect(mod).toBeTypeOf("object");
});
