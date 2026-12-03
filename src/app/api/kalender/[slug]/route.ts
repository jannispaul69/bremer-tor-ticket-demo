import { ics } from "@/lib/calendar";
import { calEventBySlug } from "@/lib/calendar-data";

// Einzelner Termin als .ics. Inline geöffnet fragt iPhone/Mac direkt „Zum Kalender hinzufügen“; ?download=1 lädt die Datei.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.replace(/\.ics$/, "");
  const e = await calEventBySlug(slug);
  if (!e) return new Response("Termin nicht gefunden", { status: 404 });
  const dl = new URL(req.url).searchParams.has("download");
  return new Response(ics([e]), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `${dl ? "attachment" : "inline"}; filename="${slug}.ics"`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
