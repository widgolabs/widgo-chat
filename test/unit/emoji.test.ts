import { describe, expect, it } from "vitest";
import { EMOJI, EMOJI_CATEGORIES, pushRecent, searchEmoji } from "../../src/emoji/data";

describe("emoji data", () => {
  it("ships about 400 emoji across the eight categories", () => {
    expect(EMOJI.length).toBeGreaterThanOrEqual(380);
    expect(EMOJI.length).toBeLessThanOrEqual(420);
    expect(EMOJI_CATEGORIES).toEqual([
      "Smileys",
      "People",
      "Animals",
      "Food",
      "Travel",
      "Activities",
      "Objects",
      "Symbols",
    ]);
    const seen = new Set(EMOJI.map((e) => e.category));
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    for (let c = 0; c < EMOJI_CATEGORIES.length; c++) {
      expect(EMOJI.filter((e) => e.category === c).length).toBeGreaterThanOrEqual(40);
    }
  });

  it("parses every entry into a single emoji and a short name", () => {
    for (const entry of EMOJI) {
      expect(entry.emoji.length, entry.name).toBeGreaterThan(0);
      expect(entry.emoji).not.toMatch(/\s/);
      expect(entry.name.length, entry.emoji).toBeGreaterThan(1);
      expect(entry.name).not.toMatch(/[|;]/);
    }
  });

  it("has no duplicate emoji", () => {
    expect(new Set(EMOJI.map((e) => e.emoji)).size).toBe(EMOJI.length);
  });

  it("searches names by substring, case-insensitively and trimmed", () => {
    expect(searchEmoji("grin").map((e) => e.name)).toContain("grinning");
    expect(searchEmoji("  GRIN  ").map((e) => e.name)).toContain("grinning");
    expect(searchEmoji("zzzz")).toEqual([]);
  });

  it("finds an emoji typed into the search field", () => {
    expect(searchEmoji("😀")).toEqual([{ emoji: "😀", name: "grinning", category: 0 }]);
  });

  it("returns everything for an empty query", () => {
    expect(searchEmoji("")).toHaveLength(EMOJI.length);
    expect(searchEmoji("   ")).toHaveLength(EMOJI.length);
  });

  it("keeps 16 recents, newest first, without duplicates", () => {
    let list: string[] = [];
    for (let i = 0; i < 20; i++) list = pushRecent(list, `e${i}`);
    expect(list).toHaveLength(16);
    expect(list[0]).toBe("e19");
    expect(list.at(-1)).toBe("e4");
    expect(pushRecent(list, "e10")[0]).toBe("e10");
    expect(pushRecent(list, "e10")).toHaveLength(16);
    expect(new Set(pushRecent(list, "e10")).size).toBe(16);
  });
});
