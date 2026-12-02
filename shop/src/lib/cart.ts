"use client";
import { useEffect, useState } from "react";
import type { Cart, CartItem } from "./types";

// Warenkorb liegt im Browser. Preise hier sind nur Anzeige: die Datenbank rechnet beim Bestellen neu.
const KEY = "btt_cart_v1";
const EMPTY: Cart = { area_id: null, area_name: null, items: [] };

export function readCart(): Cart {
  try { const c = JSON.parse(localStorage.getItem(KEY) || "null"); return c?.items ? c : EMPTY; } catch { return EMPTY; }
}
export function writeCart(c: Cart) {
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch {}
  window.dispatchEvent(new Event("btt-cart"));
}
export function clearCart() { writeCart(EMPTY); }

export const itemKey = (i: CartItem) =>
  i.type === "ticket" ? `t:${i.category_id}` : i.type === "package" ? `p:${i.package_id}` : i.type === "addon" ? `a:${i.addon_id}:${i.event_id}` : `v:${i.amount_cents}:${i.recipient_name ?? ""}`;

/** Fügt Positionen hinzu. Gibt false zurück, wenn der Warenkorb Artikel eines anderen Bereichs enthält. */
export function addToCart(areaId: string, areaName: string, items: CartItem[], replaceOtherArea = false): boolean {
  let c = readCart();
  if (c.area_id && c.area_id !== areaId && c.items.length) {
    if (!replaceOtherArea) return false;
    c = EMPTY;
  }
  const map = new Map(c.items.map((i) => [itemKey(i), { ...i }]));
  for (const it of items) {
    const k = itemKey(it);
    const ex = map.get(k);
    if (ex) ex.quantity += it.quantity; else map.set(k, { ...it });
  }
  writeCart({ area_id: areaId, area_name: areaName, items: [...map.values()] });
  return true;
}

export function useCart() {
  const [cart, setCart] = useState<Cart>(EMPTY);
  useEffect(() => {
    const f = () => setCart(readCart());
    f();
    window.addEventListener("btt-cart", f);
    window.addEventListener("storage", f);
    return () => { window.removeEventListener("btt-cart", f); window.removeEventListener("storage", f); };
  }, []);
  return cart;
}

export const cartTotal = (c: Cart) => c.items.reduce((s, i) => s + i.unit_cents * i.quantity, 0);
export const cartCount = (c: Cart) => c.items.reduce((s, i) => s + (i.type === "addon" ? 0 : i.quantity), 0);
