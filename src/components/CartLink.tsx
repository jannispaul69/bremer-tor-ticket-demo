"use client";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { cartCount, useCart } from "@/lib/cart";

export function CartLink() {
  const cart = useCart();
  const n = cartCount(cart) || cart.items.length;
  return (
    <Link href="/warenkorb" className="cartlink" aria-label={`Warenkorb${n ? `, ${n} Artikel` : ""}`}>
      <ShoppingBag size={18} strokeWidth={1.9} /><span className="cart-txt">Warenkorb</span>{n > 0 && <span className="cartcount">{n}</span>}
    </Link>
  );
}
