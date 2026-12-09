"use client";

import * as React from "react";
import { ExternalLink, Loader2, Paperclip, Trash2, Upload } from "lucide-react";
import { arcgisBlobUrl } from "@/lib/arcgis";
import { logEvent } from "@/lib/audit";

/*
  ХАВСРАЛТ — засварлагчийн маягтын доод хэсэг (хэрэглэгч 2026-12-09: "1-5 hii", 1-р зүйл).
  Хавсралт идэвхтэй давхарга (`capabilities.data.supportsAttachment` — 2026-12-09-нд
  82-оос хаг · хөвд · мөөг гурав) дээр сонгосон бүртгэлийн хавсралтыг жагсааж, зургийг
  нь харуулна; түгжээ тайлсан үед файл нэмэх, устгах.
  ⚠ Зургийг `arcgisBlobUrl`-ээр (токен DOM-д үлдэхгүй — хагийн зургийн дүрэм).
  ⚠ Нэмэх, устгах нь SDK-ийн `addAttachment` / `deleteAttachments` — токен нь
  засварлагчийн `installToken` interceptor-оор. Үйлдэл бүр логт (`attach` / `detach`).
  ⚠ SDK обьектыг зурагдалтын үед биш ЭФФЕКТ, ҮЙЛДЭЛД л ref-ээс уншина (`react-hooks/refs`).
*/
type Info = { id: number; name: string; contentType: string; size: number; url: string };
type RawInfo = Partial<Info>;
type EsriLayer = {
  queryAttachments(o: { objectIds: number[] }): Promise<Record<number, RawInfo[]>>;
  addAttachment(feature: unknown, form: FormData): Promise<{ error?: unknown } | undefined>;
  deleteAttachments(feature: unknown, ids: number[]): Promise<unknown>;
};
type Esri = { layer: EsriLayer; Graphic: new (p: { attributes: Record<string, unknown> }) => unknown } | null;

const msg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : fallback);

