import type { Metadata } from "next";
import { Suspense } from "react";
import { Checkout } from "@/components/Checkout";

export const metadata: Metadata = { title: "Warenkorb", robots: { index: false } };

export default function CartPage() {
  return <Suspense><Checkout /></Suspense>;
}
