"use client";
import Link from "next/link";
import { cartCount, useCart } from "@/lib/cart";

export function CartLink() {
  const cart = useCart();
  const n = cartCount(cart) || cart.items.length;
  return (
    <Link href="/warenkorb" className="cartlink">
      Warenkorb{n > 0 && <span className="cartcount">{n}</span>}
    </Link>
  );
}
