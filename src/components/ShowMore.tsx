"use client";
import { Children, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

const DESKTOP = 8;
const MOBILE = 4;
const isMobile = () => typeof window !== "undefined" && window.matchMedia("(max-width: 720px)").matches;

/**
 * Zeigt zuerst nur einige Veranstaltungen (Desktop 8 = zwei Reihen, Handy 4) und deckt per Button schrittweise weitere auf.
 * Bis zum ersten Klick regelt CSS die Handy-Grenze, damit beim Laden nichts springt.
 */
export function ShowMore({ children, className = "events" }: { children: ReactNode; className?: string }) {
  const items = Children.toArray(children);
  const [count, setCount] = useState<number | null>(null);
  const total = items.length;
  const visible = count === null ? items.slice(0, DESKTOP) : items.slice(0, count);
  const rest = count === null ? null : total - count;

  const more = () => {
    const step = isMobile() ? MOBILE : DESKTOP;
    setCount((c) => Math.min(total, (c ?? step) + step));
  };

  return (
    <>
      <div className={`${className} showmore${count === null ? " capped" : ""}`}>{visible}</div>
      {(count === null ? total > MOBILE : (rest ?? 0) > 0) && (
        <div className={`showmore-foot${count === null && total <= DESKTOP ? " only-sm" : ""}`}>
          <button type="button" className="btn showmore-btn" onClick={more}>
            Mehr anzeigen
            <span className="showmore-n">
              {count === null ? <><span className="hide-sm">{total - DESKTOP}</span><span className="show-sm">{total - MOBILE}</span></> : rest} weitere
            </span>
            <ChevronDown size={16} />
          </button>
        </div>
      )}
    </>
  );
}
