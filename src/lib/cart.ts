"use client";
import { useEffect, useState } from "react";
import type { Cart, CartItem } from "./types";

// Warenkorb liegt im Browser. Preise hier sind nur Anzeige: die Datenbank rechnet beim Bestellen neu.
const KEY = "btt_cart_v1";
const EMPTY: Cart = { items: [] };

export function readCart(): Cart {
  try { const c = JSON.parse(localStorage.getItem(KEY) || "null"); return c?.items ? { items: c.items } : EMPTY; } catch { return EMPTY; }
}
export function writeCart(c: Cart) {
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch {}
  window.dispatchEvent(new Event("btt-cart"));
}
export function clearCart() { writeCart(EMPTY); }

export const itemKey = (i: CartItem) =>
  i.type === "ticket" ? `t:${i.category_id}` : i.type === "package" ? `p:${i.package_id}` : i.type === "addon" ? `a:${i.addon_id}:${i.event_id}`
    : `v:${i.amount_cents}:${i.design ?? ""}:${i.delivery ?? ""}:${i.recipient_name ?? ""}:${i.message ?? ""}:${i.ship_to ? Object.values(i.ship_to).join("|") : ""}`;

/** Fügt Positionen hinzu. Der Warenkorb darf Artikel mehrerer Häuser enthalten; beim Bestellen wird je Haus eine Bestellung angelegt. */
export function addToCart(houseId: string, houseName: string, items: CartItem[]) {
  const c = readCart();
  const map = new Map(c.items.map((i) => [itemKey(i), { ...i }]));
  for (const it of items) {
    const k = itemKey(it);
    const ex = map.get(k);
    if (ex) ex.quantity += it.quantity; else map.set(k, { ...it, house_id: houseId, house_name: houseName });
  }
  writeCart({ items: [...map.values()] });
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

export const cartTotal = (c: Cart) => c.items.reduce((s, i) => s + i.unit_cents * i.quantity, 0) + cartShipping(c);
/** Artikel nach Haus gruppiert (Reihenfolge wie im Warenkorb). */
export function cartGroups(c: Cart) {
  const g = new Map<string, { id: string; name: string; items: CartItem[] }>();
  for (const i of c.items) {
    const id = i.house_id ?? "?";
    if (!g.has(id)) g.set(id, { id, name: i.house_name ?? "", items: [] });
    g.get(id)!.items.push(i);
  }
  return [...g.values()];
}
export const VOUCHER_SHIPPING_CENTS = 390; // muss zu public.voucher_shipping_cents() passen
/** Porto: einmal je Haus-Bestellung mit Gutschein per Post. */
export const cartShipping = (c: Cart) => cartGroups(c).filter((g) => g.items.some((i) => i.type === "voucher" && i.delivery === "post")).length * VOUCHER_SHIPPING_CENTS;
export const cartCount = (c: Cart) => c.items.reduce((s, i) => s + (i.type === "addon" ? 0 : i.quantity), 0);
