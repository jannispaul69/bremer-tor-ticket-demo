"use server";
import { revalidatePath } from "next/cache";
import { adminDb } from "@/lib/supabase/admin";
import { accessByToken, removeFiles } from "@/lib/gallery";

/** Fotograf/in löscht ein eigenes Bild, solange es noch nicht freigegeben ist. */
export async function deleteOwnPhoto(f: FormData) {
  const token = String(f.get("token") ?? "");
  const a = await accessByToken(token);
  if (!a?.usable) return;
  const db = adminDb();
  const { data: p } = await db.from("photos").select("id, path, thumb_path, status").eq("id", String(f.get("id"))).eq("access_id", a.id).maybeSingle();
  if (!p || p.status === "approved") return;
  await db.from("photos").delete().eq("id", p.id);
  await removeFiles([p.path, p.thumb_path]);
  revalidatePath(`/fotograf/${token}`);
}
