/*
  ХЯНАЛТЫН ХУУДАС — порталд хадгалагдах засварлагдах хувилбар
  (хэрэглэгч 2026-11-27: "edit daraad zasaj boldog bhaar"; эрх — админ ба
  хяналтын хэлтэс, хүрээ — зөвхөн бичвэр, оноо).

  ⚠ ЭХ НЬ порталын `Application Configuration` item (`CHECKLIST_ITEM`) —
  бүх хэрэглэгч НЭГ хувилбар харна. Item нь org-д хуваалцсан, засах эрх нь
  "Хяналтын хуудас засварлагч" бүлэгт (shared update) — тохиргоо:
  `scripts/setup-checklist-item.mjs`.
  ⚠ Засах эрхийг СЕРВЕР шийднэ: item-ийн `itemControl` ("admin" | "update")
  нь тухайн хэрэглэгчид засах эрх байгаа эсэхийг хэлнэ — кодод нэр бичихгүй.
  ⚠ Item уншигдахгүй (ID хоосон, эрхгүй, сүлжээ) бол репогийн
  `checklists.json` (Word маягтаас бүтээсэн анхны хувилбар) — зөвхөн харах.
*/

import { arcgisJson } from "@/lib/arcgis";
import { SHARING } from "@/lib/portal";
import seed from "@/lib/checklists.json";

/** Порталын item — `setup-checklist-item.mjs`-ийн хэвлэсэн ID */
export const CHECKLIST_ITEM = "9b2b6350f81640f6bedfeadd21c7759c";

export type Score = number | string;
export type ChecklistItem = {
  no: string;
  law: string;
  question: string;
  yes: Score;
  no_: Score;
  lawCont?: boolean;
  /** Survey123 "Хяналт шалгалт" маягтын хариултын талбар (`hh_0114_02_u`) */
  field?: string;
  /** `score` — Шаардлага хангасан/хангаагүй (оноотой), `check` — Хангасан/Хангаагүй (оноогүй) */
  kind?: "score" | "check";
};
export type ChecklistSection = { no: string; title: string; yes: Score; no_: Score; items: ChecklistItem[] };
export type Checklist = {
  /** `zr_hs_huudas` домэйны код (`h_01_1_4`) — бүртгэлийг хуудастай холбоно */
  key: string;
  /** Товч нэр (`01.1.4`, `Тэсрэх бодис`) */
  code: string;
  title: string;
  subtitle: string;
  file?: string;
  order: string[];
  fields: string[];
  rates: string[];
  intro: ChecklistItem[];
  sections: ChecklistSection[];
  total: { yes: Score; no: Score } | null;
  measures: { label: string; result: string }[];
  signers: { title: string; lines: string[] }[];
  note: string | null;
};
export type ChecklistData = { checklists: Checklist[]; updated?: number; by?: string };

export const SEED = seed as ChecklistData;

export type ChecklistSource = {
  data: ChecklistData;
  /** Порталаас уншсан эсэх (`false` — репогийн анхны хувилбар) */
  remote: boolean;
  /** Засах эрх (серверийн `itemControl`) */
  canEdit: boolean;
  owner: string | null;
};

type ItemInfo = { owner?: string; itemControl?: string; modified?: number };

let cache: Promise<ChecklistSource> | null = null;

/** Нэг удаа татна (самбар, бүртгэлийн харагдац хуваалцана); хадгалсны дараа шинэчлэгдэнэ */
export function loadChecklists(): Promise<ChecklistSource> {
  cache ??= fetchChecklists().catch((e) => {
    cache = null;
    throw e;
  });
  return cache;
}

async function fetchChecklists(): Promise<ChecklistSource> {
  if (!CHECKLIST_ITEM) return { data: SEED, remote: false, canEdit: false, owner: null };
  const base = `${SHARING}/content/items/${CHECKLIST_ITEM}`;
  const [info, data] = await Promise.all([
    arcgisJson<ItemInfo>(`${base}?f=json`, "Хяналтын хуудас"),
    arcgisJson<ChecklistData>(`${base}/data`, "Хяналтын хуудас"),
  ]);
  if (!Array.isArray(data?.checklists)) throw new Error("Хяналтын хуудас: хадгалсан хувилбар эвдэрсэн байна");
  return {
    data,
    remote: true,
    canEdit: info.itemControl === "admin" || info.itemControl === "update",
    owner: info.owner ?? null,
  };
}

/** Бүх хуудсыг нэг дор бичнэ — item нь нэг JSON */
export async function saveChecklists(owner: string, data: ChecklistData): Promise<ChecklistData> {
  const next = { ...data, updated: Date.now() };
  const body = new URLSearchParams({ text: JSON.stringify(next), f: "json" });
  await arcgisJson<{ success?: boolean }>(
    `${SHARING}/content/users/${encodeURIComponent(owner)}/items/${CHECKLIST_ITEM}/update`,
    "Хяналтын хуудас хадгалах",
    { method: "POST", body },
  );
  cache = null;
  return next;
}
