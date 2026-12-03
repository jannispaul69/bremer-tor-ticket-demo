import "@/app/pages.css";

/** Großer Bild-Kopf wie auf den Hausseiten, für Unterseiten (Gutscheine, Feiern, Fotos). */
export function PageHero({ kicker, title, text, image, accent, children, wall }: {
  kicker: string; title: string; text?: string; image?: string | null; accent?: string; children?: React.ReactNode; wall?: string[];
}) {
  return (
    <div className="hh-wrap">
      <section className="hh ph" style={{ ...(image ? { ["--hh-img" as string]: `url('${image}')` } : {}), ...(accent ? { ["--accent" as string]: accent } : {}) }}>
        {wall && wall.length >= 4 ? (
          <div className="ph-wall" aria-hidden>
            {[0, 1, 2].map((r) => (
              <div key={r} className={`ph-row ${r % 2 ? "rev" : ""}`}>
                {[...wall, ...wall].map((src, i) => <span key={i} style={{ backgroundImage: `url('${src}')` }} />)}
              </div>
            ))}
          </div>
        ) : <div className="hh-img" aria-hidden />}
        <div className="hh-shade" aria-hidden />
        <div className="hh-body">
          <span className="hs-kicker"><span className="hs-live" />{kicker}</span>
          <h1 className="hh-title ph-title">{title}</h1>
          {text && <p className="hh-tag ph-text">{text}</p>}
          {children && <div className="hs-cta">{children}</div>}
        </div>
      </section>
    </div>
  );
}
