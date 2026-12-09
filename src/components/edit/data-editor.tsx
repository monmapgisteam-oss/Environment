"use client";

/* eslint-disable @typescript-eslint/no-explicit-any -- Esri SDK нь CDN-ээс AMD-ээр ирдэг тул төрөлгүй */

import * as React from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Crosshair,
  EyeOff,
  Loader2,
  Lock,
  MapPin,
  MapPinOff,
  MapPinPlus,
  MousePointer2,
  PencilLine,
  Plus,
  X,
  PenTool,
  RotateCcw,
  Pin,
  Search,
  Shapes,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { esriModules } from "@/lib/arcgis-sdk";
import { getToken } from "@/lib/auth";
import { logEvent, readLastEdit } from "@/lib/audit";
import { Attachments } from "./attachments";
import { BulkEdit } from "./bulk-edit";
import { getDepartment } from "@/lib/departments";
import type { EditForm, EditTarget } from "@/lib/edit-targets";
import { isSystemField, officialLabel } from "@/lib/portal-layers";
import { cn, num } from "@/lib/utils";
import { BASEMAPS, WellsMap, defaultBasemap, type Basemap, type Extent, type MapOverlay } from "@/components/wells/map";
import { BasemapGallery } from "@/components/map/basemap-gallery";
import { OffDistrictLegend, mismatchPin, useUbDistricts } from "@/components/map/off-district";
import { UB_DISTRICTS, canonDistricts, offText } from "@/lib/district-check";
import { districtAt } from "@/lib/ub-districts";
import { DISTRICT_CODE, installToken, layerUrl, loadMapData, placeAt, reason, type MapData, type Place } from "./esri-edit";
import { EditorHead, type EditSource } from "./editor-head";
import { AddField } from "./add-field";
import { ColumnMenu, DeleteFieldDialog, type ColumnMenuState } from "./column-menu";
import { DECOR, lookDataOf, lookFor, type Look, type MapProps } from "./looks";

/*
  ӨГӨГДӨЛ ЗАСАХ ЦОНХ — зургаан хэлтсийн бүх давхаргад нэг загвар (хэрэглэгч
  2026-10-21; саармагжуулалт дээр туршиж баталсны дараа — "bolson bn").

  · ЗУРАГ нь самбарынх ({@link WellsMap}) — тэмдэг, суурь зураг, хил ижил;
    давхарга бүрийн онцлог (`form.map`, `EditTarget.color`).
  · Зургийн дээд буланд хэрэгсэл: "Сонгох" · "Цэг нэмэх" (цэгэн давхарга) эсвэл
    "Дүрс зурах" (олон өнцөгт, шугам — Esri `SketchViewModel`).
  · Зургийн доор БҮРТГЭЛИЙН ХҮСНЭГТ — мөр дээр хулгана очиход бүртгэл ШАРААР
    тодорно (`hotMark`), дарахад сонгогдож ойртоно. Том давхаргад сүүлийн
    `TABLE_LIMIT` бүртгэл, хайлт нь СЕРВЕР дээр.
  · Баруун талд маягт: дээр нь БАЙРШИЛ (цэг — уртраг, өргөрөг; дүрс — талбай,
    урт), дүүрэг · хороо автоматаар; доор нь хэрэглэгч бөглөх талбарууд.
  · ХУУЧИН БҮРТГЭЛ ТҮГЖЭЭТЭЙ — "Засварлах" дарахад сануулга, баталгаажуулсны
    дараа л засагдана.

  ⚠ ХЭРЭГЛЭГЧ БӨГЛӨХГҮЙ ТАЛБАР ГАРАХГҮЙ: системийн (`isSystemField`),
  засварлах боломжгүй, засварлагч мөрдөх, координатын (геометрээс), засаг
  захиргааны (байршлаас) ба бүртгэлийн `form.hide`.
  ⚠ Геометр давхаргын өөрийн координатын систем рүү `projectOperator`-оор;
  шинэчлэхэд ЗӨВХӨН өөрчлөгдсөн талбар илгээгдэнэ.
*/

export type Kind = "string" | "number" | "integer" | "date" | "select";
export type Field = {
  name: string;
  label: string;
  kind: Kind;
  length?: number;
  required: boolean;
  options?: { code: string | number; name: string }[];
  wide: boolean;
};
type Row = { oid: number; lon: number | null; lat: number | null; a: Record<string, unknown> };
type Geo = "point" | "polygon" | "polyline";
type PlaceSpec = { district?: string; khoroo?: string; khorooNum?: boolean; code?: string };
type Meta = {
  url: string;
  oidField: string;
  displayField: string | null;
  fields: Field[];
  geo: Geo;
  coords: { lon: string; lat: string } | null;
  place: PlaceSpec | null;
  canAdd: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  count: number;
  pageSize: number;
  /** Давхаргын БҮХ талбар — "Мөр нэмэх"-д давхардлаас сэргийлнэ */
  allFields: { name: string; alias: string }[];
  /** Давхарга хавсралт (зураг, файл) дэмждэг эсэх — маягтад "Хавсралт" хэсэг */
  attachments: boolean;
};
/** `p` — олон хэсэгтэй дүрсийн ХЭСГИЙН дугаар (цагираг, зам); өгөөгүй бол 0 */
type Vert = { lon: string; lat: string; p?: number };
const partOf = (v: Vert) => v.p ?? 0;
/** Цэг цагирагийн ДОТОР уу — олон цагирагт дүрсэнд дотор нь орсон цагираг НҮХ (цагийн зүүний эсрэг) */
function inRing(pt: number[], ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Шинэ дүрсийн хоосон мөрийн тоо — талбайд дөрвөн булан, шугамд хоёр үзүүр */
const EMPTY_VERTS: Record<Geo, number> = { point: 0, polygon: 4, polyline: 2 };
/** Булангийн хүснэгтийн дээд хязгаар — 100 м-ийн зурвас 741 цагираг, 100 мянган оройтой (хүснэгт болохгүй) */
const VERT_MAX = 400;
const emptyVerts = (geo: Geo): Vert[] => Array.from({ length: EMPTY_VERTS[geo] }, () => ({ lon: "", lat: "" }));

type Draft = {
  oid: number | null;
  values: Record<string, string>;
  orig: Record<string, string>;
  /** Цэг — WGS84 бичвэр */
  lon: string;
  lat: string;
  /** Дүрс — зургийн (Web Mercator) Esri геометр */
  geom: any | null;
  /**
   * Дүрсийн БУЛАНГИЙН ЦЭГ (WGS84 бичвэр) — гараас бичихэд дүрс өөрөө
   * зурагдана, зурахад эндээс уншигдана. Олон хэсэгтэй дүрст `null`.
   */
  verts: Vert[] | null;
  measure: string | null;
  moved: boolean;
  place: Place | null | "loading" | undefined;
  /** Хуучин бүртгэл анх ТҮГЖЭЭТЭЙ — сануулгыг баталгаажуулсны дараа л засагдана */
  locked: boolean;
  /**
   * БҮРТГЭСЭН ДҮҮРЭГ (цэгэн давхарга) — жагсаалтаас сонгоно, гараас бичихгүй (хэрэглэгч
   * 2026-11-20: "duuregiin neriig solih … domain shig … ner bichigui songono"). Утга нь
   * {@link UB_DISTRICTS}-ийн нэр; хоосон — бүртгэгдээгүй эсвэл танигдаагүй бичиглэл (`distRaw`).
   */
  dist: string;
  distOrig: string;
  distRaw: string;
};

const TABLE_LIMIT = 500;
/** Логийн цаг — "2026.12.09 14:32" */
const stamp = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
/* Баганын тохиргоо — нуусан, тогтоосон; давхарга тус бүрээр `localStorage` */
type ColPrefs = { hidden: string[]; frozen: string[] };
const NO_PREFS: ColPrefs = { hidden: [], frozen: [] };
function readColPrefs(key: string | null): ColPrefs {
  if (!key) return NO_PREFS;
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return v && Array.isArray(v.hidden) && Array.isArray(v.frozen) ? v : NO_PREFS;
  } catch {
    return NO_PREFS;
  }
}
const EDITOR_FIELD = /^(Creator|Editor|CreationDate|EditDate|created_(user|date)|last_edited_(user|date))$/i;
/* Шейпфайлын 10 тэмдэгтэд тасарсан нэр ("уртра", "өргөр") ч орно */
const LON_FIELD = /^(уртра(г)?|уртраг__x__wgs84_|longitude|lon_?dd)$/i;
const LAT_FIELD = /^(өргөр(өг)?|өргөрөг__y__wgs84_|latitude|lat_?dd)$/i;
/** Координатын эх бичвэр (`уртраг_эх_бичлэг`) — хэрэглэгч бөглөхгүй */
const COORD_TEXT = /^(уртраг|өргөрөг).*эх/i;
const DISTRICT_FIELD = /^(duureg|дүүрэг|district|сум__дүүрэг)$/i;
const KHOROO_FIELD = /^(horoo|khoroo|хороо|баг__хороо|khorooid)$/i;
const CODE_FIELD = /^kh_mon$/i;
/** Орон зайн нэгтгэлийн үлдэц (`join_count_1`, `target_fid_1`, `F_`) */
const JOIN_FIELD = /^((join_count|target_fid|orig_fid|join_fid)(_\d+)?|f_)$/i;
/** KML-ээс хөрвүүлсэн давхаргын үлдэц — хэрэглэгч бөглөхгүй */
const KML_FIELD = /^(SymbolID|AltMode|Base|Clamped|Extruded|Snippet|PopupInfo|Folder|FolderPath)$/i;
const NUMERIC = new Set(["double", "single", "integer", "small-integer", "big-integer"]);

function kindOf(f: any): Kind | null {
  if (f.domain?.type === "coded-value") return "select";
  switch (f.type) {
    case "string":
      return "string";
    case "double":
    case "single":
      return "number";
    case "integer":
    case "small-integer":
    case "big-integer":
      return "integer";
    case "date":
    case "date-only":
      return "date";
    default:
      return null;
  }
}

/** Координатын талбар — бүртгэлийн `form.coords`, эс бөгөөс нэр, alias-аар (зөвхөн цэгэн давхаргад) */
function coordsOf(layer: any, form: EditForm | undefined, geo: Geo) {
  if (form?.coords) return form.coords;
  if (geo !== "point") return null;
  const find = (re: RegExp, word: RegExp) =>
    (layer.fields ?? []).find((f: any) => NUMERIC.has(f.type) && f.editable && (re.test(f.name) || word.test(f.alias ?? "")))?.name;
  const lon = find(LON_FIELD, /^уртра(г)?(\s*\(.*\))?$/i);
  const lat = find(LAT_FIELD, /^өргөр(өг)?(\s*\(.*\))?$/i);
  return lon && lat ? { lon, lat } : null;
}

/**
 * Засаг захиргааны талбар — байршлаас бөглөгдөнө. ЗӨВХӨН ЦЭГЭН давхаргад
 * (эсвэл бүртгэлийн `form.place`): олон өнцөгт олон дүүрэгт хамаарч болно
 * (ТХГН — "Баянзүрх, Налайх …"), тэнд хэрэглэгч өөрөө бөглөнө.
 */
function placeOf(layer: any, form: EditForm | undefined, geo: Geo): PlaceSpec | null {
  if (!form?.place && geo !== "point") return null;
  const fields: any[] = layer.fields ?? [];
  const by = (re: RegExp, ok: (f: any) => boolean = () => true) =>
    fields.find((f) => f.editable && re.test(f.name) && ok(f));
  const spec = form?.place ?? {
    district: by(DISTRICT_FIELD, (f) => f.type === "string" && !/төсөл/i.test(f.alias ?? ""))?.name,
    khoroo: by(KHOROO_FIELD, (f) => f.type === "string" || NUMERIC.has(f.type))?.name,
    code: by(CODE_FIELD, (f) => f.type === "string")?.name,
  };
  if (!spec.district && !spec.khoroo && !spec.code) return null;
  const k = spec.khoroo ? fields.find((f) => f.name === spec.khoroo) : null;
  return { ...spec, khorooNum: Boolean(k && NUMERIC.has(k.type)) };
}

