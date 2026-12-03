import type { Category, CategoryOffer } from "./types";

/** Early Bird: Läuft der Vorteilspreis einer Kategorie, wird er statt des regulären Preises gezeigt (Server und Browser). */
export function visibleCategories(categories: Category[], offers?: Record<string, CategoryOffer>) {
  return categories.filter((c) => !c.early_bird_for).map((c) => {
    const eb = categories.find((x) => x.early_bird_for === c.id && offers?.[x.id]?.state === "on_sale");
    return eb ? { cat: eb, regular: c } : { cat: c, regular: null as Category | null };
  });
}
