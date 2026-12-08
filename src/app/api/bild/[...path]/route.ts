import { fileResponse } from "@/lib/gallery";

export const runtime = "nodejs";

// Öffentliche Bilder aus dem Speicher (derzeit nur Lounge-Bilder, Ordner lounges/).
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const p = (await params).path.join("/");
  if (!/^lounges\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(p)) return new Response("Nicht gefunden", { status: 404 });
  return fileResponse(p, true);
}
