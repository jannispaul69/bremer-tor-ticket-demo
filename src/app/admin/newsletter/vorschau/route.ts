import { requirePerm } from "@/lib/staff";
import { campaignHtml, loadNlEvents } from "@/lib/newsletter";
import { mailBrand } from "@/lib/mailBrand";

// Vorschau einer Aussendung im Browser (Formular „Vorschau“ öffnet das in einem neuen Tab).
export async function GET(req: Request) {
  const staff = await requirePerm("newsletter");
  const p = new URL(req.url).searchParams;
  const ids = p.getAll("event").filter((v) => /^[0-9a-f-]{36}$/i.test(v)).slice(0, 6);
  const area = staff.areas.find((a) => a.id === p.get("area_id"));
  const html = campaignHtml({
    subject: (p.get("subject") || "(ohne Betreff)").slice(0, 150), body: (p.get("body") || "").slice(0, 8000),
    events: await loadNlEvents(ids), first_name: staff.name, token: "0".repeat(32), accent: area?.accent, brand: await mailBrand(area?.id ?? null),
  });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" } });
}
