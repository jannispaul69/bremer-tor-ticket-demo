"use client";
import { useState } from "react";
import { MapPin } from "lucide-react";

/** Karte erst nach Klick laden (Datenschutz: vorher keine Verbindung zu Google). */
export function MapEmbed({ query, label }: { query: string; label: string }) {
  const [on, setOn] = useState(false);
  const src = `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=15&output=embed`;
  return (
    <div className="map">
      {on ? (
        <iframe src={src} title={`Karte: ${label}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
      ) : (
        <button type="button" className="map-ph" onClick={() => setOn(true)}>
          <span className="map-pin"><MapPin size={22} /></span>
          <b>Karte anzeigen</b>
          <small>Lädt Google Maps. Dabei werden Daten an Google übertragen.</small>
        </button>
      )}
    </div>
  );
}
