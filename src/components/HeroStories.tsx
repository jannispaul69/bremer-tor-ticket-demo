"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, CalendarDays, MapPin, Ticket } from "lucide-react";
import { dateLong, eur, time } from "@/lib/format";
import { EventTitle } from "@/components/EventTitle";

export type HeroEvent = {
  slug: string; title: string; subtitle: string | null; image: string | null; starts_at: string; venue: string | null; city: string | null;
  from_cents: number; free_entry?: boolean; area: string; accent: string;
};

const DURATION = 6500;

function useCountdown(iso: string) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (now === null) return null;
  const ms = Math.max(0, new Date(iso).getTime() - now);
  return { d: Math.floor(ms / 864e5), h: Math.floor(ms / 36e5) % 24, m: Math.floor(ms / 6e4) % 60, s: Math.floor(ms / 1e3) % 60 };
}

/** Großer Einstieg im Story-Stil: die nächsten Veranstaltungen wechseln automatisch, antippen oder wischen blättert. */
export function HeroStories({ events, houses }: { events: HeroEvent[]; houses: number }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = events.length;
  const go = useCallback((d: number) => setI((x) => (x + d + n) % n), [n]);
  const start = useRef<{ x: number; y: number; t: number } | null>(null);

  const e = events[i];
  const cd = useCountdown(e.starts_at);
  if (!n) return null;

  const onDown = (ev: React.PointerEvent) => { start.current = { x: ev.clientX, y: ev.clientY, t: Date.now() }; setPaused(true); };
  const onUp = (ev: React.PointerEvent) => {
    setPaused(false);
    const s = start.current; start.current = null;
    if (!s) return;
    const dx = ev.clientX - s.x, dy = ev.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { go(dx < 0 ? 1 : -1); return; }
    // Kurzes Antippen am Rand blättert wie bei Stories
    if (Date.now() - s.t < 300 && Math.abs(dx) < 10 && Math.abs(dy) < 10 && !(ev.target as HTMLElement).closest("a,button")) {
      const r = (ev.currentTarget as HTMLElement).getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width;
      if (x < 0.3) go(-1); else if (x > 0.7) go(1);
    }
  };

  return (
    <section className="hs" style={{ ["--accent" as string]: e.accent }} aria-roledescription="Karussell" aria-label="Nächste Veranstaltungen"
      onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => setPaused(false)} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="hs-media" aria-hidden>
        {/* Hintergrund: dasselbe Plakat stark weichgezeichnet, damit die Farben des Motivs die ganze Fläche tragen */}
        <AnimatePresence initial={false}>
          <motion.div key={e.slug} className="hs-img" style={e.image ? { backgroundImage: `url('${e.image}')` } : undefined}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }} />
        </AnimatePresence>
        <div className="hs-glow" />
        <div className="hs-shade" />
        <div className="hs-grain" />
      </div>

      <div className="hs-bars" aria-hidden>
        {events.map((x, k) => (
          <button key={x.slug} type="button" tabIndex={-1} onClick={() => setI(k)} className="hs-bar">
            <i className={k < i ? "done" : k === i ? (paused ? "run paused" : "run") : ""} key={k === i ? `${i}-run` : k} style={{ animationDuration: `${DURATION}ms` }} onAnimationEnd={k === i && n > 1 ? () => go(1) : undefined} />
          </button>
        ))}
      </div>

      <div className="hs-top">
        <span className="hs-kicker"><span className="hs-live" />Jetzt im Vorverkauf</span>
      </div>

      <div className="hs-body">
        {/* Das Plakat selbst immer vollständig (16:9), damit Schrift im Motiv nicht abgeschnitten wird */}
        <div className="hs-poster" role="img" aria-label={`Plakat: ${e.title}`}>
          <AnimatePresence initial={false}>
            <motion.span key={e.slug} className="hs-poster-img" style={e.image ? { backgroundImage: `url('${e.image}')` } : undefined}
              initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              transition={{ opacity: { duration: 0.6 }, scale: { duration: 0.9, ease: [0.2, 0.8, 0.2, 1] } }} />
          </AnimatePresence>
        </div>
        <div className="hs-text">
        <AnimatePresence mode="wait">
          <motion.div key={e.slug} initial="in" animate="show" exit="out" variants={{ in: {}, show: { transition: { staggerChildren: 0.07 } }, out: {} }}>
            <motion.span className="hs-area" variants={fade}><i className="dot" style={{ background: e.accent }} />{e.area}</motion.span>
            <motion.h1 className="hs-title" variants={rise}><EventTitle title={e.title} /></motion.h1>
            {e.subtitle && <motion.p className="hs-sub" variants={fade}>{e.subtitle}</motion.p>}
            <motion.div className="hs-meta" variants={fade}>
              <span><CalendarDays size={15} />{dateLong(e.starts_at)} · {time(e.starts_at)} Uhr</span>
              {(e.venue || e.city) && <span><MapPin size={15} />{[e.venue, e.city].filter(Boolean).join(", ")}</span>}
              {e.free_entry ? <span className="show-sm-flex"><Ticket size={15} />Eintritt frei</span> : Number.isFinite(e.from_cents) && <span className="show-sm-flex"><Ticket size={15} />ab {eur(e.from_cents)}</span>}
            </motion.div>
            <motion.div className="hs-count" variants={fade} aria-label="Countdown">
              {(["d", "h", "m", "s"] as const).map((k) => (
                <span key={k}><b className="num">{cd ? String(cd[k]).padStart(2, "0") : "––"}</b><small>{{ d: "Tage", h: "Std", m: "Min", s: "Sek" }[k]}</small></span>
              ))}
            </motion.div>
          </motion.div>
        </AnimatePresence>
        <div className="hs-cta">
          <Link href={`/veranstaltung/${e.slug}`} className="btn pri hs-btn" onPointerDown={(ev) => ev.stopPropagation()}>
            {e.free_entry ? "Mehr erfahren" : "Tickets sichern"}{!e.free_entry && Number.isFinite(e.from_cents) && <span className="hs-price">ab {eur(e.from_cents)}</span>}<ArrowRight size={18} />
          </Link>
          <a href="#veranstaltungen" className="btn hs-ghost" onPointerDown={(ev) => ev.stopPropagation()}>Alle Events</a>
        </div>
        </div>
      </div>
    </section>
  );
}

const fade = { in: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.5 } }, out: { opacity: 0, y: -6, transition: { duration: 0.2 } } };
// Ohne Blur-Filter: ein (auch auf 0px) stehen gebliebener filter schneidet in Safari die Unterlängen ab und lässt die Schrift flackern.
const rise = { in: { opacity: 0, y: 28 }, show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.2, 0.8, 0.2, 1] as const } }, out: { opacity: 0, y: -10, transition: { duration: 0.2 } } };
