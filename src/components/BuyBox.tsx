"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { addToCart } from "@/lib/cart";
import { dateLong, eur, time } from "@/lib/format";
import type { Addon, Area, Category, CartItem, CategoryOffer, Package } from "@/lib/types";
import { trackNow } from "./Tracking";
import { visibleCategories } from "@/lib/earlybird";

function Stepper({ value, max, onChange, label }: { value: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label="weniger" disabled={value <= 0} onClick={() => onChange(Math.max(0, value - 1))}>−</button>
      <span aria-live="polite">{value}</span>
      <button type="button" aria-label="mehr" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </div>
  );
}

export function BuyBox({ eventId, eventTitle, area, categories: allCategories, addons, packages, availability, offers, maxPerOrder }: {
  eventId: string; eventTitle: string; area: Area; categories: Category[]; addons: Addon[]; packages: Package[];
  availability: Record<string, number>; offers?: Record<string, CategoryOffer>; maxPerOrder: number;
}) {
  const shown = visibleCategories(allCategories, offers);
  const categories = shown.map((x) => x.cat);
  const regularOf = Object.fromEntries(shown.filter((x) => x.regular).map((x) => [x.cat.id, x.regular!]));
  const router = useRouter();
  const [q, setQ] = useState<Record<string, number>>({});
  const [conflict, setConflict] = useState<string | null>(null);
  const ticketCount = categories.reduce((s, c) => s + (q[c.id] || 0), 0) + packages.reduce((s, p) => s + (q[p.id] || 0) * p.ticket_count, 0);
  const total = [...categories, ...packages, ...addons].reduce((s, x) => s + (q[x.id] || 0) * x.price_cents, 0);
  const left = maxPerOrder - ticketCount;

  const items = (): CartItem[] => [
    ...categories.filter((c) => q[c.id]).map((c) => ({ type: "ticket" as const, category_id: c.id, event_id: eventId, quantity: q[c.id], label: `${eventTitle} · ${regularOf[c.id] ? `${regularOf[c.id].name} (Early Bird)` : c.name}`, unit_cents: c.price_cents })),
    ...packages.filter((p) => q[p.id]).map((p) => ({ type: "package" as const, package_id: p.id, event_id: eventId, quantity: q[p.id], label: `${eventTitle} · ${p.name}`, unit_cents: p.price_cents })),
    ...addons.filter((a) => q[a.id]).map((a) => ({ type: "addon" as const, addon_id: a.id, event_id: eventId, quantity: q[a.id], label: `${a.name} · ${eventTitle}`, unit_cents: a.price_cents })),
  ];
  const add = (replace = false) => {
    if (!addToCart(area.id, area.name, items(), replace)) { setConflict("other"); return; }
    trackNow(area.tracking, { name: "AddToCart", value_cents: total, id: eventId, items: ticketCount });
    router.push("/warenkorb");
  };

  return (
    <div className="card pad stack">
      <h3>Tickets</h3>
      <div>
        {categories.map((c) => {
          const avail = availability[c.id] ?? 0;
          const max = Math.max(0, Math.min(avail, (q[c.id] || 0) + left));
          return (
            <div className="prod" key={c.id}>
              <div className="grow">
                <b>{regularOf[c.id] ? regularOf[c.id].name : c.name}</b>
                {c.description && <div className="muted" style={{ fontSize: ".85rem" }}>{c.description}</div>}
                <div className="row" style={{ gap: 8, marginTop: 2 }}>
                  <span>{eur(c.price_cents)}</span>
                  {regularOf[c.id] && regularOf[c.id].price_cents > c.price_cents && <s className="dim">{eur(regularOf[c.id].price_cents)}</s>}
                  {regularOf[c.id] && <span className="chip eb">Early Bird</span>}
                  {offers?.[c.id]?.state === "soon" && c.sale_starts_at ? <span className="chip">ab {dateLong(c.sale_starts_at)}, {time(c.sale_starts_at)} Uhr</span>
                    : offers?.[c.id]?.state === "ended" ? <span className="chip">Verkauf beendet</span>
                    : avail === 0 ? <span className="chip bad">ausverkauft</span> : avail <= 20 ? <span className="chip warn">nur noch {avail}</span> : null}
                </div>
                {regularOf[c.id] && (
                  <div className="dim" style={{ fontSize: ".8rem", marginTop: 2 }}>
                    {[c.sale_ends_at ? `bis ${dateLong(c.sale_ends_at)}, ${time(c.sale_ends_at)} Uhr` : null,
                      avail <= 50 && c.capacity < regularOf[c.id].capacity ? `nur noch ${avail} zum Early-Bird-Preis` : !c.sale_ends_at ? "solange der Vorrat reicht" : null,
                      `danach ${eur(regularOf[c.id].price_cents)}`].filter(Boolean).join(" · ")}
                  </div>
                )}
              </div>
              <Stepper label={c.name} value={q[c.id] || 0} max={max} onChange={(n) => setQ({ ...q, [c.id]: n })} />
            </div>
          );
        })}
      </div>

      {packages.length > 0 && (
        <>
          <h3>Pakete</h3>
          {packages.map((p) => {
            const avail = availability[p.category_id] ?? 0;
            const max = Math.floor(Math.min(avail, (q[p.id] || 0) * p.ticket_count + left) / p.ticket_count);
            return (
              <div className="prod" key={p.id}>
                <div className="grow"><b>{p.name}</b><div className="muted" style={{ fontSize: ".85rem" }}>{p.description}</div><span>{eur(p.price_cents)}</span></div>
                <Stepper label={p.name} value={q[p.id] || 0} max={Math.max(0, max)} onChange={(n) => setQ({ ...q, [p.id]: n })} />
              </div>
            );
          })}
        </>
      )}

      {addons.length > 0 && (
        <>
          <h3>Dazu buchen</h3>
          {ticketCount === 0 && <p className="dim" style={{ fontSize: ".85rem" }}>Erst Tickets wählen, dann Extras dazu buchen.</p>}
          {addons.map((a) => (
            <div className="prod" key={a.id} style={{ opacity: ticketCount ? 1 : .5 }}>
              <div className="grow"><b>{a.name}</b>{a.description && <div className="muted" style={{ fontSize: ".85rem" }}>{a.description}</div>}<span>{eur(a.price_cents)}{a.per_ticket ? " je Person" : ""}</span></div>
              <Stepper label={a.name} value={q[a.id] || 0} max={ticketCount ? (a.per_ticket ? ticketCount : 20) : 0} onChange={(n) => setQ({ ...q, [a.id]: n })} />
            </div>
          ))}
        </>
      )}

      <div className="sumline total"><span>Summe</span><span className="num">{eur(total)}</span></div>
      {conflict ? (
        <div className="notice stack">
          <span>Im Warenkorb liegen schon Tickets eines anderen Veranstalters. Jeder Veranstalter wird getrennt bezahlt.</span>
          <div className="row">
            <a className="btn sm" href="/warenkorb">Erst diese bezahlen</a>
            <button className="btn sm pri" type="button" onClick={() => add(true)}>Warenkorb leeren und diese nehmen</button>
          </div>
        </div>
      ) : (
        <button className="btn pri block" type="button" disabled={ticketCount === 0} onClick={() => add()}>In den Warenkorb</button>
      )}
      {ticketCount > 0 && !conflict && (
        <div className="buybar" role="region" aria-label="Auswahl">
          <div className="grow"><b className="num">{eur(total)}</b><span className="dim">{ticketCount} Ticket{ticketCount === 1 ? "" : "s"}</span></div>
          <button className="btn pri" type="button" onClick={() => add()}>In den Warenkorb</button>
        </div>
      )}
      <p className="dim" style={{ fontSize: ".8rem" }}>Keine Vorverkaufsgebühr. Tickets kommen sofort per E-Mail und liegen in „Mein Konto“.</p>
    </div>
  );
}
