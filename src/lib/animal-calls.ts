/*
  АМЬТНЫ ДУУДЛАГА, МОНИТОРИНГ СУДАЛГАА — нэгдсэн маягтын амьтны хэсэг.

  Эх сурвалж: порталын `service_d29bedb4ee344a5593146769b0b02f73`
  (Survey123-ийн нийтлэг маягт, давхарга 0 "survey", цэг; хүснэгт 1
  "uzuulelt"). Хэрэглэгч 2026-11-13: "ene deer bugulsun amitan-monitoring
  data portaliin ene deer orno shuu".

  ⚠⚠ МАЯГТ НЬ БҮХ ХЭЛТСИЙНХ: `angilal` нь зөрчил · амьтан · судалгаа ·
  бусад. Энд ЗӨВХӨН `angilal = 'amitan'` (дуудлага, мониторинг — `turul`).
  ⚠⚠ ТАЛБАРЫГ ЦАГААН ЖАГСААЛТААР ТАТНА: хяналт шалгалтын хэсэгт (`zr_*`)
  иргэн, хуулийн этгээдийн регистр, утас бий — амьтны бүртгэлд хэрэггүй
  тул хөтөч рүү ОГТ ирэхгүй.
  ⚠ Сонголттой талбарын утга КОД (`huhtun`, `bayanzurkh`) — нэрийг
  давхаргын домэйноос уншина. `am_m_orchin` домэйнгүй, олон утгат
  ("oi,heer") тул `HABITAT` толиор, танихгүй кодыг байгаагаар нь.
  ⚠ Зүйлийн нэр нь маягтын `*_zuil_ner` (сонгосон нэр); "Бусад" бол
  `*_zuil_busad` (гараар бичсэн).
  ⚠ 2026-11-13-ны байдлаар бүх бүртгэл ТУРШИЛТЫН ("ТЕСТ") — дата нь эх
  сурвалжийнх, бид засахгүй.
*/

import { arcgisJson } from "@/lib/arcgis";
import { pointOf } from "@/lib/extent";

export const CALLS_SERVICE =
  "https://environment.ub.gov.mn/hosting/rest/services/Hosted/service_d29bedb4ee344a5593146769b0b02f73/FeatureServer";
const LAYER = `${CALLS_SERVICE}/0`;
const LABEL = "Амьтны дуудлага, мониторинг судалгаа";

export type CallKind = "duudlaga" | "monitoring";

export const KIND_NAME: Record<CallKind, string> = {
  duudlaga: "Дуудлага",
  monitoring: "Мониторинг судалгаа",
};

/**
 * Амьдрах орчны код — маягтын `orchin` сонголтын жагсаалт (давхаргад домэйн
 * БАЙХГҮЙ). Эх: "Survey123 талбарын толь.xlsx" (Сонголтууд, `am_m_orchin`) ба
 * маягтын дэлгэц (2026-12-01). Мониторингийн маягтын хуучин хувилбарын кодыг ч
 * (`uularhag_heer_had_asga`, `golyn_tatam_nuga`) таньна. Танихгүй код байгаагаар.
 */
const HABITAT: Record<string, string> = {
  uularhag_heer: "Уулархаг хээр (хад асар)",
  uularhag_heer_had_asga: "Уулархаг хээр (хад асар)",
  oi: "Ой",
  heer: "Хээр",
  goliin_tatam: "Голын татам нуга",
  golyn_tatam_nuga: "Голын татам нуга",
};

/** Дэлгэрэнгүйд гарах талбарууд — нийтлэг, дуудлага, мониторинг */
const COMMON = [
  "buglugch_ner",
  "buglugch_alban_tushaal",
  "buglugch_heltes",
  "duureg",
  "horoo",
  "ognoo",
  "undsen_ajil",
];
const CALL = [
  "am_d_angi",
  "am_d_zuil_ner",
  "am_d_zuil_busad",
  "am_d_latin",
  "am_d_hovordol_ou",
  "am_d_hovordol_bn",
  "am_d_gemtel",
  "am_d_emchilgee",
  "am_d_shiidverlesen",
  "am_d_tailbar",
];
const MON = [
  "am_m_gazar_ner",
  "am_m_angi",
  "am_m_zuil_ner",
  "am_m_zuil_busad",
  "am_m_latin",
  "am_m_hovordol_ou",
  "am_m_hovordol_bn",
  "am_m_er",
  "am_m_em",
  "am_m_bie_guitssen",
  "am_m_2_deesh_nas",
  "am_m_tul",
  "am_m_surgiin_butets",
  "am_m_orchin",
  "am_m_tailbar",
];

export const DETAIL_FIELDS: Record<CallKind, string[]> = {
  duudlaga: [...COMMON, ...CALL],
  monitoring: [...COMMON, ...MON],
};

const OUT = [
  "objectid",
  "angilal",
  "turul",
  /* Сонголтын код — "busad" бол гараар бичсэн нэрийг авна */
  "am_d_zuil",
  "am_m_zuil",
  ...new Set([...COMMON, ...CALL, ...MON])];

