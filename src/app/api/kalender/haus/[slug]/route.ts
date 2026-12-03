import { ics } from "@/lib/calendar";
import { calFeed } from "@/lib/calendar-data";

// Kalender-Abo: alle kommenden Termine eines Hauses (slug) oder aller Häuser ("alle"). Kalender laden das regelmäßig neu.
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.replace(/\.ics$/, "");
  const feed = await calFeed(slug === "alle" ? null : slug);
  if (!feed) return new Response("Haus nicht gefunden", { status: 404 });
  return new Response(ics(feed.events, { name: feed.name, refreshHours: 6 }), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `inline; filename="${slug}.ics"`, "Cache-Control": "public, max-age=900" },
  });
}
