import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DISHES, SALADS, SIDES, type Meal, type Plan, dishesFor, isWinter, mealAt, planMeal, youtubeLink } from "./recipe.ts";

/** A repeatable random source, so every run checks the same thousands of meals. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const MEALS: Meal[] = ["lunch", "dinner"];
const MONTHS = [0, 3, 6, 10, 11];

describe("recipe", () => {
  it("picks lunch in the morning and late night, dinner in the afternoon and evening", () => {
    for (const h of [0, 5, 8, 11, 13, 22, 23]) assert.equal(mealAt(h), "lunch", `hour ${h}`);
    for (const h of [14, 16, 19, 21]) assert.equal(mealAt(h), "dinner", `hour ${h}`);
  });

  it("knows winter is November to February", () => {
    assert.deepEqual(
      Array.from({ length: 12 }, (_, m) => isWinter(m)),
      [true, true, false, false, false, false, false, false, false, false, true, true],
    );
  });

  it("always serves a main, a protein, a salad and rice at lunch / roti at dinner", () => {
    for (const meal of MEALS) {
      for (const month of MONTHS) {
        const rand = seeded(month * 7 + meal.length);
        for (let i = 0; i < 2000; i++) {
          const p = planMeal(meal, month, rand);
          assert.equal(p.meal, meal);
          assert.equal(p.base, meal === "lunch" ? "Rice" : "Roti");
          assert.ok(p.salad.name.length > 0);
          // Protein comes from the main or from the side — exactly one of them.
          assert.equal(p.main.protein, p.side === null, `${p.main.name} + ${p.side?.name}`);
          // A dry sabzi with rice always gets a daal.
          if (meal === "lunch" && !p.main.gravy && p.side) assert.ok(p.side.daal, `${p.main.name} + ${p.side.name}`);
          // Meal-only and winter-only dishes stay in their place.
          if (p.main.only) assert.equal(p.main.only, meal);
          if (!isWinter(month)) {
            assert.ok(!p.main.winter, p.main.name);
            assert.ok(!p.salad.winter, p.salad.name);
          }
        }
      }
    }
  });

  it("never shows the same main, side or salad twice in a row on 'Something else'", () => {
    for (const meal of MEALS) {
      const rand = seeded(42);
      let prev: Plan | null = null;
      for (let i = 0; i < 3000; i++) {
        const p: Plan = planMeal(meal, 11, rand, prev);
        if (prev) {
          assert.notEqual(p.main.name, prev.main.name);
          assert.notEqual(p.salad.name, prev.salad.name);
          if (p.side && prev.side) assert.notEqual(p.side.name, prev.side.name);
        }
        prev = p;
      }
    }
  });

  it("reaches every dish, side and salad that is allowed", () => {
    const seen = new Set<string>();
    for (const meal of MEALS) {
      const rand = seeded(7);
      for (let i = 0; i < 5000; i++) {
        const p = planMeal(meal, 0, rand);
        seen.add(p.main.name);
        if (p.side) seen.add(p.side.name);
        seen.add(p.salad.name);
      }
    }
    for (const x of [...DISHES, ...SIDES, ...SALADS]) assert.ok(seen.has(x.name), `${x.name} never picked`);
  });

  it("survives a random source that returns 0 or exactly 1", () => {
    for (const r of [0, 0.999999, 1]) {
      for (const meal of MEALS) {
        const p = planMeal(meal, 5, () => r);
        assert.ok(p.main && p.salad);
      }
    }
  });

  it("has no duplicate names and every meal has choices", () => {
    for (const list of [DISHES, SIDES, SALADS]) {
      const names = list.map((x) => x.name);
      assert.equal(new Set(names).size, names.length);
    }
    for (const meal of MEALS) for (const w of [true, false]) assert.ok(dishesFor(meal, w).length > 10);
  });

  it("links to a YouTube search for the dish", () => {
    assert.equal(youtubeLink("Aloo Matar"), "https://www.youtube.com/results?search_query=Aloo%20Matar%20recipe");
  });
});