export function Attachments({ esri, oidField, oid, layerUrl, scope, canEdit }: { esri: React.RefObject<Esri>; oidField: string; oid: number; layerUrl: string; scope: string; canEdit: boolean }) {
  const [tick, setTick] = React.useState(0);
  const key = `${oid}:${tick}`;
  /* Уншсан үр дүн түлхүүртэйгээ — түлхүүр зөрвөл "уншиж байна" (эффектэд төлөв тэглэхгүй) */
  const [loaded, setLoaded] = React.useState<{ key: string; items: Info[] | null; error: string | null }>({ key: "", items: null, error: null });
  const [thumbs, setThumbs] = React.useState<Record<number, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [confirm, setConfirm] = React.useState<number | null>(null);
  const urls = React.useRef<string[]>([]);
  const items = loaded.key === key ? loaded.items : null;
  const loadError = loaded.key === key ? loaded.error : null;

  React.useEffect(() => {
    let alive = true;
    const layer = esri.current?.layer;
    if (!layer) return;
    layer
      .queryAttachments({ objectIds: [oid] })
      .then((res) => {
        if (!alive) return;
        const list: Info[] = (res?.[oid] ?? []).map((a) => ({ id: Number(a.id), name: String(a.name ?? ""), contentType: String(a.contentType ?? ""), size: Number(a.size ?? 0), url: String(a.url ?? "") }));
        setLoaded({ key, items: list, error: null });
        /* Зураг — blob хаягаар, дарааллаар (нэг зэрэг олон татахгүй) */
        void (async () => {
          for (const a of list) {
            if (!/^image\//.test(a.contentType)) continue;
            try {
              const u = await arcgisBlobUrl(a.url, a.name);
              if (!alive) {
                URL.revokeObjectURL(u);
                return;
              }
              urls.current.push(u);
              setThumbs((t) => ({ ...t, [a.id]: u }));
            } catch {}
          }
        })();
      })
      .catch((e: unknown) => alive && setLoaded({ key, items: null, error: msg(e, "Хавсралт уншигдсангүй") }));
    return () => {
      alive = false;
      for (const u of urls.current) URL.revokeObjectURL(u);
      urls.current = [];
    };
  }, [esri, oid, key]);

  const feature = () => {
    const e = esri.current;
    if (!e) throw new Error("Давхарга бэлэн биш");
    return new e.Graphic({ attributes: { [oidField]: oid } });
  };

  const open = async (a: Info) => {
    try {
      const u = thumbs[a.id] ?? (await arcgisBlobUrl(a.url, a.name, true));
      window.open(u, "_blank", "noopener");
    } catch (e: unknown) {
      setError(msg(e, "Нээгдсэнгүй"));
    }
  };

  const add = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("attachment", file, file.name);
      const r = await esri.current!.layer.addAttachment(feature(), fd);
      if (r?.error) throw r.error;
      logEvent({ kind: "edit", scope, layer: layerUrl, oid, action: "attach", detail: { name: file.name, size: file.size, type: file.type } });
      setThumbs({});
      setTick((t) => t + 1);
    } catch (e: unknown) {
      setError(`Хавсаргагдсангүй: ${msg(e, "алдаа")}`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (a: Info) => {
    setBusy(true);
    setError(null);
    try {
      const res = await esri.current!.layer.deleteAttachments(feature(), [a.id]);
      const r = (Array.isArray(res) ? res[0] : res) as { error?: unknown } | undefined;
      if (r?.error) throw r.error;
      logEvent({ kind: "edit", scope, layer: layerUrl, oid, action: "detach", detail: { name: a.name, size: a.size } });
      setConfirm(null);
      setThumbs({});
      setTick((t) => t + 1);
    } catch (e: unknown) {
      setError(`Устгагдсангүй: ${msg(e, "алдаа")}`);
    } finally {
      setBusy(false);
    }
  };

  const kb = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)} МБ` : `${Math.max(1, Math.round(n / 1024))} КБ`);

  return (
    <section className="pe-attach" aria-label="Хавсралт">
      <header>
        <Paperclip size={12} aria-hidden="true" />
        <span>ХАВСРАЛТ{items ? ` · ${items.length}` : ""}</span>
        {busy && <Loader2 size={12} className="animate-spin" />}
      </header>
      {items === null && !loadError && <p className="pe-attach-note">Уншиж байна…</p>}
      {items && items.length === 0 && <p className="pe-attach-note">Хавсралт байхгүй</p>}
      {items && items.length > 0 && (
        <ul>
          {items.map((a) => (
            <li key={a.id}>
              <button type="button" className="pe-attach-open" onClick={() => void open(a)} title={a.name}>
                {/* eslint-disable-next-line @next/next/no-img-element -- blob хаяг, next/image хамаарахгүй */}
                {thumbs[a.id] ? <img src={thumbs[a.id]} alt="" /> : <span className="pe-attach-file">{a.name.split(".").pop()?.toUpperCase().slice(0, 4)}</span>}
                <span className="pe-attach-name">{a.name}</span>
                <span className="pe-attach-size num">{kb(a.size)}</span>
                <ExternalLink size={11} aria-hidden="true" />
              </button>
              {canEdit &&
                (confirm === a.id ? (
                  <span className="pe-attach-confirm">
                    <button type="button" className="pe-danger" disabled={busy} onClick={() => void remove(a)}>
                      Устгах
                    </button>
                    <button type="button" className="pe-ghost" onClick={() => setConfirm(null)}>
                      Үгүй
                    </button>
                  </span>
                ) : (
                  <button type="button" className="pe-attach-del" title="Хавсралт устгах" aria-label="Хавсралт устгах" disabled={busy} onClick={() => setConfirm(a.id)}>
                    <Trash2 size={12} />
                  </button>
                ))}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <label className="pe-attach-add">
          <Upload size={12} aria-hidden="true" /> Файл хавсаргах
          <input
            type="file"
            hidden
            disabled={busy}
            onChange={(e) => {
              const input = e.target;
              void add(input.files?.[0]).then(() => {
                input.value = "";
              });
            }}
          />
        </label>
      )}
      {(error || loadError) && <p className="pe-err">{error ?? loadError}</p>}
    </section>
  );
}
