import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { can, getStaff } from "@/lib/staff";
import { MAX_FULL_BYTES, putFile, sniffImage } from "@/lib/gallery";
import { loungeImageUrl } from "@/lib/lounges";

export const runtime = "nodejs";
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

/** Lounge-Bild hochladen (Verwaltung, Recht „tables“). Antwort: { url } */
export async function POST(req: Request) {
  const staff = await getStaff();
  if (!staff || !can(staff, "tables")) return NextResponse.json({ error: "Keine Berechtigung." }, { status: 403 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Keine Datei." }, { status: 400 });
  if (file.size > MAX_FULL_BYTES) return NextResponse.json({ error: "Bild zu groß (max. 12 MB)." }, { status: 413 });
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniffImage(buf);
  if (!type) return NextResponse.json({ error: "Bitte JPG, PNG oder WebP hochladen." }, { status: 415 });
  const path = `lounges/${randomUUID()}.${EXT[type]}`;
  await putFile(path, buf, type);
  return NextResponse.json({ url: loungeImageUrl(path) });
}
