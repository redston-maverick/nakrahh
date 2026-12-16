/**
 * "What to cook today" for a vegetarian home of 2–4 people.
 *
 * A meal is always four things: a main dish, a protein, a salad, and rice at
 * lunch or roti at dinner. When the main dish already carries protein (paneer,
 * chana, rajma, daal, besan + dahi) it covers both, so no extra protein dish
 * is added. Otherwise a protein side is added: a daal at lunch when the main
 * is dry (dry sabzi with rice needs a daal), anything at dinner.
 */

export type Meal = "lunch" | "dinner";

export type Dish = {
  name: string;
  /** Already has enough protein to count as the meal's protein. */
  protein: boolean;
  /** Has a gravy. A dry sabzi at lunch must be paired with a daal for the rice. */
  gravy: boolean;
  /** Only for these meals. Missing = both. */
  only?: Meal;
  /** Only in winter (Nov–Feb), when these vegetables are in season. */
  winter?: boolean;
};

export type Side = {
  name: string;
  daal: boolean;
};

export type Salad = {
  name: string;
  /** Rough amount for 2–4 people. */
  how: string;
  winter?: boolean;
};

export type Plan = {
  meal: Meal;
  main: Dish;
  /** Null when the main dish already covers protein. */
  side: Side | null;
  salad: Salad;
  base: "Rice" | "Roti";
};

export const DISHES: Dish[] = [
  // Main dish that is also the protein.
  { name: "Chole", protein: true, gravy: true },
  { name: "Kadhi Pakora", protein: true, gravy: true, only: "lunch" },
  { name: "Rajma", protein: true, gravy: true },
  { name: "Palak Paneer", protein: true, gravy: true },
  { name: "Matar Paneer", protein: true, gravy: true },
  { name: "Kadai Paneer", protein: true, gravy: true },
  { name: "Shahi Paneer", protein: true, gravy: true, only: "dinner" },
  { name: "Paneer Bhurji", protein: true, gravy: false, only: "dinner" },
  { name: "Dal Makhani", protein: true, gravy: true },
  { name: "Dal Palak", protein: true, gravy: true },
  { name: "Kala Chana Curry", protein: true, gravy: true },
  { name: "Soya Matar", protein: true, gravy: true },

  // Main dish that needs a protein next to it.
  { name: "Aloo Matar", protein: false, gravy: true },
  { name: "Bhindi Masala", protein: false, gravy: false },
  { name: "Bhindi Do Pyaza", protein: false, gravy: false },
  { name: "Aloo Beans", protein: false, gravy: false },
  { name: "Aloo Gobhi", protein: false, gravy: false },
  { name: "Gobhi Matar", protein: false, gravy: false },
  { name: "Jeera Aloo", protein: false, gravy: false },
  { name: "Dum Aloo", protein: false, gravy: true },
  { name: "Aloo Palak", protein: false, gravy: false },
  { name: "Aloo Shimla Mirch", protein: false, gravy: false },
  { name: "Baingan Bharta", protein: false, gravy: false },
  { name: "Bharwa Baingan", protein: false, gravy: false },
  { name: "Aloo Baingan", protein: false, gravy: false },
  { name: "Mix Veg", protein: false, gravy: true },
  { name: "Patta Gobhi Matar", protein: false, gravy: false },
  { name: "Methi Aloo", protein: false, gravy: false, winter: true },
  { name: "Gajar Matar", protein: false, gravy: false, winter: true },
];

export const SIDES: Side[] = [
  { name: "Arhar Dal Tadka", daal: true },
  { name: "Chana Dal", daal: true },
  { name: "Moong Dal", daal: true },
  { name: "Masoor Dal", daal: true },
  { name: "Dal Fry", daal: true },
  { name: "Chilli Paneer", daal: false },
  { name: "Paneer Bhurji", daal: false },
  { name: "Sookhe Kala Chana", daal: false },
];

export const SALADS: Salad[] = [
  { name: "Kheera · Gajar · Chukandar", how: "1 kheera, 1 gajar, ½ chukandar, nimbu, namak" },
  { name: "Kheera · Tamatar · Pyaaz", how: "1 kheera, 1 tamatar, 1 pyaaz, nimbu, chaat masala" },
  { name: "Kheera · Gajar", how: "2 kheera, 1 gajar, nimbu, namak" },
  { name: "Gajar · Chukandar", how: "2 gajar, 1 chukandar, nimbu, kali mirch" },
  { name: "Kheera · Tamatar", how: "2 kheera, 1 tamatar, namak, kali mirch" },
  { name: "Pyaaz · Nimbu", how: "2 pyaaz rings, nimbu, namak, mirch" },
];

/** Lunch until 2 PM, dinner until 10 PM, then lunch again (planning the next day). */
export function mealAt(hour: number): Meal {
  return hour >= 14 && hour < 22 ? "dinner" : "lunch";
}

/** November to February. `month` is 0–11, like Date.getMonth(). */
export function isWinter(month: number): boolean {
  return month >= 10 || month <= 1;
}

function pickOne<T>(items: T[], rand: () => number): T {
  // Guard against a rand() that returns exactly 1.
  return items[Math.min(items.length - 1, Math.floor(rand() * items.length))];
}

/** Pick from `items` while avoiding `avoid`, unless that leaves nothing. */
function pickAvoiding<T extends { name: string }>(items: T[], avoid: string | undefined, rand: () => number): T {
  const fresh = items.filter((item) => item.name !== avoid);
  return pickOne(fresh.length > 0 ? fresh : items, rand);
}

export function dishesFor(meal: Meal, winter: boolean): Dish[] {
  return DISHES.filter((d) => (!d.only || d.only === meal) && (winter || !d.winter));
}

export function sidesFor(meal: Meal, main: Dish): Side[] {
  if (main.protein) return [];
  // Dry sabzi + rice needs a daal to go with the rice.
  if (meal === "lunch" && !main.gravy) return SIDES.filter((s) => s.daal);
  return SIDES;
}

export function saladsFor(winter: boolean): Salad[] {
  return SALADS.filter((s) => winter || !s.winter);
}

/**
 * A full meal. Pass the plan on screen as `previous` so "Something else"
 * never shows the same main, side or salad twice in a row.
 */
export function planMeal(meal: Meal, month: number, rand: () => number = Math.random, previous?: Plan | null): Plan {
  const winter = isWinter(month);
  const main = pickAvoiding(dishesFor(meal, winter), previous?.main.name, rand);
  const sides = sidesFor(meal, main);
  const side = sides.length > 0 ? pickAvoiding(sides, previous?.side?.name, rand) : null;
  const salad = pickAvoiding(saladsFor(winter), previous?.salad.name, rand);
  return { meal, main, side, salad, base: meal === "lunch" ? "Rice" : "Roti" };
}

/** A YouTube search for how to cook a dish. */
export function youtubeLink(dish: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${dish} recipe`)}`;
}
