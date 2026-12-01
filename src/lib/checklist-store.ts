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
  /** Survey-ийн сонголтод бий, маягтад асуулт байхгүй хуудас (`withPending`) — зөвхөн харагдац */
  pending?: boolean;
};
export type ChecklistData = { checklists: Checklist[]; updated?: number; by?: string };

export const SEED = seed as ChecklistData;

/*
  ⚠ Survey123-ийн `zr_hs_huudas` домэйнд 13 хуудас, маягтад асуулт нь 11-д л бий (2026-12-01-ний байдлаар
  01.1.3, 01.1.6-д асуулт БАЙХГҮЙ — сонгоход бөглөх зүйл гарахгүй). Хэрэглэгч 2026-12-01: "13-уланг харуулна,
  асуултгүй нь Мэдээлэл хүлээгдэж байна". Нэр нь домэйны бичиглэлээр, ҮГ ҮСЭГЧЛЭН (01.1.6 маягтад тасарсан —
  нөхөөгүй). Порталын item-д БИЧИГДЭХГҮЙ — зөвхөн жагсаалт, бүртгэлийн харагдацад нэмэгдэнэ; асуулт нь маягтад
  орж `build-checklists.py` дахин ажиллавал жинхэнэ хуудас тэднийг орлоно.
*/
const PENDING: { key: string; code: string; title: string; after: string }[] = [
  { key: "h_01_1_3", code: "01.1.3", title: "Аюултай хог хаягдлыг дахин боловсруулах, устгах үйл ажиллагааг шалгах", after: "h_01_1_2" },
  { key: "h_01_1_6", code: "01.1.6", title: "Дулааны цахилгаан станц, уурын болон усан", after: "h_01_1_5" },
];

/** Асуултгүй хуудсыг жагсаалтад нэмнэ (байхгүй бол) — `after`-ийн ард, олдохгүй бол эцэст */
export function withPending(lists: Checklist[]): Checklist[] {
  const base = lists[0] ?? SEED.checklists[0];
  const out = [...lists];
  for (const p of PENDING) {
    if (out.some((c) => c.key === p.key)) continue;
    const doc: Checklist = {
      key: p.key,
      code: p.code,
      title: p.title,
      subtitle: base?.subtitle ?? "ХЯНАЛТЫН ХУУДАС",
      order: [],
      fields: base?.fields ?? [],
      rates: base?.rates ?? [],
      intro: [],
      sections: [],
      total: null,
      measures: base?.measures ?? [],
      signers: base?.signers ?? [],
      note: base?.note ?? null,
      pending: true,
    };
    const at = out.findIndex((c) => c.key === p.after);
    out.splice(at < 0 ? out.length : at + 1, 0, doc);
  }
  /* Дугаарын дарааллаар (01.1.2 → 01.1.6 → 01.2.x → 6.1), дугааргүй нь эцэст эх дарааллаар */
  const parts = (c: Checklist) => c.code.match(/^\d[\d.]*/)?.[0].split(".").filter(Boolean).map(Number) ?? null;
  const cmp = (a: number[] | null, b: number[] | null) => {
    if (!a || !b) return Number(!a) - Number(!b);
    for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? -1) !== (b[i] ?? -1)) return (a[i] ?? -1) - (b[i] ?? -1);
    return 0;
  };
  return out.map((c, i) => ({ c, i, p: parts(c) })).sort((x, y) => cmp(x.p, y.p) || x.i - y.i).map((x) => x.c);
}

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