function formFields(layer: any, form: EditForm | undefined, coords: Meta["coords"], place: PlaceSpec | null): Field[] {
  const skip = new Set([coords?.lon, coords?.lat, place?.district, place?.khoroo, place?.code].filter(Boolean) as string[]);
  const out: Field[] = [];
  for (const f of layer.fields ?? []) {
    if (!f.editable || f.type === "oid" || f.type === "global-id" || f.type === "geometry") continue;
    if (skip.has(f.name) || isSystemField(f.name, f.alias ?? "") || EDITOR_FIELD.test(f.name) || KML_FIELD.test(f.name) || JOIN_FIELD.test(f.name)) continue;
    if (coords && COORD_TEXT.test(f.name)) continue;
    if (form?.hide?.test(f.name)) continue;
    const kind = kindOf(f);
    if (!kind) continue;
    out.push({
      name: f.name,
      label: officialLabel(f.alias || f.name),
      kind,
      length: f.length,
      required: f.nullable === false,
      options: kind === "select" ? f.domain.codedValues.map((c: any) => ({ code: c.code, name: c.name })) : undefined,
      wide: kind === "string" && (f.length ?? 0) > 60,
    });
  }
  return out;
}

const text = (v: unknown, kind: Kind): string => {
  if (v == null) return "";
  if (kind === "date") return Number.isFinite(Number(v)) ? new Date(Number(v)).toISOString().slice(0, 10) : "";
  return String(v);
};

/** Маягтын утга → давхаргын утга; алдаатай бол мэдэгдэл */
function parse(f: Field, s: string): { value: unknown; error?: string } {
  const t = s.trim();
  if (!t) return f.required ? { value: null, error: "Заавал бөглөнө" } : { value: null };
  if (f.kind === "number" || f.kind === "integer") {
    const n = Number(t.replace(",", "."));
    if (!Number.isFinite(n)) return { value: null, error: "Тоон утга биш" };
    if (f.kind === "integer" && !Number.isInteger(n)) return { value: null, error: "Бүхэл тоо байна" };
    return { value: n };
  }
  if (f.kind === "date") {
    const ms = Date.parse(`${t}T00:00:00Z`);
    return Number.isFinite(ms) ? { value: ms } : { value: null, error: "Огноо буруу" };
  }
  if (f.kind === "select") {
    const opt = f.options?.find((o) => String(o.code) === t);
    return { value: opt ? opt.code : t };
  }
  if (f.length && t.length > f.length) return { value: null, error: `${f.length} тэмдэгтээс урт` };
  return { value: t };
}

const coord = (s: string, lo: number, hi: number) => {
  const n = Number(s.trim().replace(",", "."));
  return s.trim() && Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};
const LON = [87, 120] as const;
const LAT = [41, 52.5] as const;

const sampleOf = (rows: Row[], name: string) =>
  rows.map((r) => r.a[name]).find((v) => typeof v === "string" && v.trim()) as string | undefined;

/** Дүүргийн нэр → давхаргын ОДОО БАЙГАА бичиглэл ("СХД" / "Сонгинохайрхан" / "Сонгинохайрхан дүүрэг") */
function districtValue(name: string, field: string, rows: Row[]): string {
  const s = sampleOf(rows, field)?.trim();
  return s && /^[А-ЯӨҮЁ]{2,3}$/.test(s) ? (DISTRICT_CODE[name] ?? name) : s && !/дүүрэг$/i.test(s) ? name : `${name} дүүрэг`;
}

/** Байршлын дүүрэг (`placeAt`) → {@link UB_DISTRICTS}-ийн нэр */
const canonName = (v: string) => canonDistricts(v)?.[0] ?? v;

/** Хадгалах утга — тухайн давхаргын ОДОО БАЙГАА бичиглэлийг дагана */
function placeAttrs(p: Place | null, spec: PlaceSpec, rows: Row[]): Record<string, unknown> {
  const sample = (name: string) => sampleOf(rows, name);
  const out: Record<string, unknown> = {};
  if (spec.district) out[spec.district] = p ? districtValue(p.district, spec.district, rows) : null;
  if (spec.khoroo) {
    const k = p?.khoroo ?? null;
    const s = sample(spec.khoroo)?.trim();
    out[spec.khoroo] =
      k == null ? null : spec.khorooNum ? k : s && /^\d+$/.test(s) ? (s.length === 2 ? String(k).padStart(2, "0") : String(k)) : `${k}-р хороо`;
  }
  if (spec.code) out[spec.code] = p?.code ?? null;
  return out;
}

/*
  ХЭМЖЭЭ ӨӨРЧЛӨХ (хэрэглэгч 2026-10-21: "baruun bolon doorh paneliig resize
  hiideg bolgo"): баруун маягтын өргөн, доорх хүснэгтийн өндөр. Утга нь CSS
  хувьсагчид (`--pe-form-w`, `--pe-table-h`) шууд бичигдэнэ — чирэх бүрд
  React дахин зурахгүй (хажуугийн зурвасын `--rail-w`-тэй нэг зарчим);
  `localStorage`-д хадгалагдаж, давхар товшилт анхныхад буцаана.
*/
const SIZE_KEYS = {
  col: { css: "--pe-form-w", store: "pe.formw" },
  row: { css: "--pe-table-h", store: "pe.tableh" },
} as const;

function Splitter({ axis, body }: { axis: "col" | "row"; body: React.RefObject<HTMLDivElement | null> }) {
  const k = SIZE_KEYS[axis];
  const start = (e: React.PointerEvent<HTMLDivElement>) => {
    const root = body.current;
    if (!root || e.button !== 0) return;
    const form = root.querySelector<HTMLElement>(".pe-form");
    const main = root.querySelector<HTMLElement>(".pe-main");
    const table = root.querySelector<HTMLElement>(".pe-table");
    if (!form || !main || !table) return;
    e.preventDefault();
    const handle = e.currentTarget;
    handle.classList.add("is-drag");
    /* Чирэх явцад зургийн (Esri) курсор, сонголт ажиллахгүй */
    document.body.style.cursor = axis === "col" ? "col-resize" : "row-resize";
    document.body.style.userSelect = "none";
    const x0 = e.clientX;
    const y0 = e.clientY;
    const w0 = form.getBoundingClientRect().width;
    const h0 = table.getBoundingClientRect().height;
    const W = root.getBoundingClientRect().width;
    const H = main.getBoundingClientRect().height;
    let value = "";
    const move = (ev: PointerEvent) => {
      const n =
        axis === "col"
          ? Math.min(Math.max(w0 + (x0 - ev.clientX), 300), W - 420)
          : Math.min(Math.max(h0 + (y0 - ev.clientY), 120), H - 160);
      value = `${Math.round(n)}px`;
      root.style.setProperty(k.css, value);
    };
    const up = () => {
      handle.classList.remove("is-drag");
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      try {
        if (value) localStorage.setItem(k.store, value);
      } catch {}
    };
    /* Цонхон дээр (capture) — хулгана зураг, хүснэгт дээгүүр гарсан ч дагана */
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  };
  const reset = () => {
    body.current?.style.removeProperty(k.css);
    try {
      localStorage.removeItem(k.store);
    } catch {}
  };
  return (
    <div
      role="separator"
      aria-orientation={axis === "col" ? "vertical" : "horizontal"}
      className={cn("pe-split", axis === "col" ? "is-col" : "is-row")}
      onPointerDown={start}
      onDoubleClick={reset}
      aria-label={axis === "col" ? "Маягтын өргөн" : "Хүснэгтийн өндөр"}
    />
  );
}

/** Цэгийн эргэн тойрон ~400 м — сонгосон цэг рүү ойртох хүрээ */
const around = (lon: number, lat: number): Extent => [lon - 0.004, lat - 0.0027, lon + 0.004, lat + 0.0027];
/** Дүрсийн хүрээ — жижиг дүрсэд ч ~200 м-ээс багагүй */
const padBox = ([w, s, e, n]: Extent): Extent => {
  const dx = Math.max((e - w) * 0.15, 0.0015);
  const dy = Math.max((n - s) * 0.15, 0.001);
  return [w - dx, s - dy, e + dx, n + dy];
};

const placeText = (p: Place) => [`${p.district} дүүрэг`, p.khoroo != null ? `${p.khoroo}-р хороо` : null].filter(Boolean).join(" · ");

const UNIT: Record<Geo, string> = { point: "цэг", polygon: "талбай", polyline: "шугам" };

