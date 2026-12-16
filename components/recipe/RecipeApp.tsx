"use client";

import { useState, useSyncExternalStore } from "react";
import { type Meal, type Plan, mealAt, planMeal, youtubeLink } from "@/lib/recipe";
import styles from "@/app/recipe/recipe.module.css";

const subscribe = () => () => {};
const nowSnapshot = () => {
  const d = new Date();
  // One number so the snapshot stays stable between renders: month * 100 + hour.
  return d.getMonth() * 100 + d.getHours();
};
const serverSnapshot = () => null;

export function RecipeApp() {
  // Null on the server: the time of day is only known on the phone.
  const now = useSyncExternalStore(subscribe, nowSnapshot, serverSnapshot);
  const [chosen, setChosen] = useState<Meal | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);

  const month = now === null ? 0 : Math.floor(now / 100);
  const meal: Meal | null = chosen ?? (now === null ? null : mealAt(now % 100));

  function suggest() {
    if (!meal) return;
    setPlan(planMeal(meal, month, Math.random, plan?.meal === meal ? plan : null));
  }

  function switchTo(next: Meal) {
    setChosen(next);
    // Already showing a meal: show one for the other time straight away.
    if (plan && plan.meal !== next) setPlan(planMeal(next, month));
  }

  return (
    <main className={`${styles.page} ${plan ? styles.hasPlan : ""}`}>
      <div className={styles.tabs} style={{ visibility: meal ? "visible" : "hidden" }}>
        {(["lunch", "dinner"] as const).map((m) => (
          <button key={m} type="button" className={`${styles.tab} ${meal === m ? styles.tabOn : ""}`} aria-pressed={meal === m} onClick={() => switchTo(m)}>
            {m === "lunch" ? "Lunch" : "Dinner"}
          </button>
        ))}
      </div>

      <button type="button" className={styles.cta} onClick={suggest} disabled={!meal}>
        {plan ? "Something else" : "Suggest"}
      </button>

      {plan && (
        <ul className={styles.list} aria-live="polite">
          <li className={styles.row}>
            <div>
              <div className={styles.dish}>{plan.main.name}</div>
              {plan.main.protein && <div className={styles.note}>Has protein</div>}
            </div>
            <HowTo dish={plan.main.name} />
          </li>
          {plan.side && (
            <li className={styles.row}>
              <div>
                <div className={styles.dish}>{plan.side.name}</div>
                <div className={styles.note}>Protein</div>
              </div>
              <HowTo dish={plan.side.name} />
            </li>
          )}
          <li className={styles.row}>
            <div>
              <div className={styles.dish}>Salad: {plan.salad.name}</div>
              <div className={styles.note}>{plan.salad.how}</div>
            </div>
          </li>
          <li className={styles.row}>
            <div className={styles.dish}>{plan.base}</div>
          </li>
        </ul>
      )}
    </main>
  );
}

function HowTo({ dish }: { dish: string }) {
  return (
    <a className={styles.howTo} href={youtubeLink(dish)} target="_blank" rel="noopener noreferrer">
      How to cook
    </a>
  );
}
