import Link from "next/link";
import QRCode from "qrcode";
import { ArrowLeft } from "lucide-react";
import { adminDb } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/mode";
import { canArea } from "@/lib/staff";
import { requireVipManage, type VipTable, type VipZone } from "@/lib/vip";
import { PrintButton } from "@/components/PrintButton";
import "@/app/vip.css";

// Aufsteller/Aufkleber mit QR-Code je Tisch zum Drucken (A4, 4 Karten je Seite).
export default async function VipQr({ searchParams }: { searchParams: Promise<{ ecke?: string; bereich?: string }> }) {
  const staff = await requireVipManage();
  const sp = await searchParams;
  const db = adminDb();
  let zq = db.from("vip_zones").select("*").eq("active", true).order("sort");
  if (sp.ecke && /^[0-9a-f-]{36}$/i.test(sp.ecke)) zq = zq.eq("id", sp.ecke);
  else {
    const a = staff.areas.find((x) => x.slug === sp.bereich);
    zq = zq.in("area_id", a ? [a.id] : staff.areas.map((x) => x.id));
  }
  const { data: zd } = await zq;
  const zones = ((zd ?? []) as VipZone[]).filter((z) => canArea(staff, z.area_id));
  const { data: ts } = zones.length
    ? await db.from("vip_tables").select("*").in("zone_id", zones.map((z) => z.id)).eq("active", true).order("sort").order("label")
    : { data: [] };
  const tables = (ts ?? []) as VipTable[];
  const base = siteUrl();
  const cards = await Promise.all(tables.map(async (t) => {
    const url = `${base}/tisch/${t.token}`;
    const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#111111", light: "#ffffff" } });
    return { t, url, svg, zone: zones.find((z) => z.id === t.zone_id)!, area: staff.areas.find((a) => a.id === t.area_id) };
  }));

  return (
    <>
      <div className="row between noprint">
        <div>
          <Link href="/admin/vip?ansicht=tische" className="dim row" style={{ gap: 6, textDecoration: "none", fontSize: ".88rem" }}><ArrowLeft size={15} />Ecken & Tische</Link>
          <h1>QR-Codes drucken</h1>
          <p className="muted" style={{ fontSize: ".88rem" }}>{cards.length} Tische. Vier Karten je A4-Seite, an der gestrichelten Linie schneiden. Am besten laminieren oder als Aufkleber drucken lassen.</p>
        </div>
        <PrintButton label="Drucken / PDF" />
      </div>
      {cards.length === 0 && <p className="muted">Keine aktiven Tische.</p>}
      <div className="qr-sheet">
        {cards.map(({ t, url, svg, zone, area }) => (
          <div key={t.id} className="qr-card" style={{ ["--accent" as string]: area?.accent ?? "#111" }}>
            <div className="qr-house">{area?.name} · VIP</div>
            <div className="qr-zone">{zone?.name}</div>
            <div className="qr-table">{t.label}</div>
            <div dangerouslySetInnerHTML={{ __html: svg }} />
            <div className="qr-cta">Scannen, bestellen oder Betreuer rufen</div>
            <div className="qr-sub">Kamera aufs Handy halten, keine App nötig</div>
            <div className="qr-url">{url.replace(/^https?:\/\//, "")}</div>
          </div>
        ))}
      </div>
    </>
  );
}
