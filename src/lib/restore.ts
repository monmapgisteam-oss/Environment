/**
 * УСТГАСАН БҮРТГЭЛИЙГ ЛОГООС СЭРГЭЭХ (хэрэглэгч 2026-12-09: "1-5 hii", 4-р зүйл).
 *
 * Засварлагч устгахдаа логийн `detail.restore`-д бүртгэлийн засварлагдах атрибут, бүтэн
 * геометрийг (давхаргын SR, Esri JSON) бичнэ ({@link src/components/edit/data-editor.tsx}
 * `remove`). Лог хуудсанд "Сэргээх" дарахад тэр ачааллаар ШИНЭ бүртгэл нэмнэ — дугаар нь
 * шинэ. ⚠ `detail` талбар 4000 тэмдэгт тул том олон өнцөгтийн геометр БАГТАХГҮЙ —
 * тэгвэл `geometryDropped` ба сэргээх товч гарахгүй (геометргүй дүрс үүсгэхгүй).
 */
import { arcgisJson } from "@/lib/arcgis";
import { logEvent } from "@/lib/audit";

export type RestorePayload = {
  attributes: Record<string, unknown>;
  /** Esri JSON геометр (давхаргын SR-тэй), эсвэл `null` */
  geometry: unknown | null;
  geometryDropped?: boolean;
};

type ApplyEdits = { addResults?: { objectId?: number; success?: boolean; error?: { description?: string; message?: string } }[] };

/** `detail`-ээс сэргээх ачаалал — байхгүй, геометр нь хасагдсан бол `null` */
export function restorePayload(detail: unknown): RestorePayload | null {
  if (!detail || typeof detail !== "object") return null;
  const r = (detail as { restore?: RestorePayload }).restore;
  if (!r || typeof r !== "object" || !r.attributes) return null;
  if (r.geometryDropped || !r.geometry) return null;
  return r;
}

/** Нэмж сэргээнэ; шинэ дугаарыг буцаана. Логт `restore`. */
export async function restoreFromLog(layer: string, scope: string | null, payload: RestorePayload, fromOid: number | null): Promise<number> {
  const res = await arcgisJson<ApplyEdits>(`${layer}/applyEdits?f=json`, "Бүртгэл сэргээх", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ adds: JSON.stringify([{ attributes: payload.attributes, geometry: payload.geometry }]), rollbackOnFailure: "true" }),
  });
  const r = res.addResults?.[0];
  if (!r?.success || r.objectId == null) throw new Error(r?.error?.description ?? r?.error?.message ?? "серверээс хариу ирсэнгүй");
  logEvent({ kind: "edit", scope: scope ?? undefined, layer, oid: r.objectId, action: "restore", detail: { fields: payload.attributes, restoredFrom: fromOid } });
  return r.objectId;
}