/** SQL-ийн бичвэр — хашилтыг давхарлана */
const sq = (s: string) => s.replace(/'/g, "''");

export function DataEditor({
  source,
  targets,
  startAdd,
  onClose,
}: {
  source: EditSource;
  targets: EditTarget[];
  /** "Шинэ бүртгэл нэмэх" товчоор нээгдсэн — бэлэн болмогц шууд нэмэх горимд орно. */
  startAdd?: boolean;
  onClose: (changed: boolean) => void;
}) {
  const esri = React.useRef<any>(null);
  const changed = React.useRef(false);
  const placeAc = React.useRef<AbortController | null>(null);
  const mapBox = React.useRef<HTMLDivElement>(null);
  const body = React.useRef<HTMLDivElement>(null);

  const [active, setActive] = React.useState(0);
  const target = targets[active];
  const [meta, setMeta] = React.useState<Meta | null>(null);
  const [mapData, setMapData] = React.useState<MapData | null>(null);
  /** Зураг дээр сонгосон бүртгэл — хүснэгт түүн рүү гүйнэ */
  const scrollTo = React.useRef<number | null>(null);
  const [rows, setRows] = React.useState<Row[]>([]);
  const [matched, setMatched] = React.useState(0);
  const [status, setStatus] = React.useState<"loading" | "ready">("loading");
  const [error, setError] = React.useState<string | null>(null);
  const [mode, setMode] = React.useState<"select" | "add" | "move" | "draw" | "reshape">("select");
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [hover, setHover] = React.useState<number | null>(null);
  const [query, setQuery] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  /* `action` — мэдэгдлийн хажуугийн товч: устгасны дараах "Сэргээх", зэрэг засварын "Дахин унших" */
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string; action?: { label: string; run: () => void } } | null>(null);
  /*
    СҮҮЛД ХЭН, ХЭЗЭЭ ЗАССАН (2026-12-09) — манай логоос ({@link readLastEdit}): порталын давхаргуудад
    Esri-ийн засварлагч мөрдөх талбар байхгүй. Сонгосон бүртгэл солигдох бүрд асууна; олдохгүй бол мөргүй.
  */
  const [lastEdit, setLastEdit] = React.useState<{ oid: number; username: string; at: number } | null>(null);
  /* ОЛНООР ЗАСАХ — хүснэгтийн чагт (`picks`), баруун маягт (`bulk`) ({@link BulkEdit}) */
  const [picks, setPicks] = React.useState<Set<number>>(() => new Set());
  const [bulk, setBulk] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [confirmDel, setConfirmDel] = React.useState(false);
  const [confirmEdit, setConfirmEdit] = React.useState(false);
  const [basemap, setBasemap] = React.useState<Basemap>(() => defaultBasemap());
  const [focus, setFocus] = React.useState<Extent | null>(null);
  const [mapKey, setMapKey] = React.useState(0);
  /* Самбарын зургийн хэв ({@link lookFor}) ба түүний чимэглэл, нэмэлт давхарга */
  const [look, setLook] = React.useState<Look | null>(null);
  const [decor, setDecor] = React.useState<{ shapes: GeoJSON.Feature[]; labelZoom?: number } | null>(null);
  const [overlays, setOverlays] = React.useState<MapOverlay[] | undefined>(undefined);
  const [zoom, setZoom] = React.useState(0);
  const [basemapUser, setBasemapUser] = React.useState(false);
  /* "Мөр нэмэх"-ийн дараа давхаргыг дахин уншина */
  const [reload, setReload] = React.useState(0);
  /*
    Баганын тохиргоо (нуусан, тогтоосон) — давхарга тус бүрээр `localStorage`,
    зурагдалтад шууд уншина (`readColPrefs`), өөрчлөлтийг `colOverride` барина;
    баруун товшилтын цэс ({@link ColumnMenu}) ба талбар устгах цонх. Энэ сессэд
    "Мөр нэмэх"-ээр нэмсэн талбарын нэр `added`-д — устгахад сануулгагүй.
  */
  const [colOverride, setColOverride] = React.useState<{ key: string; prefs: ColPrefs } | null>(null);
  const [added, setAdded] = React.useState<string[]>([]);
  const [menu, setMenu] = React.useState<ColumnMenuState | null>(null);
  const [delField, setDelField] = React.useState<{ name: string; label: string } | null>(null);
  const tableRef = React.useRef<HTMLTableElement>(null);

  /* Хадгалсан хэмжээ — эхний зурагдалтаас өмнө */
  React.useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    for (const k of Object.values(SIZE_KEYS)) {
      try {
        const v = localStorage.getItem(k.store);
        if (v) el.style.setProperty(k.css, v);
      } catch {}
    }
  }, []);

  /* Хүснэгт — сүүлийн `TABLE_LIMIT` бүртгэл; хайлт сервер дээр */
  const loadRows = React.useCallback(async (q: string, m: Meta) => {
    const e = esri.current;
    if (!e?.layer) return [] as Row[];
    const t = q.trim();
    let where = "1=1";
    if (t) {
      const parts = m.fields.filter((f) => f.kind === "string").map((f) => `UPPER(${f.name}) LIKE '%${sq(t.toUpperCase())}%'`);
      if (m.place?.district) parts.push(`UPPER(${m.place.district}) LIKE '%${sq(t.toUpperCase())}%'`);
      if (/^\d+$/.test(t)) parts.push(`${m.oidField} = ${t}`);
      where = parts.length ? parts.join(" OR ") : "1=0";
    }
    const [res, n] = await Promise.all([
      e.layer.queryFeatures({
        where,
        outFields: ["*"],
        returnGeometry: m.geo === "point",
        outSpatialReference: { wkid: 4326 },
        orderByFields: [`${m.oidField} DESC`],
        num: TABLE_LIMIT,
      }),
      e.layer.queryFeatureCount({ where }),
    ]);
    const list: Row[] = res.features.map((g: any) => ({
      oid: g.attributes[m.oidField],
      lon: g.geometry?.x ?? null,
      lat: g.geometry?.y ?? null,
      a: g.attributes,
    }));
    setRows(list);
    setMatched(n);
    return list;
  }, []);

  const loadMap = React.useCallback(async (m: Meta, signal: AbortSignal, lk: Look | null) => {
    const data = await loadMapData(m.url, {
      oid: m.oidField,
      label: m.displayField,
      /* Цэгэн давхаргын дүүрэг — бүртгэсэн дүүргээс зөрсөн цэгийн тэмдэгт */
      fields: [...(lk?.fields ?? []), ...(m.geo === "point" && m.place?.district ? [m.place.district] : [])],
      point: m.geo === "point",
      pageSize: m.pageSize,
      signal,
    });
    if (signal.aborted) return data;
    setMapData(data);
    if (lk?.decor)
      void lk
        .decor(lookDataOf(data))
        .then((x) => !signal.aborted && setDecor(x))
        .catch(() => undefined);
    return data;
  }, []);

  /* Давхарга — идэвхтэй давхарга солигдоход дахин уншина. `FeatureLayer` нь
     зөвхөн асуулга, засварт (зургийг самбарын бүрэлдэхүүн зурна) */
  React.useEffect(() => {
    const ac = new AbortController();
    const timer = window.setInterval(() => void getToken(), 60_000);

    (async () => {
      await getToken();
      const [esriConfig, FeatureLayer, GraphicsLayer, SketchViewModel, projectOperator, areaOp, lengthOp, Point, Graphic, Polygon, Polyline] = await esriModules<any[]>([
        "esri/config",
        "esri/layers/FeatureLayer",
        "esri/layers/GraphicsLayer",
        "esri/widgets/Sketch/SketchViewModel",
        "esri/geometry/operators/projectOperator",
        "esri/geometry/operators/geodeticAreaOperator",
        "esri/geometry/operators/geodeticLengthOperator",
        "esri/geometry/Point",
        "esri/Graphic",
        "esri/geometry/Polygon",
        "esri/geometry/Polyline",
      ]);
      if (ac.signal.aborted) return;
      installToken(esriConfig);
      const url = await layerUrl(target, ac.signal);
      if (ac.signal.aborted) return;
      const layer = new FeatureLayer({ url, title: target.title, outFields: ["*"] });
      await layer.load().catch((e: any) => {
        throw new Error(`${target.title}: ${reason(e)}`);
      });
      await Promise.all([projectOperator.load(), areaOp.load?.(), lengthOp.load?.()].filter(Boolean));
      if (ac.signal.aborted) return;
      const ops = layer.capabilities?.operations ?? {};
      const editing = layer.editingEnabled !== false && ops.supportsEditing;
      const geo: Geo = layer.geometryType === "polygon" ? "polygon" : layer.geometryType === "polyline" ? "polyline" : "point";
      const coords = coordsOf(layer, target.form, geo);
      const place = placeOf(layer, target.form, geo);
      const disp = layer.fields?.find((f: any) => f.name === layer.displayField && f.type === "string") ? layer.displayField : null;
      const m: Meta = {
        url,
        oidField: layer.objectIdField,
        displayField: disp,
        fields: formFields(layer, target.form, coords, place),
        geo,
        coords,
        place,
        canAdd: Boolean(editing && ops.supportsAdd),
        canUpdate: Boolean(editing && ops.supportsUpdate),
        canDelete: Boolean(editing && ops.supportsDelete),
        count: 0,
        pageSize: layer.sourceJSON?.maxRecordCount || 2000,
        allFields: (layer.fields ?? []).map((f: any) => ({ name: String(f.name), alias: String(f.alias ?? f.name) })),
        attachments: Boolean(layer.capabilities?.data?.supportsAttachment),
      };
      esri.current = { layer, projectOperator, areaOp, lengthOp, GraphicsLayer, SketchViewModel, Point, Graphic, Polygon, Polyline };
      setMeta(m);
      const lk = (await lookFor(target)) ?? null;
      if (ac.signal.aborted) return;
      setLook(lk);
      lk?.overlays?.()
        .then((o) => !ac.signal.aborted && setOverlays(o.length ? o : undefined))
        .catch(() => undefined);
      await Promise.all([loadRows("", m), loadMap(m, ac.signal, lk)]);
      if (ac.signal.aborted) return;
      setStatus("ready");
    })().catch((e: any) => {
      if (!ac.signal.aborted) {
        setError(e?.message ?? "Засварын цонх нээгдсэнгүй");
        setStatus("ready");
      }
    });

    return () => {
      ac.abort();
      window.clearInterval(timer);
      const e = esri.current;
      e?.sketch?.destroy?.();
      esri.current = null;
    };
  }, [target, loadRows, loadMap, reload]);

  /* Хайлт — 300 мс-ийн дараа сервер рүү */
  React.useEffect(() => {
    if (!meta || status !== "ready") return;
    const t = window.setTimeout(() => void loadRows(query, meta).catch(() => undefined), 300);
    return () => window.clearTimeout(t);
  }, [query, meta, status, loadRows]);

  const geo = meta?.geo ?? "point";
  const isPoint = geo === "point";
  const dLon = draft ? coord(draft.lon, ...LON) : null;
  const dLat = draft ? coord(draft.lat, ...LAT) : null;
  const isNew = draft?.oid == null;

  /* Зураг — самбарын бүрэлдэхүүн, самбарын хэвээр ({@link lookFor}) */
  const points = React.useMemo(() => (mapData && isPoint ? mapData.points : { oid: [], lon: [], lat: [] }), [mapData, isPoint]);
  const visible = React.useMemo(() => Uint32Array.from(points.oid.map((_, i) => i)), [points]);
  const rowsByOid = React.useMemo(() => new Map(rows.map((r) => [r.oid, r])), [rows]);
  const draftOid = draft?.oid ?? null;
  React.useEffect(() => {
    if (draftOid == null || !meta) return;
    let alive = true;
    void readLastEdit(meta.url, draftOid).then((r) => alive && setLastEdit(r ? { oid: draftOid, username: r.username, at: r.at } : null));
    return () => {
      alive = false;
    };
  }, [draftOid, meta]);
  const lookData = React.useMemo(() => (mapData ? lookDataOf(mapData) : null), [mapData]);
  const zoomDep = look?.zoomAware ? zoom : 0;
  const pointProps = React.useMemo<Partial<MapProps>>(() => {
    if (!mapData || !isPoint || !lookData) return {};
    if (look?.points) return look.points(lookData, zoomDep);
    return {
      cluster: points.oid.length > 3000,
      clusterMaxZoom: 14,
      labels: meta?.displayField && points.oid.length <= 20_000 ? { text: mapData.labels, minzoom: 13 } : undefined,
    };
  }, [mapData, isPoint, lookData, look, zoomDep, points, meta]);
  const shapeFn = React.useMemo(() => (look?.shape && lookData && !isPoint ? look.shape(lookData) : null), [look, lookData, isPoint]);
  const shapeData = React.useMemo<GeoJSON.FeatureCollection | null>(() => {
    if (!mapData) return null;
    const own = isPoint
      ? []
      : mapData.shapes.features.map((f) => {
          const p = f.properties ?? {};
          const oid = Number(p.oid);
          const x = shapeFn?.(p, oid);
          return { ...f, properties: { oid, c: x?.c ?? null, t: x ? (x.t ?? null) : (p.t ?? null) } };
        });
    if (!own.length && !look?.decor) return null;
    return { type: "FeatureCollection", features: [...(decor?.shapes ?? []), ...own] };
  }, [mapData, isPoint, shapeFn, decor, look]);
  const shapes = React.useMemo<MapProps["shapes"]>(() => {
    if (!shapeData) return undefined;
    const o = look?.shapeOpts ?? { edge: "thin" as const, labelZoom: 13 };
    return {
      ...o,
      data: shapeData,
      selected: draft && !isNew && !isPoint ? draft.oid : null,
      color: o.color ?? target.color,
      labelZoom: decor?.labelZoom ?? o.labelZoom,
    };
  }, [shapeData, look, draft, isNew, isPoint, target, decor]);
  const pulseOn = Boolean(pointProps.pulse);

  /*
    БҮРТГЭСЭН ДҮҮРГЭЭС ЗӨРСӨН ЦЭГ — самбартай нэг тэмдэг ({@link mismatchPin}). Зурагт бүх цэг
    (`mapData`), хүснэгтэд харагдаж буй мөрүүд. 30 мянгаас олон цэгт (нүхэн жорлон) тооцохгүй.
  */
  const bounds = useUbDistricts();
  const distField = isPoint ? (meta?.place?.district ?? null) : null;
  const off = React.useMemo(() => {
    const m = new Map<number, string>();
    if (!bounds || !distField) return m;
    const check = (oid: number, lon: number | null, lat: number | null, v: unknown) => {
      const reg = canonDistricts(v);
      if (!reg || lon == null || lat == null || !Number.isFinite(lon) || !Number.isFinite(lat)) return;
      const at = districtAt(bounds, lon, lat);
      if (!at || !reg.includes(at)) m.set(oid, at ?? "");
    };
    if (mapData && mapData.points.oid.length <= 30_000)
      mapData.points.oid.forEach((oid, i) => check(oid, mapData.points.lon[i], mapData.points.lat[i], mapData.attrs[i]?.[distField]));
    for (const r of rows) if (!m.has(r.oid)) check(r.oid, r.lon, r.lat, r.a[distField]);
    return m;
  }, [bounds, distField, mapData, rows]);
  const marks = React.useMemo(() => {
    if (!off.size) return pointProps.marks;
    const m: Record<number, string> = { ...(pointProps.marks ?? {}) };
    for (const oid of off.keys()) m[oid] = mismatchPin();
    return m;
  }, [off, pointProps.marks]);
  const effBasemap =
    !basemapUser && look?.basemapAt ? (BASEMAPS.find((b) => b.id === look.basemapAt!(zoom)) ?? basemap) : basemap;

  const rowToDraft = React.useCallback(
    (r: Row): Draft => {
      const values: Record<string, string> = {};
      for (const f of meta?.fields ?? []) values[f.name] = text(r.a[f.name], f.kind);
      const pl = meta?.place;
      const dv = pl?.district ? r.a[pl.district] : null;
      const kv = pl?.khoroo ? r.a[pl.khoroo] : null;
      const district = typeof dv === "string" && dv.trim() ? dv.trim().replace(/\s*дүүрэг$/i, "") : null;
      const abbr = district ? Object.entries(DISTRICT_CODE).find(([, c]) => c === district)?.[0] : null;
      const kn = kv == null ? NaN : parseInt(String(kv), 10);
      const reg = canonDistricts(dv);
      const dist = reg?.length === 1 ? reg[0] : "";
      return {
        oid: r.oid,
        values,
        orig: { ...values },
        lon: r.lon != null ? r.lon.toFixed(6) : "",
        lat: r.lat != null ? r.lat.toFixed(6) : "",
        geom: null,
        verts: null,
        measure: null,
        moved: false,
        place: district ? { district: abbr ?? district, khoroo: Number.isFinite(kn) ? kn : null, code: null } : undefined,
        locked: true,
        dist,
        distOrig: dist,
        distRaw: typeof dv === "string" ? dv.trim() : "",
      };
    },
    [meta],
  );

  /* Зураг (Esri) — самбарын бүрэлдэхүүнээс DOM-оор ({@link BasemapGallery}-тэй нэг арга) */
  const engineOf = () => (mapBox.current?.querySelector(".wells-esri") as any)?.__engine as { view: any; map: any } | undefined;

  const clearSketch = React.useCallback(() => {
    const e = esri.current;
    e?.sketch?.cancel?.();
    e?.sketchLayer?.removeAll?.();
  }, []);

  /* Дүрсийн хэмжээ (геодезийн) — талбай, га эсвэл урт, км */
  const measureOf = React.useCallback((g: any): string | null => {
    const e = esri.current;
    try {
      if (g?.type === "polygon") return `${num(Math.abs(e.areaOp.execute(g, { unit: "hectares" })), 2)} га`;
      if (g?.type === "polyline") return `${num(e.lengthOp.execute(g, { unit: "kilometers" }), 2)} км`;
    } catch {}
    return null;
  }, []);

  /*
    Булангийн цэг ↔ геометр (хэрэглэгч 2026-11-09: "булангийн цэг оруулах нь
    зурахаасаа илүү чухал … оруулахад автоматаар зурагдаад хадгалагдах").
    · `vertsOf` — зургийн геометрээс WGS84 булангууд (6 орон); хоёр ба түүнээс
      олон хэсэгтэй дүрст `null` — хүснэгтээр засах нь дүрсийг эвдэнэ.
    · `geomOf` — бичсэн булангуудаас зургийн SR-тэй геометр; талбайн цагираг
      ЦАГИЙН ЗҮҮНИЙ дагуу (Esri-ийн гадна цагирагийн дүрэм), хаалттай.
  */
  const vertsOf = React.useCallback((g: any): Vert[] | null => {
    const e = esri.current;
    if (!e || !g) return null;
    try {
      const w = g.spatialReference?.wkid === 4326 ? g : e.projectOperator.execute(g, { wkid: 4326 });
      const parts: number[][][] = w.type === "polygon" ? w.rings : w.type === "polyline" ? w.paths : [];
      if (!parts.length) return null;
      if (parts.reduce((n, pt) => n + pt.length, 0) > VERT_MAX) return null;
      /*
        ОЛОН ХЭСЭГТЭЙ ДҮРС Ч ХҮСНЭГТЭД (2026-12-09, хэрэглэгч: "1-5 hii" — урьд нь
        "булангуудыг зураг дээр засна" гэж хүснэгт гардаггүй байв): хэсэг бүрийн булан
        `p` дугаартайгаа цувна, маягтад "Хэсэг N" толгойгоор бүлэглэгдэнэ.
      */
      return parts.flatMap((part, p) => {
        let pts = part;
        if (w.type === "polygon" && pts.length > 1) {
          const [a, b] = [pts[0], pts[pts.length - 1]];
          if (a[0] === b[0] && a[1] === b[1]) pts = pts.slice(0, -1);
        }
        return pts.map(([x, y]) => ({ lon: x.toFixed(6), lat: y.toFixed(6), p }));
      });
    } catch {
      return null;
    }
  }, []);

  const geomOf = React.useCallback(
    (verts: Vert[]): any | null => {
      const e = esri.current;
      const eng = engineOf();
      if (!e || !eng) return null;
      const pts = verts.map((v) => [coord(v.lon, ...LON), coord(v.lat, ...LAT)]);
      if (pts.some(([x, y]) => x == null || y == null)) return null;
      /* Хэсэг тус бүрээр (`p`) — нэг хэсэгтэй дүрст ганц бүлэг */
      const groups = new Map<number, number[][]>();
      verts.forEach((v, i) => {
        const k = partOf(v);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k)!.push(pts[i] as number[]);
      });
      const sr = { wkid: 4326 };
      let g: any;
      if (geo === "polygon") {
        const rings: number[][][] = [];
        for (const xy of groups.values()) {
          if (xy.length < 3) return null;
          /* Shoelace — эерэг бол цагийн зүүний эсрэг. Гадна цагираг ЦАГИЙН ЗҮҮНИЙ ДАГУУ;
             өмнөх цагирагийн дотор бүхэлдээ орсон нь НҮХ — эсрэг чиглэлд */
          let area = 0;
          for (let i = 0; i < xy.length; i++) {
            const [x1, y1] = xy[i];
            const [x2, y2] = xy[(i + 1) % xy.length];
            area += x1 * y2 - x2 * y1;
          }
          const hole = rings.some((outer) => xy.every((pt) => inRing(pt, outer)));
          const cw = area <= 0;
          const ring = cw === !hole ? [...xy] : [...xy].reverse();
          ring.push(ring[0]);
          rings.push(ring);
        }
        g = new e.Polygon({ rings, spatialReference: sr });
      } else {
        const paths: number[][][] = [];
        for (const xy of groups.values()) {
          if (xy.length < 2) return null;
          paths.push(xy);
        }
        g = new e.Polyline({ paths, spatialReference: sr });
      }
      try {
        return e.projectOperator.execute(g, eng.view.spatialReference);
      } catch {
        return null;
      }
    },
    [geo],
  );

  /* Байршил — дүүрэг, хороог асууна (засаг захиргааны талбартай давхаргад) */
  const locate = React.useCallback(
    (lon: number, lat: number) => {
      if (!meta?.place) return;
      placeAc.current?.abort();
      const ac = (placeAc.current = new AbortController());
      setDraft((d) => (d ? { ...d, place: "loading" } : d));
      placeAt(lon, lat, ac.signal)
        /* Цэг зөөхөд бүртгэсэн дүүрэг шинэ байршлыг дагана — хэрэглэгч дараа нь жагсаалтаас сольж болно */
        .then((p) => !ac.signal.aborted && setDraft((d) => (d ? { ...d, place: p, dist: p ? canonName(p.district) : "" } : d)))
        .catch(() => !ac.signal.aborted && setDraft((d) => (d ? { ...d, place: undefined } : d)));
    },
    [meta],
  );

  const sketchOf = React.useCallback(() => {
    const e = esri.current;
    const eng = engineOf();
    if (!e || !eng) return null;
    if (!e.sketch || e.sketchView !== eng.view) {
      e.sketch?.destroy?.();
      e.sketchLayer = new e.GraphicsLayer({ title: "sketch", listMode: "hide" });
      eng.map.add(e.sketchLayer);
      const stroke = [103, 215, 228, 1];
      e.sketch = new e.SketchViewModel({
        view: eng.view,
        layer: e.sketchLayer,
        updateOnGraphicClick: false,
        polygonSymbol: { type: "simple-fill", color: [103, 215, 228, 0.22], outline: { color: stroke, width: 2.2 } },
        polylineSymbol: { type: "simple-line", color: stroke, width: 3 },
        defaultUpdateOptions: { tool: "reshape", toggleToolOnClick: false, enableRotation: false, enableScaling: false },
      });
      const take = (g: any) => {
        if (!g) return;
        const c = g.extent?.center;
        setDraft((d) => (d ? { ...d, geom: g.clone(), verts: vertsOf(g), measure: measureOf(g), moved: true } : d));
        if (c && Number.isFinite(c.longitude)) locate(c.longitude, c.latitude);
      };
      e.sketch.on("create", (ev: any) => {
        if (ev.state === "complete") {
          take(ev.graphic?.geometry);
          setMode("select");
          /* Дуусмагц хэлбэрийг шууд засах боломжтой үлдээнэ */
          if (ev.graphic) e.sketch.update(ev.graphic, { tool: "reshape" });
        }
      });
      e.sketch.on("update", (ev: any) => {
        const t = String(ev.toolEventInfo?.type ?? "");
        if (/(-stop|vertex-add|vertex-remove)$/.test(t) || ev.state === "complete") take(ev.graphics?.[0]?.geometry);
        if (ev.state === "complete") setMode("select");
      });
      e.sketchView = eng.view;
    }
    return e.sketch;
  }, [locate, measureOf, vertsOf]);

  const select = React.useCallback(
    (oid: number, zoom: boolean, list = rows) => {
      let r = list.find((x) => x.oid === oid);
      clearSketch();
      if (!r) {
        /* Хүснэгтэд ачаалагдаагүй (хуучин) бүртгэл — нэгээр нь асууна */
        const e = esri.current;
        if (!e?.layer || !meta) return;
        void e.layer
          .queryFeatures({ objectIds: [oid], outFields: ["*"], returnGeometry: meta.geo === "point", outSpatialReference: { wkid: 4326 } })
          .then((res: any) => {
            const g = res.features?.[0];
            if (!g) return;
            r = { oid, lon: g.geometry?.x ?? null, lat: g.geometry?.y ?? null, a: g.attributes };
            setRows((rs) => (rs.some((x) => x.oid === oid) ? rs : [r!, ...rs]));
            setDraft(rowToDraft(r));
          });
        setDraft(null);
      } else setDraft(rowToDraft(r));
      /* Хуучин дүрсийн талбай, урт — бүтэн геометрээр */
      if (meta && meta.geo !== "point") {
        const e = esri.current;
        const eng = engineOf();
        if (e?.layer && eng)
          void e.layer
            .queryFeatures({ objectIds: [oid], returnGeometry: true, outSpatialReference: eng.view.spatialReference })
            .then((res: any) => {
              const g = res.features?.[0]?.geometry;
              const m = g ? measureOf(g) : null;
              if (m) setDraft((d) => (d && d.oid === oid && !d.moved ? { ...d, measure: m } : d));
            })
            .catch(() => undefined);
      }
      setErrors({});
      setConfirmDel(false);
      setConfirmEdit(false);
      setNotice(null);
      setMode("select");
      if (!zoom) return;
      if (r && r.lon != null && r.lat != null) setFocus(around(r.lon, r.lat));
      else {
        const b = mapData?.bbox.get(oid);
        if (b) setFocus(padBox(b));
      }
    },
    [rows, rowToDraft, clearSketch, meta, mapData, measureOf],
  );

  const startNew = React.useCallback(() => {
    setBulk(false);
    const values: Record<string, string> = {};
    for (const f of meta?.fields ?? []) values[f.name] = "";
    clearSketch();
    setDraft({ oid: null, values, orig: { ...values }, lon: "", lat: "", geom: null, verts: emptyVerts(meta?.geo ?? "point"), measure: null, moved: false, place: undefined, locked: false, dist: "", distOrig: "", distRaw: "" });
    setErrors({});
    setConfirmDel(false);
    setNotice(null);
    if (meta?.geo === "point") setMode("add");
    else {
      const sk = sketchOf();
      if (sk) {
        sk.create(meta?.geo === "polyline" ? "polyline" : "polygon");
        setMode("draw");
      } else setMode("select");
    }
  }, [meta, clearSketch, sketchOf]);

  /*
    ШИНЭ БҮРТГЭЛ — ШУУД НЭМЭХ ГОРИМД (хэрэглэгч 2026-10-22: "data shineer
    nemegdehed burtgeh heseg"). Зөвхөн НЭГ удаа: давхарга солих, цуцлах
    зэргийн дараа дахин өөрөө эхлэхгүй. Олон өнцөгт, шугамд зурах хэрэгсэл
    (SketchViewModel) зургийн хөдөлгүүр бэлэн болсны дараа л үүсдэг тул
    түүнийг хүлээнэ.
  */
  const autoAdd = React.useRef(Boolean(startAdd));
  React.useEffect(() => {
    if (!autoAdd.current || status !== "ready" || !meta?.canAdd) return;
    const t = window.setInterval(() => {
      if (meta.geo !== "point" && !sketchOf()) return;
      window.clearInterval(t);
      autoAdd.current = false;
      startNew();
    }, 150);
    return () => window.clearInterval(t);
  }, [status, meta, sketchOf, startNew]);

  const cancel = React.useCallback(() => {
    placeAc.current?.abort();
    clearSketch();
    setDraft(null);
    setErrors({});
    setConfirmDel(false);
    setConfirmEdit(false);
    setMode("select");
  }, [clearSketch]);

  /* Дүрсийг дахин зурах (шинэ) */
  const redraw = () => {
    const sk = sketchOf();
    if (!sk) return;
    clearSketch();
    setDraft((d) => (d ? { ...d, geom: null, verts: emptyVerts(geo), measure: null } : d));
    sk.create(geo === "polyline" ? "polyline" : "polygon");
    setMode("draw");
  };

  /* Хуучин дүрсийн хэлбэрийг засах — БҮТЭН нарийвчлалтай геометрийг асууна */
  const reshape = async () => {
    const e = esri.current;
    const eng = engineOf();
    const sk = sketchOf();
    if (!e || !eng || !sk || !draft || draft.oid == null) return;
    if (mode === "reshape") {
      sk.complete();
      return;
    }
    let g = draft.geom;
    if (!g) {
      const res = await e.layer.queryFeatures({ objectIds: [draft.oid], returnGeometry: true, outSpatialReference: eng.view.spatialReference });
      g = res.features?.[0]?.geometry;
    }
    if (!g) return;
    e.sketchLayer.removeAll();
    const graphic = { geometry: g, symbol: geo === "polygon" ? sk.polygonSymbol : sk.polylineSymbol };
    e.sketchLayer.add(graphic);
    sk.update(e.sketchLayer.graphics.getItemAt(0), { tool: "reshape" });
    setMode("reshape");
  };

  /* Булангийн цэг — мөр засах, нэмэх, хасах; бүгд бөглөгдмөгц дүрс өөрөө зурагдана */
  const setVert = (i: number, k: keyof Vert, v: string) =>
    setDraft((d) => (d?.verts ? { ...d, verts: d.verts.map((p, j) => (j === i ? { ...p, [k]: v } : p)) } : d));
  /* Булан нэмэх — тухайн ХЭСГИЙН сүүлийн булангийн ард */
  const addVert = (p = 0) =>
    setDraft((d) => {
      if (!d?.verts) return d;
      let at = -1;
      d.verts.forEach((v, i) => partOf(v) === p && (at = i));
      const verts = [...d.verts];
      verts.splice(at + 1, 0, { lon: "", lat: "", p: p || undefined });
      return { ...d, verts };
    });
  const commitVerts = React.useCallback(
    (verts: Vert[]) => {
      const e = esri.current;
      const g = geomOf(verts);
      const sk = sketchOf();
      if (!e || !sk) return;
      if (mode === "draw" || mode === "reshape") sk.cancel?.();
      e.sketchLayer?.removeAll?.();
      if (!g) {
        setDraft((d) => (d ? { ...d, geom: null, measure: null, moved: true } : d));
        return;
      }
      e.sketchLayer.add(new e.Graphic({ geometry: g, symbol: geo === "polygon" ? sk.polygonSymbol : sk.polylineSymbol }));
      setDraft((d) => (d ? { ...d, geom: g.clone(), measure: measureOf(g), moved: true } : d));
      setMode("select");
      const c = g.extent?.center;
      if (c && Number.isFinite(c.longitude)) locate(c.longitude, c.latitude);
      const x = g.extent;
      if (x) {
        try {
          const w = e.projectOperator.execute(x, { wkid: 4326 });
          const px = (w.xmax - w.xmin) * 0.25 || 0.001;
          const py = (w.ymax - w.ymin) * 0.25 || 0.0007;
          setFocus([w.xmin - px, w.ymin - py, w.xmax + px, w.ymax + py]);
        } catch {}
      }
    },
    [geo, geomOf, sketchOf, measureOf, locate, mode],
  );
  const removeVert = (i: number) => {
    if (!draft?.verts) return;
    const verts = draft.verts.filter((_, j) => j !== i);
    setDraft({ ...draft, verts });
    commitVerts(verts);
  };

  /* Байршил сонгох горимд зураг дээрх товшилт цэг тавина / зөөнө */
  const placePoint = (lon: number, lat: number) => {
    setDraft((d) => (d ? { ...d, lon: lon.toFixed(6), lat: lat.toFixed(6), moved: true } : d));
    locate(lon, lat);
    if (mode === "move") setMode("select");
  };

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (mode === "move") setMode("select");
      else if (mode === "reshape") esri.current?.sketch?.complete?.();
      else if (draft) cancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, draft, cancel]);

  const commitCoords = () => {
    if (!draft || dLon == null || dLat == null) return;
    locate(dLon, dLat);
    setFocus(around(dLon, dLat));
  };

  /* Тогтоосон баганын зүүн зайг ХЭМЖИЖ тавина (өргөн нь агуулгаасаа) — төлөвт
     барихгүй, шууд DOM руу (зурагдалт бүрд дахин) */
  React.useLayoutEffect(() => {
    const t = tableRef.current;
    if (!t) return;
    const ths = Array.from(t.querySelectorAll<HTMLTableCellElement>("thead th"));
    let left = 0;
    ths.forEach((th, i) => {
      if (!th.classList.contains("is-frozen")) return;
      const px = `${left}px`;
      t.querySelectorAll<HTMLElement>(`tr > :nth-child(${i + 1})`).forEach((c) => {
        if (c.style.left !== px) c.style.left = px;
      });
      left += th.offsetWidth;
    });
  });

  /* Хуучин дүрсийг засахад булангуудыг бүтэн геометрээс уншина */
  const unlockVerts = async (oid: number) => {
    const e = esri.current;
    const eng = engineOf();
    if (!e || !eng) return;
    try {
      const res = await e.layer.queryFeatures({ objectIds: [oid], returnGeometry: true, outSpatialReference: eng.view.spatialReference });
      const g = res.features?.[0]?.geometry;
      if (!g) return;
      setDraft((d) => (d && d.oid === oid && !d.locked && !d.moved ? { ...d, geom: g.clone(), verts: vertsOf(g), measure: measureOf(g) } : d));
    } catch {}
  };

  const dirty =
    !!draft && (draft.moved || draft.dist !== draft.distOrig || Object.keys(draft.values).some((k) => draft.values[k] !== draft.orig[k]));

  async function save() {
    const e = esri.current;
    if (!e || !draft || !meta) return;
    const errs: Record<string, string> = {};
    const attrs: Record<string, unknown> = {};
    for (const f of meta.fields) {
      const { value, error: err } = parse(f, draft.values[f.name] ?? "");
      if (err) errs[f.name] = err;
      else if (isNew || draft.values[f.name] !== draft.orig[f.name]) attrs[f.name] = value;
    }
    if (isPoint && (dLon == null || dLat == null)) errs.__coords = "Байршил сонгогдоогүй";
    if (!isPoint && isNew && !draft.geom) errs.__coords = "Дүрс зурагдаагүй";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setNotice(null);
    try {
      let geometry: any = undefined;
      let at: [number, number] | null = null;
      const sr = e.layer.spatialReference;
      if (isPoint && (isNew || draft.moved) && dLon != null && dLat != null) {
        /* ⚠ Операторууд ЖИНХЭНЭ Esri геометр шаарддаг — энгийн объект өгвөл
           "getCacheValue is not a function" гэж унана (2026-10-21, бодит туршилтаар) */
        const wgs = new e.Point({ x: dLon, y: dLat, spatialReference: { wkid: 4326 } });
        geometry = sr?.wkid === 4326 ? wgs : e.projectOperator.execute(wgs, sr);
        at = [dLon, dLat];
        if (meta.coords) {
          attrs[meta.coords.lon] = Number(dLon.toFixed(6));
          attrs[meta.coords.lat] = Number(dLat.toFixed(6));
        }
      } else if (!isPoint && draft.geom && (isNew || draft.moved)) {
        geometry = e.projectOperator.execute(draft.geom, sr);
        const c = draft.geom.extent?.center;
        if (c && Number.isFinite(c.longitude)) at = [c.longitude, c.latitude];
      }
      if (meta.place && at) {
        const known = draft.place;
        if (known === "loading" || known === undefined) placeAc.current?.abort();
        const found: Place | null | undefined =
          known === "loading" || known === undefined ? await placeAt(at[0], at[1]).catch(() => undefined) : known;
        if (found !== undefined) Object.assign(attrs, placeAttrs(found, meta.place, rows));
      }
      /* Сонгосон дүүрэг давуу — байршлаас ирсэнийг хэрэглэгч сольсон байж болно */
      const distField = isPoint ? meta.place?.district : undefined;
      const distChanged = Boolean(distField) && draft.dist !== draft.distOrig;
      if (distField && (distChanged || ((isNew || draft.moved) && draft.dist)))
        attrs[distField] = draft.dist ? districtValue(draft.dist, distField, rows) : null;
      /*
        ЗЭРЭГ ЗАСВАРЫН ШАЛГАЛТ (2026-12-09): хадгалахын өмнө серверийн ОДООГИЙН утгыг таны
        нээх үеийн хуулбартай (хүснэгтийн мөр) тулгана — зөрвөл хадгалахгүй, "Дахин унших".
        Esri-ийн `EditDate` талбар давхаргуудад байхгүй тул талбар тус бүрээр.
      */
      if (!isNew && draft.oid != null) {
        const snap = rowsByOid.get(draft.oid)?.a;
        if (snap) {
          const now = await e.layer
            .queryFeatures({ objectIds: [draft.oid], outFields: ["*"], returnGeometry: false })
            .then((q: any) => q.features?.[0]?.attributes ?? null)
            .catch(() => null);
          if (now) {
            const norm = (v: unknown) => (v == null || v === "" ? "" : typeof v === "number" ? String(Math.round(v * 1e6) / 1e6) : String(v));
            const changed = meta.fields.filter((f) => norm(snap[f.name]) !== norm(now[f.name]));
            if (changed.length) {
              const who = await readLastEdit(meta.url, draft.oid).catch(() => null);
              const oid = draft.oid;
              setNotice({
                ok: false,
                text: `Энэ бүртгэлийг таныг нээснээс хойш ${who ? `${who.username} (${stamp(who.at)})` : "өөр хэрэглэгч"} зассан байна — ${changed
                  .slice(0, 3)
                  .map((f) => f.label)
                  .join(", ")}${changed.length > 3 ? ` +${changed.length - 3}` : ""}. Шинэ утгыг уншаад дахин засна уу.`,
                action: {
                  label: "Дахин унших",
                  run: () => {
                    cancel();
                    void loadRows(query, meta).then((list) => select(oid, false, list));
                  },
                },
              });
              return;
            }
          }
        }
      }
      const edit = isNew
        ? { addFeatures: [new e.Graphic({ attributes: attrs, geometry })] }
        : {
            updateFeatures: [
              new e.Graphic({ attributes: { ...attrs, [meta.oidField]: draft.oid }, ...(geometry ? { geometry } : {}) }),
            ],
          };
      const res = await e.layer.applyEdits(edit);
      const r = (isNew ? res.addFeatureResults : res.updateFeatureResults)?.[0];
      if (!r || r.error) throw r?.error ?? new Error("серверээс хариу ирсэнгүй");
      changed.current = true;
      /* Логт: зассан талбар хуучин → шинэ (шинэд бүгд), геометр хөдөлсөн эсэх */
      logEvent({
        kind: "edit",
        scope: source.scope,
        layer: meta.url,
        oid: r.objectId,
        action: isNew ? "add" : "update",
        detail: {
          fields: Object.fromEntries(
            Object.entries(draft.values)
              .filter(([k, v]) => isNew ? v !== "" : v !== draft.orig[k])
              .map(([k, v]) => [k, isNew ? v : [draft.orig[k], v]]),
          ),
          ...(distField && distChanged ? { [distField]: isNew ? draft.dist : [draft.distRaw || draft.distOrig, draft.dist] } : {}),
          ...(geometry ? { geometry: isPoint && at ? `${at[0].toFixed(6)}, ${at[1].toFixed(6)}` : draft.measure ?? true } : {}),
        },
      });
      clearSketch();
      const list = await loadRows(query, meta);
      if (geometry || distChanged) {
        const ac = new AbortController();
        await loadMap(meta, ac.signal, look).catch(() => undefined);
      }
      select(r.objectId, false, list);
      setNotice({ ok: true, text: isNew ? "Шинэ бүртгэл хадгалагдлаа" : "Өөрчлөлт хадгалагдлаа" });
    } catch (err: any) {
      setNotice({ ok: false, text: `Хадгалагдсангүй: ${reason(err) === "уншигдсангүй" ? (err?.message ?? "алдаа") : reason(err)}` });
    } finally {
      setBusy(false);
    }
  }

  /*
    УСТГАСНЫГ СЭРГЭЭХ (хэрэглэгч 2026-12-09: "bugdiin hi" — устгасан бүртгэл сэргээх
    арга байхгүй байв). Устгахын ӨМНӨ бүртгэлийг бүх атрибут, бүтэн геометртэй нь
    серверээс татаж барина; "Сэргээх" дарахад ШИНЭ бүртгэл болгон нэмнэ (дугаар нь
    шинэ — сервер хуучныг буцаадаггүй). Зөвхөн засварлагдах талбарыг илгээнэ:
    дугаар, globalid, засварлагч мөрдөх талбарыг сервер өөрөө бөглөнө.
    Нөөц нь ДАРААГИЙН үйлдэл (сонгох, нэмэх, давхарга солих, хаах) хүртэл л.
  */
  /** Сэргээхэд илгээх атрибут — дугаар, globalid, засварлагдахгүй талбаргүй */
  const restorable = (e: NonNullable<typeof esri.current>, m: Meta, g: any) => {
    const skip = new Set<string>([m.oidField]);
    for (const f of e.layer.fields ?? []) if (f.editable === false || f.type === "oid" || f.type === "global-id") skip.add(f.name);
    const attributes: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(g?.attributes ?? {})) if (!skip.has(k)) attributes[k] = v;
    return attributes;
  };
  const restoreOf = (e: NonNullable<typeof esri.current>, m: Meta, g: any) => async () => {
    setBusy(true);
    try {
      const attributes = restorable(e, m, g);
      const res = await e.layer.applyEdits({ addFeatures: [new e.Graphic({ attributes, geometry: g.geometry ?? undefined })] });
      const r = res.addFeatureResults?.[0];
      if (!r || r.error) throw r?.error ?? new Error("серверээс хариу ирсэнгүй");
      changed.current = true;
      logEvent({ kind: "edit", scope: source.scope, layer: m.url, oid: r.objectId, action: "restore", detail: { fields: attributes, restoredFrom: g.attributes?.[m.oidField] } });
      const list = await loadRows(query, m);
      await loadMap(m, new AbortController().signal, look).catch(() => undefined);
      select(r.objectId, false, list);
      setNotice({ ok: true, text: "Бүртгэл сэргээгдлээ" });
    } catch (err: any) {
      setNotice({ ok: false, text: `Сэргээгдсэнгүй: ${reason(err) === "уншигдсангүй" ? (err?.message ?? "алдаа") : reason(err)}` });
    } finally {
      setBusy(false);
    }
  };

  /* ОЛНООР ЗАСАХ — чагтласан бүртгэл бүрд ижил атрибут; нэг `applyEdits`, бүртгэл тус бүр логт */
  const bulkSave = async (attrs: Record<string, unknown>, shown: Record<string, string>) => {
    const e = esri.current;
    if (!e || !meta || !picks.size) return;
    setBusy(true);
    setNotice(null);
    const oids = [...picks];
    try {
      const res = await e.layer.applyEdits({
        updateFeatures: oids.map((oid) => new e.Graphic({ attributes: { ...attrs, [meta.oidField]: oid } })),
      });
      const results: any[] = res.updateFeatureResults ?? [];
      const bad = results.filter((r) => !r || r.error);
      if (bad.length === oids.length) throw bad[0]?.error ?? new Error("серверээс хариу ирсэнгүй");
      changed.current = true;
      results.forEach((r, i) => {
        if (!r || r.error) return;
        const old = rowsByOid.get(oids[i])?.a ?? {};
        logEvent({
          kind: "edit",
          scope: source.scope,
          layer: meta.url,
          oid: oids[i],
          action: "update",
          detail: { bulk: oids.length, fields: Object.fromEntries(Object.keys(shown).map((k) => [k, [text(old[k], meta.fields.find((f) => f.name === k)?.kind ?? "string"), shown[k]]])) },
        });
      });
      await loadRows(query, meta);
      setPicks(new Set());
      setBulk(false);
      setNotice({
        ok: bad.length === 0,
        text: bad.length ? `${oids.length - bad.length} бүртгэл шинэчлэгдэж, ${bad.length} нь хадгалагдсангүй` : `${oids.length} бүртгэл шинэчлэгдлээ`,
      });
    } catch (err: any) {
      setNotice({ ok: false, text: `Хадгалагдсангүй: ${reason(err) === "уншигдсангүй" ? (err?.message ?? "алдаа") : reason(err)}` });
    } finally {
      setBusy(false);
    }
  };

  async function remove() {
    const e = esri.current;
    if (!e || !draft || draft.oid == null || !meta) return;
    setBusy(true);
    try {
      const oid = draft.oid;
      const backup = await e.layer
        .queryFeatures({ objectIds: [oid], outFields: ["*"], returnGeometry: true })
        .then((q: any) => q.features?.[0] ?? null)
        .catch(() => null);
      const res = await e.layer.applyEdits({ deleteFeatures: [{ objectId: oid }] });
      const r = res.deleteFeatureResults?.[0];
      if (!r || r.error) throw r?.error ?? new Error("серверээс хариу ирсэнгүй");
      changed.current = true;
      /*
        Логоос хожим сэргээх ачаалал ({@link src/lib/restore.ts}): засварлагдах атрибут +
        геометр (давхаргын SR). `detail` 4000 тэмдэгт тул багтахгүй геометрийг хасна
        (`geometryDropped` — лог хуудсанд "Сэргээх" гарахгүй).
      */
      const restore = backup
        ? (() => {
            const attributes = restorable(e, meta, backup);
            const full = { attributes, geometry: backup.geometry?.toJSON?.() ?? null };
            const base = { name: heading, fields: draft.orig };
            if (JSON.stringify({ ...base, restore: full }).length <= 3900) return full;
            const light = { attributes, geometry: null, geometryDropped: true };
            return JSON.stringify({ ...base, restore: light }).length <= 3900 ? light : undefined;
          })()
        : undefined;
      logEvent({ kind: "edit", scope: source.scope, layer: meta.url, oid, action: "delete", detail: { name: heading, fields: draft.orig, ...(restore ? { restore } : {}) } });
      await loadRows(query, meta);
      await loadMap(meta, new AbortController().signal, look).catch(() => undefined);
      cancel();
      setNotice({ ok: true, text: "Бүртгэл устгагдлаа", action: backup ? { label: "Сэргээх", run: restoreOf(e, meta, backup) } : undefined });
    } catch (err: any) {
      setNotice({ ok: false, text: `Устгагдсангүй: ${reason(err) === "уншигдсангүй" ? (err?.message ?? "алдаа") : reason(err)}` });
    } finally {
      setBusy(false);
      setConfirmDel(false);
    }
  }

  /* Хүснэгт */
  const pl = meta?.place;
  const placeCols = pl ? ([pl.district, pl.khoroo].filter(Boolean) as string[]) : [];
  const cols = meta ? meta.fields : [];
  const colKey = meta ? `pe.cols.${meta.url}` : null;
  const colPrefs = colOverride && colOverride.key === colKey ? colOverride.prefs : readColPrefs(colKey);
  const setColPrefs = (fn: (p: ColPrefs) => ColPrefs) => {
    if (!colKey) return;
    const next = fn(colPrefs);
    try {
      localStorage.setItem(colKey, JSON.stringify(next));
    } catch {}
    setColOverride({ key: colKey, prefs: next });
  };
  const hiddenSet = new Set(colPrefs.hidden);
  /* Тогтоосон багана ЗҮҮН талд, №-ийн ард цувна — sticky нь зэрэгцээ байж л ажиллана */
  const frozenCols = colPrefs.frozen.map((n) => cols.find((f) => f.name === n)).filter((f): f is Field => !!f && !hiddenSet.has(f.name));
  const frozenSet = new Set(frozenCols.map((f) => f.name));
  const restCols = cols.filter((f) => !hiddenSet.has(f.name) && !frozenSet.has(f.name));
  const hiddenCount = cols.filter((f) => hiddenSet.has(f.name)).length;
  const anyFrozen = frozenCols.length > 0;
  const colMenu = (f: Field) => (e: React.MouseEvent) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, name: f.name, label: f.label });
  };
  const cell = (r: Row, f: Field, frozen: boolean) => {
    const v = text(r.a[f.name], f.kind);
    return (
      <td key={f.name} className={cn(f.kind !== "string" && "num", !v && "is-empty", frozen && "is-frozen")} title={v.length > 40 ? v : undefined}>
        {v ? (f.kind === "select" ? (f.options?.find((o) => String(o.code) === v)?.name ?? v) : v) : "—"}
      </td>
    );
  };
  const nameOf = (r: Row) => (meta?.displayField && r.a[meta.displayField] != null ? String(r.a[meta.displayField]) : `№ ${r.oid}`);
  const set = (name: string, v: string) => setDraft((d) => (d ? { ...d, values: { ...d.values, [name]: v } } : d));
  const partCount = draft?.verts ? new Set(draft.verts.map(partOf)).size : 0;
  const lastPart = draft?.verts?.length ? partOf(draft.verts[draft.verts.length - 1]) : 0;
  const heading = draft ? (isNew ? `Шинэ ${UNIT[geo]}` : nameOf(rowsByOid.get(draft.oid!) ?? { oid: draft.oid!, lon: null, lat: null, a: {} })) : null;

  /* Засварлаж буй (түгжээ тайлсан, өөрчлөлттэй) бүртгэлээс өөр бүртгэл рүү
     санамсаргүй шилжихгүй — өөрчлөлт алдагдана */
  const busyEditing = !!draft && !draft.locked && !isNew && dirty;
  /*
    Зураг дээр сонгоход хүснэгтийн тэр мөр ХАМГИЙН ДЭЭР, шараар (хэрэглэгч 2026-11-20: "map deer feature
    songowol doorh attributen hamgiin deer shar select"). Хүснэгтэд байхгүй (хуучин) бүртгэлийг `select`
    асууж эхэнд нь нэмдэг тул мөр ирмэгц гүйлгэнэ. Хүснэгтээс дарахад гүйлгэхгүй — мөр аль хэдийн харагдаж байна.
  */
  React.useLayoutEffect(() => {
    const oid = scrollTo.current;
    if (oid == null || draft?.oid !== oid) return;
    const box = tableRef.current?.parentElement;
    const tr = tableRef.current?.querySelector<HTMLElement>(`tr[data-oid="${oid}"]`);
    if (!box || !tr) return;
    const head = tableRef.current?.tHead?.offsetHeight ?? 0;
    box.scrollTo({ top: Math.max(tr.offsetTop - head, 0) });
    scrollTo.current = null;
  }, [draft?.oid, rows]);

  const selectedAt: [number, number] | null =
    isPoint && draft && dLon != null && dLat != null ? [dLon, dLat] : null;

  /* Сонгосон цэгийн БАЙРШЛЫН дүүрэг — `null` нийслэлээс гадна, `undefined` тодорхойгүй */
  const locDist: string | null | undefined =
    distField && bounds && draft && dLon != null && dLat != null ? districtAt(bounds, dLon, dLat) : undefined;

  const tone = getDepartment(source.scope)?.tone;

  const switchTarget = (i: number) => {
    /* "Шинэ бүртгэл нэмэх"-ээр нээгээд юу ч бичээгүй бол дараагийн давхаргад ч нэмэх
       горим өөрөө нээгдэнэ (2026-12-09) — урьд нь маягт хоосон үлдэж "Цэг нэмэх"
       хэрэгслийг хэрэглэгч өөрөө олох шаардлагатай байв. Бичсэн зүйлтэй үед `cancel` хэвээр. */
    if (startAdd && (!draft || (isNew && !dirty))) autoAdd.current = true;
    setPicks(new Set());
    setBulk(false);
    cancel();
    setActive(i);
    setStatus("loading");
    setMeta(null);
    setMapData(null);
    setLook(null);
    setDecor(null);
    setOverlays(undefined);
    setRows([]);
    setQuery("");
    setMapKey((k) => k + 1);
  };

  return createPortal(
    <div
      className="feature-editor"
      role="dialog"
      aria-modal="true"
      aria-label={`Өгөгдөл засах — ${source.label}`}
      /* Хэлтсийн өнгө — самбарын тэмдэг (`.species-pin` …) түүнээс уншина */
      style={tone ? ({ "--tone": `var(${tone})` } as React.CSSProperties) : undefined}
    >
      <EditorHead source={source} onClose={() => onClose(changed.current)}>
        {status === "loading" && !error && <Loader2 size={15} className="animate-spin text-ink-3" />}
        {error && <span className="feature-editor-error" title={error}>{error}</span>}
      </EditorHead>

      {/* Олон давхаргатай багцад давхарга сонгох мөр — толгойн доор */}
      {targets.length > 1 && (
        <nav className="pe-layers" role="tablist" aria-label="Давхарга">
          {targets.map((t, i) => (
            <button
              key={t.url}
              type="button"
              role="tab"
              aria-selected={i === active}
              disabled={busyEditing}
              onClick={() => i !== active && switchTarget(i)}
            >
              {t.color && <i style={{ background: t.color }} aria-hidden="true" />}
              {t.title}
            </button>
          ))}
        </nav>
      )}

      <div ref={body} className="pe-body">
        <div className="pe-main">
          <div className="pe-map">
            <div ref={mapBox} className="pe-map-host">
              {mapData && meta && (
                <WellsMap
                  key={`${target.url}-${mapKey}`}
                  cluster={false}
                  deptLayers={false}
                  {...pointProps}
                  marks={marks}
                  points={points}
                  visible={visible}
                  basemap={effBasemap}
                  shapes={shapes}
                  overlays={overlays}
                  onZoom={look?.zoomAware || look?.basemapAt ? setZoom : undefined}
                  onSelect={(oid) => {
                    if (oid >= DECOR || mode !== "select" || busyEditing) return;
                    scrollTo.current = oid;
                    select(oid, false);
                  }}
                  onHover={(oid) => setHover(oid != null && oid >= DECOR ? null : oid)}
                  hotMark={hover}
                  pickedMark={isNew ? null : (draft?.oid ?? null)}
                  highlight={pulseOn && !isNew ? null : selectedAt}
                  onMapClick={isPoint && (mode === "move" || (mode === "add" && draft)) ? placePoint : undefined}
                  onBlankClick={() => mode === "select" && draft && !isNew && !busyEditing && cancel()}
                  focus={focus}
                />
              )}
              {!mapData && !error && (
                <div className="pe-map-wait">
                  <Loader2 size={18} className="animate-spin" />
                </div>
              )}
              {off.size > 0 && (
                <div className="pointer-events-none absolute bottom-8 left-2.5 rounded-xs border border-line bg-paper/90 px-2 py-1 backdrop-blur">
                  <OffDistrictLegend className="flex items-center gap-1.5" />
                </div>
              )}
              <BasemapGallery
                value={effBasemap}
                onChange={(b) => {
                  setBasemap(b);
                  setBasemapUser(true);
                }}
              />
            </div>
            {meta && (
              <div className="pe-tools" role="toolbar" aria-label="Засварын хэрэгсэл">
                <button type="button" aria-pressed={mode === "select" || mode === "reshape"} onClick={() => (mode === "add" || mode === "draw" ? cancel() : setMode("select"))}>
                  <MousePointer2 size={15} />
                  <span>Сонгох</span>
                </button>
                <button type="button" aria-pressed={mode === "add" || mode === "draw"} disabled={!meta.canAdd || busyEditing} onClick={startNew}>
                  {isPoint ? <MapPinPlus size={15} /> : <PenTool size={15} />}
                  <span>{isPoint ? "Цэг нэмэх" : "Дүрс зурах"}</span>
                </button>
              </div>
            )}
          </div>
          <Splitter axis="row" body={body} />
          <section className="pe-table" aria-label="Бүртгэлийн хүснэгт">
            <header className="pe-table-head">
              <span className="dataset-eyebrow">БҮРТГЭЛИЙН ХҮСНЭГТ</span>
              <span className="pe-count num">
                {rows.length < matched ? `${num(rows.length)} / ${num(matched)}` : num(matched)} {UNIT[geo]}
              </span>
              {picks.size > 0 && meta?.canUpdate && (
                <span className="pe-bulk-bar">
                  <button
                    type="button"
                    className="pe-bulk-btn"
                    disabled={busyEditing}
                    onClick={() => {
                      cancel();
                      setBulk(true);
                    }}
                  >
                    <PencilLine size={12} /> Сонгосон {picks.size} бүртгэлийг засах
                  </button>
                  <button type="button" className="pe-hidden-chip" onClick={() => setPicks(new Set())}>
                    <X size={11} /> Сонголт авах
                  </button>
                </span>
              )}
              {meta && (
                <AddField
                  url={meta.url}
                  fields={meta.allFields}
                  onDone={(alias, name) => {
                    setAdded((a) => [...a, name]);
                    changed.current = true;
                    cancel();
                    setStatus("loading");
                    setMapData(null);
                    setDecor(null);
                    setMapKey((k) => k + 1);
                    setReload((k) => k + 1);
                    setNotice({ ok: true, text: `“${alias}” мөр нэмэгдлээ` });
                  }}
                />
              )}
              {hiddenCount > 0 && (
                <button type="button" className="pe-hidden-chip" onClick={() => setColPrefs((p) => ({ ...p, hidden: [] }))} title="Нуусан баганыг харуулах">
                  <EyeOff size={12} /> {hiddenCount} багана нуусан
                </button>
              )}
              <label className="pe-search">
                <Search size={13} aria-hidden="true" />
                <input type="search" placeholder="Хайх…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Хүснэгтээс хайх" />
              </label>
            </header>
            <div className="pe-table-scroll" onMouseLeave={() => setHover(null)}>
              <table ref={tableRef}>
                <thead>
                  <tr>
                    {meta?.canUpdate && (
                      <th className="pe-check">
                        <input
                          type="checkbox"
                          aria-label="Бүх харагдаж буй бүртгэлийг сонгох"
                          checked={rows.length > 0 && rows.every((r) => picks.has(r.oid))}
                          onChange={(e) => setPicks(e.target.checked ? new Set(rows.map((r) => r.oid)) : new Set())}
                        />
                      </th>
                    )}
                    <th className={cn("num", anyFrozen && "is-frozen")}>№</th>
                    {frozenCols.map((f) => (
                      <th key={f.name} className="is-frozen" onContextMenu={colMenu(f)}>
                        <Pin size={10} aria-hidden /> {f.label}
                      </th>
                    ))}
                    {isPoint && <th>Уртраг</th>}
                    {isPoint && <th>Өргөрөг</th>}
                    {pl?.district && <th>Дүүрэг</th>}
                    {pl?.khoroo && <th>Хороо</th>}
                    {restCols.map((f) => (
                      <th key={f.name} onContextMenu={colMenu(f)}>
                        {f.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.oid}
                      data-oid={r.oid}
                      className={cn(draft?.oid === r.oid && "is-picked", hover === r.oid && "is-hot")}
                      onMouseEnter={() => setHover(r.oid)}
                      onClick={() => {
                        if (busyEditing) return;
                        setBulk(false);
                        select(r.oid, true);
                      }}
                    >
                      {meta?.canUpdate && (
                        <td className="pe-check" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={`№ ${r.oid} сонгох`}
                            checked={picks.has(r.oid)}
                            onChange={(e) =>
                              setPicks((p) => {
                                const n = new Set(p);
                                if (e.target.checked) n.add(r.oid);
                                else n.delete(r.oid);
                                return n;
                              })
                            }
                          />
                        </td>
                      )}
                      <td className={cn("num", anyFrozen && "is-frozen")}>{r.oid}</td>
                      {frozenCols.map((f) => cell(r, f, true))}
                      {isPoint && <td className="num">{r.lon?.toFixed(6) ?? "—"}</td>}
                      {isPoint && <td className="num">{r.lat?.toFixed(6) ?? "—"}</td>}
                      {placeCols.map((c) => (
                        <td key={c} title={c === distField && off.has(r.oid) ? offText(off.get(r.oid)!) : undefined}>
                          {c === distField && off.has(r.oid) && <MapPinOff size={11} className="pe-off-icon" aria-hidden="true" />}
                          {r.a[c] != null && r.a[c] !== "" ? String(r.a[c]) : "—"}
                        </td>
                      ))}
                      {restCols.map((f) => cell(r, f, false))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {status === "ready" && !rows.length && <p className="pe-empty">{query ? "Тохирох бүртгэл олдсонгүй" : "Бүртгэл байхгүй байна"}</p>}
            </div>
            {menu && (
              <ColumnMenu
                menu={menu}
                hidden={hiddenSet.has(menu.name)}
                frozen={frozenSet.has(menu.name)}
                hiddenCount={hiddenCount}
                onHide={() => setColPrefs((p) => ({ hidden: [...p.hidden, menu.name], frozen: p.frozen.filter((n) => n !== menu.name) }))}
                onFreeze={() =>
                  setColPrefs((p) => ({ ...p, frozen: p.frozen.includes(menu.name) ? p.frozen.filter((n) => n !== menu.name) : [...p.frozen, menu.name] }))
                }
                onShowAll={() => setColPrefs((p) => ({ ...p, hidden: [] }))}
                onDelete={() => setDelField({ name: menu.name, label: menu.label })}
                onClose={() => setMenu(null)}
              />
            )}
            {delField && meta && (
              <DeleteFieldDialog
                url={meta.url}
                name={delField.name}
                label={delField.label}
                fresh={added.includes(delField.name)}
                onClose={() => setDelField(null)}
                onDone={() => {
                  const gone = delField;
                  setDelField(null);
                  setAdded((a) => a.filter((n) => n !== gone.name));
                  setColPrefs((p) => ({ hidden: p.hidden.filter((n) => n !== gone.name), frozen: p.frozen.filter((n) => n !== gone.name) }));
                  changed.current = true;
                  cancel();
                  setStatus("loading");
                  setMapData(null);
                  setDecor(null);
                  setMapKey((k) => k + 1);
                  setReload((k) => k + 1);
                  setNotice({ ok: true, text: `“${gone.label}” талбар устгагдлаа` });
                }}
              />
            )}
          </section>
        </div>

        <Splitter axis="col" body={body} />
        <aside className="pe-form" aria-label="Атрибут">
          {bulk && meta ? (
            <BulkEdit fields={meta.fields} count={picks.size} parse={parse} busy={busy} onSave={bulkSave} onClose={() => setBulk(false)} />
          ) : !draft ? (
            <div className="pe-idle">
              <div className="hatch pe-idle-box">
                {isPoint ? <MapPin size={20} strokeWidth={1.5} /> : <Shapes size={20} strokeWidth={1.5} />}
                <strong>{`${UNIT[geo][0].toUpperCase()}${UNIT[geo].slice(1)} сонгоогүй байна`}</strong>
              </div>
              {meta?.canAdd && (
                <button type="button" className="pe-primary" onClick={startNew}>
                  {isPoint ? <MapPinPlus size={14} /> : <PenTool size={14} />} {isPoint ? "Цэг нэмэх" : "Дүрс зурах"}
                </button>
              )}
              {notice && (
                <p className={cn("pe-notice", notice.ok ? "is-ok" : "is-bad")}>
                  {notice.text}
                  {notice.action && (
                    <button type="button" className="pe-undo" disabled={busy} onClick={notice.action.run}>
                      <RotateCcw size={12} /> {notice.action.label}
                    </button>
                  )}
                </p>
              )}
            </div>
          ) : (
            <>
              <header className="pe-form-head">
                <span className="dataset-eyebrow">{isNew ? "ШИНЭ БҮРТГЭЛ" : `БҮРТГЭЛ № ${draft.oid}`}</span>
                <h3 className="truncate">{heading}</h3>
                {!isNew && lastEdit && lastEdit.oid === draft.oid && (
                  <p className="pe-last">
                    Сүүлд зассан: <strong>{lastEdit.username}</strong> · <span className="num">{stamp(lastEdit.at)}</span>
                  </p>
                )}
              </header>

              <fieldset className="pe-form-scroll" disabled={draft.locked}>
                {draft.locked && (
                  <p className="pe-locked">
                    <Lock size={12} /> Хадгалсан бүртгэл · зөвхөн харах
                  </p>
                )}
                {isPoint ? (
                  <fieldset className={cn("pe-loc", errors.__coords && "is-bad")}>
                    <legend>
                      <Crosshair size={13} /> Байршил
                    </legend>
                    <div className="pe-loc-grid">
                      <label>
                        <span>Уртраг</span>
                        <input
                          className="num"
                          inputMode="decimal"
                          value={draft.lon}
                          placeholder="106.917000"
                          aria-invalid={draft.lon !== "" && dLon == null}
                          onChange={(e) => setDraft({ ...draft, lon: e.target.value, moved: true })}
                          onBlur={commitCoords}
                          onKeyDown={(e) => e.key === "Enter" && commitCoords()}
                        />
                      </label>
                      <label>
                        <span>Өргөрөг</span>
                        <input
                          className="num"
                          inputMode="decimal"
                          value={draft.lat}
                          placeholder="47.918000"
                          aria-invalid={draft.lat !== "" && dLat == null}
                          onChange={(e) => setDraft({ ...draft, lat: e.target.value, moved: true })}
                          onBlur={commitCoords}
                          onKeyDown={(e) => e.key === "Enter" && commitCoords()}
                        />
                      </label>
                    </div>
                    {!draft.locked && (
                      <button
                        type="button"
                        className={cn("pe-pick", (mode === "move" || (mode === "add" && dLon == null)) && "is-on")}
                        onClick={() => setMode(isNew ? "add" : mode === "move" ? "select" : "move")}
                      >
                        <Crosshair size={13} />
                        {isNew ? (dLon == null ? "Зураг дээр товшиж цэг тавина" : "Зураг дээр товшиж зөөнө") : mode === "move" ? "Зөөхийг цуцлах" : "Зураг дээрээс зөөх"}
                      </button>
                    )}
                    {pl && draft.place !== undefined && (
                      <p className="pe-place">
                        {draft.place === "loading" ? <Loader2 size={12} className="animate-spin" /> : draft.place ? placeText(draft.place) : "Нийслэлийн нутаг дэвсгэрээс гадуур"}
                      </p>
                    )}
                    {distField && (
                      <label className="pe-field">
                        <span>Бүртгэсэн дүүрэг</span>
                        <select value={draft.dist} onChange={(e) => setDraft({ ...draft, dist: e.target.value })}>
                          <option value="">{draft.distRaw && !draft.distOrig ? draft.distRaw : "—"}</option>
                          {UB_DISTRICTS.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {locDist !== undefined && draft.dist && locDist !== draft.dist && (
                      <div className="pe-off">
                        <p>
                          <MapPinOff size={13} aria-hidden="true" />
                          {offText(locDist ?? "")}
                        </p>
                        {locDist && !draft.locked && (
                          <button type="button" className="pe-pick" onClick={() => setDraft({ ...draft, dist: locDist })}>
                            Дүүргийг {locDist} болгох
                          </button>
                        )}
                      </div>
                    )}
                    {errors.__coords && <p className="pe-err">{errors.__coords}</p>}
                  </fieldset>
                ) : (
                  <fieldset className={cn("pe-loc", errors.__coords && "is-bad")}>
                    <legend>
                      <Shapes size={13} /> {geo === "polygon" ? "Дүрс" : "Шугам"}
                    </legend>
                    {draft.measure && (
                      <p className="pe-measure num">
                        {geo === "polygon" ? "Талбай" : "Урт"} <strong>{draft.measure}</strong>
                      </p>
                    )}
                    {!draft.locked && draft.verts && (
                      <div className="pe-verts">
                        <div className="pe-vert is-head">
                          <span>№</span>
                          <span>Уртраг</span>
                          <span>Өргөрөг</span>
                          <span />
                        </div>
                        {draft.verts.map((v, i) => (
                          <React.Fragment key={i}>
                            {partCount > 1 && (i === 0 || partOf(draft.verts![i - 1]) !== partOf(v)) && (
                              <div className="pe-vert-part">
                                <span>{geo === "polygon" ? "Цагираг" : "Хэсэг"} {partOf(v) + 1}</span>
                                {i > 0 && (
                                  <button type="button" className="pe-vert-add" onClick={() => addVert(partOf(draft.verts![i - 1]))}>
                                    <Plus size={12} /> Булан нэмэх
                                  </button>
                                )}
                              </div>
                            )}
                          <div className="pe-vert">
                            <span className="num">{draft.verts!.slice(0, i).filter((o) => partOf(o) === partOf(v)).length + 1}</span>
                            <input
                              className="num"
                              inputMode="decimal"
                              value={v.lon}
                              placeholder="106.917000"
                              aria-label={`${i + 1}-р булангийн уртраг`}
                              aria-invalid={v.lon !== "" && coord(v.lon, ...LON) == null}
                              onChange={(e) => setVert(i, "lon", e.target.value)}
                              onBlur={() => commitVerts(draft.verts!)}
                              onKeyDown={(e) => e.key === "Enter" && commitVerts(draft.verts!)}
                            />
                            <input
                              className="num"
                              inputMode="decimal"
                              value={v.lat}
                              placeholder="47.918000"
                              aria-label={`${i + 1}-р булангийн өргөрөг`}
                              aria-invalid={v.lat !== "" && coord(v.lat, ...LAT) == null}
                              onChange={(e) => setVert(i, "lat", e.target.value)}
                              onBlur={() => commitVerts(draft.verts!)}
                              onKeyDown={(e) => e.key === "Enter" && commitVerts(draft.verts!)}
                            />
                            <button
                              type="button"
                              className="pe-vert-del"
                              title="Булан хасах"
                              aria-label="Булан хасах"
                              disabled={draft.verts!.filter((o) => partOf(o) === partOf(v)).length <= (geo === "polygon" ? 3 : 2)}
                              onClick={() => removeVert(i)}
                            >
                              <X size={12} />
                            </button>
                          </div>
                          </React.Fragment>
                        ))}
                        <button type="button" className="pe-vert-add" onClick={() => addVert(lastPart)}>
                          <Plus size={12} /> Булан нэмэх
                        </button>
                      </div>
                    )}
                    {!draft.locked && !isNew && draft.verts === null && draft.geom && (
                      <p className="pe-place">Булангийн цэг {VERT_MAX}-аас олон — хэлбэрийг зураг дээр засна</p>
                    )}
                    {!draft.locked &&
                      (isNew ? (
                        <button type="button" className={cn("pe-pick", mode === "draw" && "is-on")} onClick={redraw}>
                          <PenTool size={13} />
                          {mode === "draw" ? "Зурж байна" : draft.geom ? "Дахин зурах" : "Зураг дээр зурах"}
                        </button>
                      ) : (
                        <button type="button" className={cn("pe-pick", mode === "reshape" && "is-on")} onClick={() => void reshape()}>
                          <PenTool size={13} />
                          {mode === "reshape" ? "Хэлбэрийг батлах" : "Хэлбэр засах"}
                        </button>
                      ))}
                    {pl && draft.place !== undefined && (
                      <p className="pe-place">
                        {draft.place === "loading" ? <Loader2 size={12} className="animate-spin" /> : draft.place ? placeText(draft.place) : "Нийслэлийн нутаг дэвсгэрээс гадуур"}
                      </p>
                    )}
                    {errors.__coords && <p className="pe-err">{errors.__coords}</p>}
                  </fieldset>
                )}

                <div className="pe-fields">
                  {meta?.fields.map((f) => (
                    <label key={f.name} className={cn("pe-field", f.wide && "is-wide", errors[f.name] && "is-bad")}>
                      <span>
                        {f.label}
                        {f.required && <b aria-hidden="true"> *</b>}
                      </span>
                      {f.kind === "select" ? (
                        <select value={draft.values[f.name] ?? ""} onChange={(e) => set(f.name, e.target.value)}>
                          <option value="">—</option>
                          {f.options?.map((o) => (
                            <option key={String(o.code)} value={String(o.code)}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type={f.kind === "date" ? "date" : "text"}
                          inputMode={f.kind === "number" ? "decimal" : f.kind === "integer" ? "numeric" : undefined}
                          className={cn(f.kind !== "string" && "num")}
                          value={draft.values[f.name] ?? ""}
                          maxLength={f.kind === "string" ? f.length : undefined}
                          onChange={(e) => set(f.name, e.target.value)}
                          aria-invalid={Boolean(errors[f.name])}
                        />
                      )}
                      {errors[f.name] && <em className="pe-err">{errors[f.name]}</em>}
                    </label>
                  ))}
                </div>
              </fieldset>
              {!isNew && meta?.attachments && draft.oid != null && (
                <Attachments
                  esri={esri}
                  oidField={meta.oidField}
                  oid={draft.oid}
                  layerUrl={meta.url}
                  scope={source.scope}
                  canEdit={!draft.locked && meta.canUpdate}
                />
              )}

              <footer className="pe-form-foot">
                {notice && (
                  <p className={cn("pe-notice", notice.ok ? "is-ok" : "is-bad")}>
                    {notice.text}
                    {notice.action && (
                      <button type="button" className="pe-undo" disabled={busy} onClick={notice.action.run}>
                        <RotateCcw size={12} /> {notice.action.label}
                      </button>
                    )}
                  </p>
                )}
                {confirmEdit ? (
                  <div className="pe-warn" role="alertdialog" aria-label="Засварлах сануулга">
                    <p>
                      <TriangleAlert size={15} />
                      <span>
                        <strong>Хуучин бүртгэлийг засварлах гэж байна.</strong> Хадгалсны дараа өмнөх утгууд өөрчлөгдөнө.
                      </span>
                    </p>
                    <div className="pe-actions">
                      <button type="button" className="pe-ghost" onClick={() => setConfirmEdit(false)}>
                        Үгүй
                      </button>
                      <button
                        type="button"
                        className="pe-primary"
                        onClick={() => {
                          setDraft((d) => (d ? { ...d, locked: false } : d));
                          setConfirmEdit(false);
                          setNotice(null);
                          if (!isPoint && draft.oid != null) void unlockVerts(draft.oid);
                        }}
                      >
                        <PencilLine size={14} /> Засварлах
                      </button>
                    </div>
                  </div>
                ) : confirmDel ? (
                  <div className="pe-confirm">
                    <span>Энэ бүртгэлийг устгах уу?</span>
                    <button type="button" className="pe-danger" disabled={busy} onClick={remove}>
                      Устгах
                    </button>
                    <button type="button" className="pe-ghost" onClick={() => setConfirmDel(false)}>
                      Үгүй
                    </button>
                  </div>
                ) : draft.locked ? (
                  <div className="pe-actions">
                    {meta?.canDelete && (
                      <button type="button" className="pe-ghost pe-del" onClick={() => setConfirmDel(true)} title="Устгах" aria-label="Устгах">
                        <Trash2 size={14} />
                      </button>
                    )}
                    <button type="button" className="pe-ghost" onClick={cancel}>
                      Хаах
                    </button>
                    <button type="button" className="pe-primary" disabled={!meta?.canUpdate} onClick={() => setConfirmEdit(true)}>
                      <PencilLine size={14} /> Засварлах
                    </button>
                  </div>
                ) : (
                  <div className="pe-actions">
                    {!isNew && meta?.canDelete && (
                      <button type="button" className="pe-ghost pe-del" onClick={() => setConfirmDel(true)} title="Устгах" aria-label="Устгах">
                        <Trash2 size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="pe-ghost"
                      onClick={() => (isNew ? cancel() : draft.oid != null && select(draft.oid, false))}
                    >
                      Цуцлах
                    </button>
                    <button
                      type="button"
                      className="pe-primary"
                      disabled={busy || !dirty || mode === "reshape" || mode === "draw" || (isNew ? !meta?.canAdd : !meta?.canUpdate)}
                      onClick={save}
                    >
                      {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Хадгалах
                    </button>
                  </div>
                )}
              </footer>
            </>
          )}
        </aside>
      </div>
    </div>,
    document.body,
  );
}
