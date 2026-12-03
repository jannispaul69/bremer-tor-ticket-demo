"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Auf dem Handy werden Tabellen als Karten gezeigt (siehe globals.css).
// Damit jede Zeile lesbar bleibt, bekommt jede Zelle die Spaltenüberschrift als data-label.
function label(root: ParentNode) {
  root.querySelectorAll<HTMLTableElement>(".tbl-wrap table").forEach((t) => {
    const heads: string[] = [];
    t.querySelectorAll("thead th").forEach((th) => {
      const span = (th as HTMLTableCellElement).colSpan || 1;
      for (let i = 0; i < span; i++) heads.push(th.textContent?.trim() ?? "");
    });
    if (!heads.length) return;
    t.querySelectorAll("tbody tr").forEach((tr) => {
      let i = 0;
      Array.from(tr.children).forEach((td) => {
        const h = heads[i];
        if (h && !td.hasAttribute("data-label")) td.setAttribute("data-label", h);
        i += (td as HTMLTableCellElement).colSpan || 1;
      });
    });
  });
}

export function TableLabels() {
  const path = usePathname();
  useEffect(() => {
    label(document);
    const mo = new MutationObserver(() => label(document));
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [path]);
  return null;
}