export type CallRecord = {
  oid: number;
  kind: CallKind;
  lon: number | null;
  lat: number | null;
  /** Огноо (мс) — бөглөөгүй бол null */
  date: number | null;
  species: string;
  latin: string;
  angi: string;
  district: string;
  redlist: string;
  habitat: string[];
  /** Мониторинг: бие гүйцсэн + төл; дуудлага: null */
  count: number | null;
  /** Дэлгэрэнгүй — талбар → нэр болгосон утга */
  attrs: Record<string, string>;
};

export type CallsData = {
  records: CallRecord[];
  /** талбар → харагдах нэр (маягтын "Дуудлага: " угтваргүй) */
  aliases: Record<string, string>;
};

type Field = {
  name: string;
  alias?: string;
  type: string;
  domain?: { codedValues?: { code: string | number; name: string }[] } | null;
};
type Feature = { attributes: Record<string, unknown>; geometry?: { x?: unknown; y?: unknown } };

function text(v: unknown): string {
  return v == null ? "" : String(v).replace(/\s+/g, " ").trim();
}

function dateText(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

export async function fetchCalls(signal?: AbortSignal): Promise<CallsData> {
  const info = await arcgisJson<{ fields: Field[]; maxRecordCount?: number }>(
    `${LAYER}?f=json`,
    LABEL,
    { signal },
  );
  const fields = new Map(info.fields.map((f) => [f.name, f]));
  const out = OUT.filter((n) => fields.has(n));
  const page = info.maxRecordCount ?? 1000;

  const feats: Feature[] = [];
  for (let offset = 0; ; offset += page) {
    const q = new URLSearchParams({
      where: "angilal = 'amitan'",
      outFields: out.join(","),
      returnGeometry: "true",
      outSR: "4326",
      orderByFields: "objectid",
      resultOffset: String(offset),
      resultRecordCount: String(page),
      f: "json",
    });
    const res = await arcgisJson<{ features?: Feature[]; exceededTransferLimit?: boolean }>(
      `${LAYER}/query?${q}`,
      LABEL,
      { signal },
    );
    const got = res.features ?? [];
    feats.push(...got);
    if (!res.exceededTransferLimit && got.length < page) break;
  }

  /* Кодыг домэйны нэрээр */
  const named = (name: string, raw: unknown): string => {
    const t = text(raw);
    if (!t) return "";
    const f = fields.get(name);
    const cv = f?.domain?.codedValues?.find((c) => String(c.code) === t);
    if (cv) return cv.name;
    if (f?.type === "esriFieldTypeDate") {
      const ms = Number(raw);
      return Number.isFinite(ms) && ms > 0 ? dateText(ms) : "";
    }
    if (name === "am_m_orchin") return habitats(t).join(", ");
    return t;
  };

  const records: CallRecord[] = [];
  for (const f of feats) {
    const a = f.attributes;
    const kind = text(a.turul) as CallKind;
    if (kind !== "duudlaga" && kind !== "monitoring") continue;
    const p = kind === "duudlaga" ? "am_d_" : "am_m_";
    const attrs: Record<string, string> = {};
    for (const n of DETAIL_FIELDS[kind]) if (fields.has(n)) attrs[n] = named(n, a[n]);
    const pt = pointOf(f.geometry);
    const ms = Number(a.ognoo);
    const other = text(a[`${p}zuil_busad`]);
    const chosen = text(a[`${p}zuil_ner`]);
    const species = text(a[`${p}zuil`]) === "busad" ? other || chosen : chosen || other;
    const bie = Number(a.am_m_bie_guitssen);
    const tul = Number(a.am_m_tul);
    records.push({
      oid: Number(a.objectid),
      kind,
      lon: pt?.lon ?? null,
      lat: pt?.lat ?? null,
      date: Number.isFinite(ms) && ms > 0 ? ms : null,
      species,
      latin: text(a[`${p}latin`]),
      /* Маягтын "Шувуу" — дэлгэцэд "Жигүүртэн" (хэрэглэгч 2026-12-01) */
      angi: named(`${p}angi`, a[`${p}angi`]).replace(/^Шувуу$/, "Жигүүртэн"),
      district: named("duureg", a.duureg),
      redlist: text(a[`${p}hovordol_bn`]),
      habitat: kind === "monitoring" ? habitats(text(a.am_m_orchin)) : [],
      count:
        kind === "monitoring"
          ? (Number.isFinite(bie) ? bie : 0) + (Number.isFinite(tul) ? tul : 0)
          : null,
      attrs,
    });
  }

  const aliases: Record<string, string> = {};
  for (const [n, f] of fields)
    aliases[n] = (f.alias ?? n)
      .replace(/^(Дуудлага|Мониторинг судалгаа):\s*/, "")
      .replace(/\s*\(нэр\)$/, "");
  return { records, aliases };
}

function habitats(raw: string): string[] {
  return raw
    .split(/\s*[,;]\s*/)
    .filter(Boolean)
    .map((c) => HABITAT[c] ?? c);
}
