"use client";

import * as React from "react";
import { AlertTriangle, Check, ChevronDown, ClipboardList, Download, Loader2, Minus, Pencil, Plus, Search, X } from "lucide-react";
import { flushSync } from "react-dom";
import { logEvent } from "@/lib/audit";
import { asset } from "@/lib/base-path";
import {
  loadChecklists,
  saveChecklists,
  SEED,
  type Checklist,
  type ChecklistData,
  type ChecklistItem as Item,
  type ChecklistSection,
  type ChecklistSource,
  type Score,
  withPending,
} from "@/lib/checklist-store";
import { inspectionDate, inspectionText } from "@/lib/inspections";
import type { Row } from "@/lib/portal-layers";
import { cn, num } from "@/lib/utils";
import styles from "./checklist.module.css";

/*
  ХЯНАЛТЫН ХУУДАС — баримт бичгийн хэлбэрээр (хэрэглэгч 2026-11-27).

  Эх: Survey123 "Хяналт шалгалт" маягт (асуулт бүрийн талбар, оноо, хууль) + 01.1.4-ийн
  Word маягт → `scripts/build-checklists.py` → `lib/checklists.json` (анхны хувилбар);
  засварласан хувилбар порталд ({@link src/lib/checklist-store.ts}). 11 хуудас.

  ХОЁР ХЭРЭГЛЭЭ, НЭГ БИЕ (`Sheet`):
  · `ChecklistDocument` — "Хяналтын хуудас" цэс: хуудас сонгож харна, эрхтэй бол ЗАСНА
    (хэрэглэгч: "edit daraad zasaj boldog" — зөвхөн бичвэр, оноо; эрх — админ ба
    хяналтын хэлтэс, серверийн `itemControl`). Хадгалсан өөрчлөлт бүр логт.
  · `ChecklistRecord` — "Хяналт шалгалт" самбарын бүртгэлээс ("survey … bugluguudwul doc
    duudaj harj boldog"): тухайн бүртгэлийн хариултаар бөглөгдсөн хуудас, толгойд бүртгэлийн
    утгууд (байгууллага, объект, огноо, survey-ийн тооцсон хувь, эрсдэл). "Авсан оноо"
    нь survey-ийн дүрмээр — шаардлага хангаагүй бол батлагдсан оноо, хангасан бол 0,
    оноогүй асуултад "Хангасан / Хангаагүй", хамаарахгүй бол тийм гэж.
  ⚠ "Гүйцэтгэлийн шалгалт" багана survey-д байхгүй — хоосон.
*/

const scoreText = (s: Score) => (typeof s === "number" ? num(s) : s);
const readScore = (v: string): Score => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : v.trim());
const pts = (s: Score) => (typeof s === "number" ? s : 0);
const sumNo = (items: Item[]) => items.reduce((n, it) => n + pts(it.no_), 0);
const allItems = (c: Checklist) => [...c.intro, ...c.sections.flatMap((s) => s.items)];

/* ---------------------------------------------------------------- хариулт */

type Answer = "met" | "unmet" | "na";

/** Домэйны код эсвэл буулгасан нэр — аль нь ч ирж болно */
function answerOf(value: unknown): Answer | null {
  const v = inspectionText(value).toLocaleLowerCase("mn");
  if (!v) return null;
  if (/^(hamaarahgui|хамаарахгүй)$/.test(v)) return "na";
  if (/^(ugui|hangaagui|хангаагүй|шаардлага хангаагүй)$/.test(v)) return "unmet";
  if (/^(tiim|hangasan|хангасан|шаардлага хангасан)$/.test(v)) return "met";
  return null;
}

type Filled = { row: Row; answers: Map<string, Answer> };

function gotOf(it: Item, filled: Filled): { text: string; tone?: "unmet" | "muted" } | null {
  const a = it.field ? filled.answers.get(it.field) : undefined;
  if (!a) return null;
  if (a === "na") return { text: "Хамаарахгүй", tone: "muted" };
  if (it.kind === "check" || typeof it.no_ !== "number") return a === "met" ? { text: "Хангасан" } : { text: "Хангаагүй", tone: "unmet" };
  return a === "met" ? { text: "0" } : { text: num(it.no_), tone: "unmet" };
}

/** Хэсэг / бүх хуудсын авсан оноо — хариулсан асуулт байхгүй бол `null` (хоосон нүд) */
function gotSum(items: Item[], filled: Filled): number | null {
  let any = false;
  let n = 0;
  for (const it of items) {
    const a = it.field ? filled.answers.get(it.field) : undefined;
    if (!a || a === "na" || it.kind === "check") continue;
    any = true;
    if (a === "unmet") n += pts(it.no_);
  }
  return any ? n : null;
}

/* Толгойн талбар → бүртгэлийн утга (Survey123 маягтын талбар) */
const pct = (v: unknown) => (inspectionText(v) ? `${num(Number(v), 1)}%` : "");
const HEADER: Record<string, (r: Row) => string> = {
  "Хяналтын байгууллага": (r) => inspectionText(r.zr_hs_hh_baiguullaga) || inspectionText(r.buglugch_heltes),
  "Удирдамжийн дугаар": (r) => inspectionText(r.zr_hs_udirdamj_dugaar) || inspectionText(r.zr_hs_udirdamj),
  "Шалгуулагч этгээдийн нэр": (r) => inspectionText(r.zr_hs_etgeed_ner),
  "Хяналт шалгалт эхэлсэн огноо": (r) => (inspectionText(r.zr_hs_ehelsen) ? inspectionDate(r.zr_hs_ehelsen) : ""),
  "Объектын нэр": (r) => inspectionText(r.zr_hs_obyekt_ner),
  "Хяналт шалгалт дууссан огноо": (r) => (inspectionText(r.zr_hs_duussan) ? inspectionDate(r.zr_hs_duussan) : ""),
  "Регистрийн дугаар": (r) => inspectionText(r.zr_hs_register),
  "Шаардлага хангасан асуултын тоо": (r) => inspectionText(r.zr_hs_hangasan_too),
  /* 2026-11-29-ний маягтад `zr_hs_hangaagui_onoo` → `zr_hs_avsan_onoo` (хангаагүй асуултын онооны нийлбэр) */
  "Шаардлага хангаагүй нийт оноо": (r) => inspectionText(r.zr_hs_avsan_onoo) || inspectionText(r.zr_hs_hangaagui_onoo),
  "Хууль сахин мөрдөлтийн хувь": (r) => pct(r.zr_hs_huuli_huvi),
  "Эрсдэл үүсэх магадлалын хувь": (r) => pct(r.zr_hs_ersdel_huvi),
  "Эрсдэл үүсэх магадлал": (r) => inspectionText(r.zr_hs_ersdel),
};

/*
  WORD МАЯГТЫН БАЙРЛАЛ (хэрэглэгч 2026-12-01: "yg ashigladag word … tsaasnii hemjee ungu logo bairshil …
  buh zuiliig uildeeguigeer yg oruul"). Эх: `ХХ/hynaltiin huudas/01.1.4 ….docx` — 11 хуудсанд НЭГ загвар.
  Толгой: зүүн баганад тодорхойлох талбар (хоёр цэгтэй), баруун баганад удирдамж, огноо (цэгээр
  дүүргэсэн мөр), доор нь гурван бүлэг онооны хайрцаг (Word-д сүүдэртэй дөрвөлжин зураг).
*/
const FIELDS_LEFT = ["Хяналтын байгууллага", "Шалгуулагч этгээдийн нэр", "Объектын нэр", "Регистрийн дугаар"];
const FIELDS_RIGHT = ["Удирдамжийн дугаар", "Хяналт шалгалт эхэлсэн огноо", "Хяналт шалгалт дууссан огноо"];
const BOXES: [string, string][][] = [
  [["Шаардлага хангасан асуултын тоо:", "Шаардлага хангасан асуултын тоо"], ["Шаардлага хангаагүй нийт оноо", "Шаардлага хангаагүй нийт оноо"]],
  [["Хууль сахин мөрдөлтийн хувь:", "Хууль сахин мөрдөлтийн хувь"], ["Эрсдэл үүсэх магадлалын хувь", "Эрсдэл үүсэх магадлалын хувь"]],
  [["Эрсдэл үүсэх магадлал", "Эрсдэл үүсэх магадлал"]],
];
/** Хүснэгтийн баганын өргөн, px — Word-ийн `tblGrid` twip ÷ 15 (96 dpi) */
const COLS = [28.5, 179.5, 236.3, 47.2, 47.2, 47.3, 66.4];
/** Тушаалын хавсралтын мөр — Word-д зөвхөн 01.1.4-д бичигдсэн, бусад хуудас ижил тушаалынх */
const ORDER = ["Байгаль орчин, уур амьсгалын өөрчлөлтийн сайдын", "20… оны …сарын ..-ны өдрийн", "…дугаар тушаалын дүгээр хавсралт"];

/* ---------------------------------------------------------------- бие */

function Mark({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"));
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <mark key={i} className={styles.highlight}>
            {p}
          </mark>
        ) : (
          p
        ),
      )}
    </>
  );
}

/** Хуулийн нүдийг босоогоор нэгтгэх мөрийн тоо (`lawCont`) — хайлтын үед нэгтгэхгүй */
function spans(items: Item[], merge: boolean): number[] {
  const out = items.map(() => 1);
  if (!merge) return out;
  for (let i = items.length - 1; i > 0; i--) {
    if (items[i].lawCont) {
      out[i - 1] += out[i];
      out[i] = 0;
    }
  }
  return out;
}

function TextEdit({ value, onChange, label, strong }: { value: string; onChange: (v: string) => void; label: string; strong?: boolean }) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      rows={1}
      className={cn(styles.input, strong && styles.inputStrong)}
    />
  );
}

function ScoreEdit({ value, onChange, label, warn }: { value: Score; onChange: (v: Score) => void; label: string; warn?: boolean }) {
  return (
    <input
      value={String(value)}
      onChange={(e) => onChange(readScore(e.target.value))}
      aria-label={label}
      inputMode="numeric"
      className={cn("num", styles.input, styles.score, warn && styles.warn)}
    />
  );
}

type Patch = (it: Item) => Item;
type Editor = {
  item: (section: number | null, i: number, p: Patch) => void;
  section: (si: number, p: Partial<ChecklistSection>) => void;
  doc: (p: Partial<Checklist>) => void;
};

function Rows({ items, q, editor, filled, lead, onPatch }: {
  items: Item[];
  q: string;
  editor?: Editor;
  filled?: Filled;
  /** Хэсгийн өмнөх урьдчилсан асуулт — Word-д онооны 4 нүд шаргал (`FAD3B4`) */
  lead?: boolean;
  onPatch: (i: number, p: Patch) => void;
}) {
  const rs = spans(items, !q);
  const edit = !!editor;
  return (
    <>
      {items.map((it, i) => {
        const got = filled ? gotOf(it, filled) : null;
        return (
          <tr key={`${it.no}-${i}`} className={cn(got?.tone === "unmet" && styles.unmetRow, lead && styles.leadRow)}>
            <td className={cn("num", styles.center)}>{it.no}</td>
            {rs[i] > 0 && (
              <td rowSpan={rs[i]} className={styles.law}>
                {edit ? (
                  <TextEdit value={it.law} label={`№ ${it.no} хууль`} onChange={(v) => onPatch(i, (x) => ({ ...x, law: v }))} />
                ) : (
                  <Mark text={it.law} q={q} />
                )}
              </td>
            )}
            <td className={styles.question}>
              {edit ? (
                <TextEdit value={it.question} label={`№ ${it.no} асуулт`} onChange={(v) => onPatch(i, (x) => ({ ...x, question: v }))} />
              ) : (
                <Mark text={it.question} q={q} />
              )}
            </td>
            <td className={cn("num", styles.center)}>
              {edit ? <ScoreEdit value={it.yes} label={`№ ${it.no} хангасан`} onChange={(v) => onPatch(i, (x) => ({ ...x, yes: v }))} /> : scoreText(it.yes)}
            </td>
            <td className={cn("num", styles.center)}>
              {edit ? <ScoreEdit value={it.no_} label={`№ ${it.no} хангаагүй`} onChange={(v) => onPatch(i, (x) => ({ ...x, no_: v }))} /> : scoreText(it.no_)}
            </td>
            <td className={cn(styles.got, got?.tone && styles[got.tone], "num")}>{got?.text}</td>
            <td />
          </tr>
        );
      })}
    </>
  );
}

function Sheet({ doc, q, editor, filled }: { doc: Checklist; q: string; editor?: Editor; filled?: Filled }) {
  const edit = !!editor;
  const match = (it: Item) => !q || `${it.law} ${it.question}`.toLocaleLowerCase("mn").includes(q.toLocaleLowerCase("mn"));
  const intro = doc.intro.filter(match);
  const sections = doc.sections
    .map((s, si) => ({ ...s, si, items: s.items.filter(match) }))
    .filter((s) => !q || s.items.length);
  const found = intro.length + sections.reduce((n, s) => n + s.items.length, 0);
  const sectionSum = doc.sections.reduce((n, s) => n + pts(s.no_), 0);
  const total = filled ? gotSum(allItems(doc), filled) : null;

  /* "Шаардлага хангаагүй нийт оноо" — систем хариултаас ӨӨРӨӨ бодно (= "НИЙТ ОНОО"-ны "Авсан оноо").
     Survey-ийн `zr_hs_avsan_onoo` давхаргад талбаргүй тул хадгалагддаггүй (хэрэглэгч 2026-12-01: "system shuud bodhoor").
     Хариулт огт байхгүй бол survey-ийн утга (хуучин `zr_hs_hangaagui_onoo`) руу буцна. */
  const value = (f: string) => {
    if (!filled) return "";
    if (f === "Шаардлага хангаагүй нийт оноо" && total != null) return num(total);
    return HEADER[f]?.(filled.row) ?? "";
  };

  return (
    <article className={cn(styles.sheet, edit && styles.editing)}>
      <div className={styles.order}>
        {(doc.order.length ? doc.order : ORDER).map((l) => (
          <p key={l}>{l}</p>
        ))}
      </div>

      {/* eslint-disable-next-line @next/next/no-img-element -- статик экспорт, Word-ийн зураг тэр чигээрээ */}
      <img src={asset("/checklist/soyombo.png")} alt="" className={styles.logo} />

      <header className={styles.head}>
        {edit ? (
          <TextEdit value={doc.title} label="Гарчиг" strong onChange={(v) => editor.doc({ title: v })} />
        ) : (
          /* "ХЯНАЛТЫН ХУУДАС" гарчгийн ШУУД АРД, нэг урсгалаар (хэрэглэгч 2026-12-01) */
          <h2>
            {/^\d/.test(doc.code) && `№ ${doc.code} `}
            {doc.title} {doc.subtitle}
          </h2>
        )}
        {edit && <p className={styles.subtitle}>{doc.subtitle}</p>}
      </header>

      <div className={styles.fields}>
        <dl>
          {FIELDS_LEFT.map((f) => (
            <div key={f}>
              <dt>{f}:</dt>
              <dd>{value(f)}</dd>
            </div>
          ))}
        </dl>
        <dl>
          {FIELDS_RIGHT.map((f) => (
            <div key={f}>
              <dt>{f}</dt>
              <dd>{value(f) || <span className={styles.dots}>{".".repeat(f === "Удирдамжийн дугаар" ? 29 : 13)}</span>}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className={styles.boxes}>
        {BOXES.map((group, gi) => (
          <div key={gi} className={styles.boxGroup}>
            {group.map(([label, key]) => (
              <div key={key} className={styles.boxRow}>
                <span className={styles.boxLabel}>{label}</span>
                <span className={styles.box}>{value(key)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      <h3 className={styles.part}>Хяналт шалгалтын асуултууд, үнэлгээ</h3>

      {doc.pending ? (
        <div className={styles.pending}>Мэдээлэл хүлээгдэж байна</div>
      ) : q && !found ? (
        <p className={styles.empty}>Тохирох асуулт байхгүй</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            {/* Word-ийн `tblGrid` (twip ÷ 15 = px): 428 · 2693 · 3545 · 708 · 708 · 709 · 996 */}
            <colgroup>
              {COLS.map((w, i) => (
                <col key={i} style={{ width: w }} />
              ))}
            </colgroup>
            <thead>
              <tr className={styles.headRow}>
                <th rowSpan={2}>№</th>
                <th rowSpan={2}>Хууль тогтоомж, дүрэм, журам, стандартын нэр, зүйл, заалт</th>
                <th rowSpan={2} className={styles.qHead}>Асуулт</th>
                <th colSpan={2}>Батлагдсан оноо</th>
                <th rowSpan={2}>Авсан оноо</th>
                <th rowSpan={2} className={styles.top}>Гүйцэт гэлийн шалгалт</th>
              </tr>
              <tr className={styles.rotRow}>
                <th>
                  <span className={styles.rot}>Шаардлага хангасан</span>
                </th>
                <th>
                  <span className={styles.rot}>Шаардлага хангаагүй</span>
                </th>
              </tr>
              <tr className={styles.colNo}>
                <th />
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <th key={n} className={cn(n === 2 && styles.qHead)}>
                    {n}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <Rows items={intro} q={q} editor={editor} filled={filled} lead={doc.sections.length > 0} onPatch={(i, p) => editor?.item(null, i, p)} />
              {sections.map((s) => {
                const got = filled ? gotSum(s.items, filled) : null;
                return (
                  <React.Fragment key={s.si}>
                    <tr className={styles.section}>
                      <td colSpan={3}>
                        {edit ? (
                          <span className="flex items-center gap-1.5">
                            {s.no && <span className="shrink-0">{s.no}.</span>}
                            <TextEdit value={s.title} label={`${s.no || s.si + 1} хэсгийн нэр`} strong onChange={(v) => editor.section(s.si, { title: v })} />
                          </span>
                        ) : (
                          <>
                            {s.no && `${s.no}. `}
                            {s.title}
                          </>
                        )}
                      </td>
                      <td className={cn("num", styles.center)}>
                        {edit ? <ScoreEdit value={s.yes} label={`${s.title} хангасан`} onChange={(v) => editor.section(s.si, { yes: v })} /> : scoreText(s.yes)}
                      </td>
                      <td className={cn("num", styles.center)}>
                        {edit ? (
                          <ScoreEdit
                            value={s.no_}
                            label={`${s.title} хангаагүй`}
                            warn={typeof s.no_ === "number" && s.no_ !== sumNo(s.items)}
                            onChange={(v) => editor.section(s.si, { no_: v })}
                          />
                        ) : (
                          scoreText(s.no_)
                        )}
                      </td>
                      <td className={cn("num", styles.center, got && styles.unmet)}>{got != null ? num(got) : ""}</td>
                      <td />
                    </tr>
                    <Rows items={s.items} q={q} editor={editor} filled={filled} onPatch={(i, p) => editor?.item(s.si, i, p)} />
                  </React.Fragment>
                );
              })}
              {doc.total && !q && (
                <tr className={styles.total}>
                  <td colSpan={3}>НИЙТ ОНОО</td>
                  <td className={cn("num", styles.center)}>
                    {edit ? (
                      <ScoreEdit value={doc.total.yes} label="Нийт оноо хангасан" onChange={(v) => editor.doc({ total: { ...doc.total!, yes: v } })} />
                    ) : (
                      scoreText(doc.total.yes)
                    )}
                  </td>
                  <td className={cn("num", styles.center)}>
                    {edit ? (
                      <ScoreEdit
                        value={doc.total.no}
                        label="Нийт оноо хангаагүй"
                        warn={typeof doc.total.no === "number" && doc.total.no !== sectionSum + sumNo(doc.intro)}
                        onChange={(v) => editor.doc({ total: { ...doc.total!, no: v } })}
                      />
                    ) : (
                      scoreText(doc.total.no)
                    )}
                  </td>
                  <td className={cn("num", styles.center, total && styles.unmet)}>{total != null ? num(total) : ""}</td>
                  <td />
                </tr>
              )}
            </tbody>
          </table>

          {/* Word-д нэг хүснэгтийн үргэлжлэл, мөрүүд өөр баганын хуваалттай: 4725 | 5061 twip */}
          {!q && doc.measures.length > 0 && (
            <table className={cn(styles.table, styles.tail)}>
              <colgroup>
                <col style={{ width: 315 }} />
                <col />
              </colgroup>
              <tbody>
                {doc.measures.map((m) => (
                  <tr key={m.label} className={styles.measure}>
                    <td>{m.label}:</td>
                    <td>{m.result}:</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* Баталгаажуулалт: 3361 | 3304 | 3121 twip */}
          {!q && doc.signers.length > 0 && (
            <table className={cn(styles.table, styles.tail, styles.sign)}>
              <colgroup>
                <col style={{ width: 224 }} />
                <col style={{ width: 220 }} />
                <col />
              </colgroup>
              <tbody>
                <tr className={styles.signHead}>
                  <td colSpan={doc.signers.length}>БАТАЛГААЖУУЛАЛТ</td>
                </tr>
                <tr className={styles.signTitle}>
                  {doc.signers.map((s, i) => (
                    <td key={i} className={cn(i > 0 && styles.centerText)}>
                      {s.title}
                    </td>
                  ))}
                </tr>
                {[0, 1].map((li) => (
                  <React.Fragment key={li}>
                    <tr className={styles.signGap}>
                      {doc.signers.map((_, i) => (
                        <td key={i} />
                      ))}
                    </tr>
                    <tr className={styles.signLine}>
                      {doc.signers.map((s, i) => (
                        <td key={i}>{s.lines[li] ?? ""}</td>
                      ))}
                    </tr>
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {!q && doc.note && <p className={styles.note}>{doc.note}</p>}
    </article>
  );
}

/** Хадгалахын өмнөх ялгаа — логт хуучин → шинэ (`detail` ≤ 4000 тэмдэгт тул эхний 40) */
function diffOf(a: Checklist, b: Checklist) {
  const out: { at: string; from: string; to: string }[] = [];
  const put = (at: string, x: unknown, y: unknown) => {
    if (String(x) !== String(y)) out.push({ at, from: String(x), to: String(y) });
  };
  put("Гарчиг", a.title, b.title);
  const items = (pre: string, xs: Item[], ys: Item[]) =>
    xs.forEach((x, i) => {
      const y = ys[i];
      if (!y) return;
      const at = `${pre}№ ${x.no || i + 1}`;
      put(`${at} хууль`, x.law, y.law);
      put(`${at} асуулт`, x.question, y.question);
      put(`${at} хангасан`, x.yes, y.yes);
      put(`${at} хангаагүй`, x.no_, y.no_);
    });
  items("", a.intro, b.intro);
  a.sections.forEach((s, i) => {
    const t = b.sections[i];
    if (!t) return;
    const at = s.no || s.title.slice(0, 30);
    put(`${at} хэсгийн нэр`, s.title, t.title);
    put(`${at} хэсэг хангасан`, s.yes, t.yes);
    put(`${at} хэсэг хангаагүй`, s.no_, t.no_);
    items(`${at} · `, s.items, t.items);
  });
  if (a.total && b.total) {
    put("Нийт оноо хангасан", a.total.yes, b.total.yes);
    put("Нийт оноо хангаагүй", a.total.no, b.total.no);
  }
  return out;
}

function useChecklists() {
  const [source, setSource] = React.useState<ChecklistSource>({ data: SEED, remote: false, canEdit: false, owner: null });
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    let alive = true;
    loadChecklists().then(
      (s) => {
        if (alive) {
          setSource(s);
          setError(null);
        }
      },
      (e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : "Хяналтын хуудас уншигдсангүй");
      },
    );
    return () => {
      alive = false;
    };
  }, []);
  return { source, setSource, error };
}

/* ---------------------------------------------------------------- томруулах, жижигрүүлэх */

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.1;

/** Хуудасны томруулалт — CSS `zoom` (layout хамт томордог тул гүйлгүүр зөв) */
function useZoom() {
  const [zoom, setZoom] = React.useState(1);
  const by = (d: number) => setZoom((z) => Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z + d)) * 10) / 10);
  return { zoom, by, reset: () => setZoom(1) };
}

function ZoomControl({ zoom, by, reset }: ReturnType<typeof useZoom>) {
  return (
    <div className={styles.zoom}>
      <button type="button" onClick={() => by(-ZOOM_STEP)} disabled={zoom <= ZOOM_MIN} aria-label="Жижигрүүлэх" title="Жижигрүүлэх">
        <Minus size={13} aria-hidden />
      </button>
      <button type="button" onClick={reset} className="num" title="Анхны хэмжээ" aria-label="Анхны хэмжээ">
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" onClick={() => by(ZOOM_STEP)} disabled={zoom >= ZOOM_MAX} aria-label="Томруулах" title="Томруулах">
        <Plus size={13} aria-hidden />
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- хуудас сонгох */

/** Эх маягтын зарим гарчиг бүхэлдээ ТОМ ҮСГЭЭР — жагсаалтад нэг хэвээр (эхний үсэг том) */
const titleCase = (t: string) => (t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t);
/** Дугаар (`01.1.4`, `6.1`) — дугааргүй хуудсанд хоосон */
const codeNo = (c: Checklist) => c.code.match(/^\d[\d.]*/)?.[0] ?? "";

function ChecklistPicker({ lists, value, onPick, disabled }: { lists: Checklist[]; value: string; onPick: (key: string) => void; disabled?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  const current = lists.find((c) => c.key === value) ?? lists[0];

  React.useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div ref={box} className={styles.picker}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Хяналтын хуудас сонгох"
        className={cn(styles.pickerButton, open && styles.pickerOpen)}
      >
        {codeNo(current) && <span className={cn("num", styles.pickerCode)}>{codeNo(current)}</span>}
        <span className="min-w-0 flex-1 truncate">{titleCase(current.title)}</span>
        <ChevronDown size={13} className={cn("shrink-0 text-ink-3 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <ul role="listbox" aria-label="Хяналтын хуудас" className={styles.pickerList}>
          {lists.map((c) => {
            const on = c.key === current.key;
            return (
              <li key={c.key} role="option" aria-selected={on}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(c.key);
                    setOpen(false);
                  }}
                  className={cn(styles.pickerRow, on && styles.pickerRowOn)}
                >
                  <span className={cn("num", styles.pickerNo)}>{codeNo(c)}</span>
                  <span className="min-w-0 flex-1">
                    <span className={styles.pickerTitle}>{titleCase(c.title)}</span>
                    <span className={styles.pickerMeta}>
                      {c.pending ? "Асуулт бүртгэгдээгүй" : `${num(allItems(c).length)} асуулт${c.total ? ` · ${scoreText(c.total.no)} оноо` : ""}`}
                    </span>
                  </span>
                  {on && <Check size={13} className="mt-0.5 shrink-0 text-(--tone)" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- PDF татах */

/*
  ТАТАХ — PDF ФАЙЛ ШУУД (хэрэглэгч 2026-12-01: "tatah deer darahaar print garh ireed bn" — хэвлэх цонх БИШ, файл).
  · Цаасыг ХӨТӨЧ ӨӨРӨӨ зураг болгоно: хуудасны CSS ба цаасны хуулбарыг SVG `foreignObject`-д хийж canvas-д
    зурна — дэлгэцийнхтэй ЯГ ИЖИЛ (босоо бичвэр, мөрийн өндөр). ⚠ html2canvas туршиж БУЦААГДСАН: орчин үеийн
    өнгө (oklch, lab) дээр унадаг, `writing-mode`-ыг дэмждэггүй, бичвэрийг хэдэн px доош зурж нүдний сүүлийн
    мөрийг хүрээн дээр таслав.
  · PDF нь jsPDF — npm-д НЭМЭЭГҮЙ, товч дарах үед л CDN-ээс (three.js-тэй нэг арга: Esri-ийн AMD `define`-ийг
    синхрон гүйцэтгэлийн агшинд нууна, `latrine-sim-3d.ts`).
  · A4 хуудсанд хуваана: зүсэлт нь МӨРИЙН ДООД ИРМЭГ дээр (мөр хоёр хуудсанд тасрахгүй), 2-р хуудаснаас дээд
    зах 61px (Word-ийн 920 twip). Бичвэр зураг тул PDF-д сонгогдохгүй.
*/
const JSPDF_URL = "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js";
const PAGE_W = 795;
const PAGE_H = 1123;
const MARGIN_TOP = 61;
const MARGIN_BOTTOM = 41;
/* 3× ≈ 290 dpi (A4 795px). 2× + JPEG-ийн бичвэр бүдэг байв (хэрэглэгч 2026-12-01: "chanar muu") */
const SCALE = 3;

type PdfDoc = { addPage: () => void; addImage: (d: string, f: string, x: number, y: number, w: number, h: number, alias?: string, compression?: string) => void; save: (n: string) => void };
type JsPdf = new (o: object) => PdfDoc;
let jsPdfP: Promise<JsPdf> | null = null;

function loadJsPdf(): Promise<JsPdf> {
  const w = window as unknown as { jspdf?: { jsPDF: JsPdf }; define?: unknown };
  if (w.jspdf?.jsPDF) return Promise.resolve(w.jspdf.jsPDF);
  jsPdfP ??= (async () => {
    // eslint-disable-next-line no-restricted-globals -- нээлттэй CDN (jsDelivr, CORS *), портал биш
    const res = await fetch(JSPDF_URL).catch(() => null);
    if (!res?.ok) throw new Error("PDF үүсгэх сан ачаалагдсангүй (интернэт холболтоо шалгана уу)");
    const code = await res.text();
    const def = w.define;
    w.define = undefined;
    try {
      const el = document.createElement("script");
      el.textContent = code;
      document.head.appendChild(el);
    } finally {
      w.define = def;
    }
    if (!w.jspdf?.jsPDF) throw new Error("PDF үүсгэх сан ачаалагдсангүй");
    return w.jspdf.jsPDF;
  })().catch((e) => {
    jsPdfP = null;
    throw e;
  });
  return jsPdfP;
}

/** Хуудасны бүх CSS-ийн бичвэр (dev-д `<style>`, бүтээлтэд нэг эх үүсвэрийн `<link>`) */
function pageCss(): string {
  const out: string[] = [];
  for (const sheet of [...document.styleSheets]) {
    try {
      for (const rule of [...sheet.cssRules]) out.push(rule.cssText);
    } catch {
      /* өөр эх үүсвэрийн хуудас (Google Fonts гэх мэт) — уншигдахгүй, алгасна */
    }
  }
  return out.join("\n");
}

async function dataUrl(src: string): Promise<string> {
  // eslint-disable-next-line no-restricted-globals -- сайтын өөрийн статик зураг (лого), портал биш
  const blob = await fetch(src).then((r) => r.blob());
  return new Promise((ok, fail) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result));
    fr.onerror = () => fail(fr.error);
    fr.readAsDataURL(blob);
  });
}

/** Цаасны хуулбарыг (баримтад байрлуулсан, `width` = цаас) canvas-д зурна */
async function renderSheet(sheet: HTMLElement): Promise<HTMLCanvasElement> {
  const height = Math.ceil(sheet.getBoundingClientRect().height);
  const copy = sheet.cloneNode(true) as HTMLElement;
  for (const img of [...copy.querySelectorAll("img")]) img.setAttribute("src", await dataUrl(img.src));
  const wrap = document.createElement("div");
  wrap.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  wrap.style.cssText = `width:${PAGE_W}px;height:${height}px;background:#fff`;
  const style = document.createElement("style");
  style.textContent = pageCss();
  wrap.append(style, copy);
  const xhtml = new XMLSerializer().serializeToString(wrap);
  /* ⚠ SVG-ийн ӨӨРИЙН хэмжээ нь SCALE дахин том (`viewBox` нь цаасны px) — хөтөч SVG-г өөрийн хэмжээгээр
     растерчилдаг тул canvas дээр `ctx.scale`-ээр томруулахад бичвэр 1×-ийн бүдгээрээ сунаж байв ("chanar muu"). */
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_W * SCALE}" height="${height * SCALE}" viewBox="0 0 ${PAGE_W} ${height}"><foreignObject x="0" y="0" width="${PAGE_W}" height="${height}">${xhtml}</foreignObject></svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = PAGE_W * SCALE;
  canvas.height = height * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("PDF үүсгэж чадсангүй");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Хуудас бүрийн зүсэлтийн цэгүүд (цаасны px) — мөрийн доод ирмэгээр */
function pageCuts(sheet: HTMLElement): number[] {
  const top = sheet.getBoundingClientRect().top;
  const height = Math.ceil(sheet.getBoundingClientRect().height);
  const marks = [...sheet.querySelectorAll("tr, p, h3, header, dl > div")]
    .map((el) => Math.ceil(el.getBoundingClientRect().bottom - top) + 1)
    .filter((y) => y > 0 && y < height)
    .sort((x, y) => x - y);
  const cuts = [0];
  let start = 0;
  let room = PAGE_H - MARGIN_BOTTOM;
  while (height - start > room) {
    const limit = start + room;
    const best = marks.filter((y) => y > start + 40 && y <= limit).pop() ?? limit;
    cuts.push(best);
    start = best;
    room = PAGE_H - MARGIN_TOP - MARGIN_BOTTOM;
  }
  cuts.push(height);
  return cuts;
}

async function downloadSheet(box: HTMLElement | null, name: string) {
  const source = box?.querySelector("article");
  if (!source) return;
  const jsPDF = await loadJsPdf();
  /* Томруулалтгүй хуулбар — дэлгэцийн гадна, цаасны бодит өргөнөөр (зүсэлтийг хэмжихэд) */
  const holder = document.createElement("div");
  holder.style.cssText = `position:fixed;left:-10000px;top:0;width:${PAGE_W}px;zoom:1`;
  const sheet = source.cloneNode(true) as HTMLElement;
  sheet.style.border = "0";
  sheet.style.outline = "0";
  holder.appendChild(sheet);
  document.body.appendChild(holder);
  try {
    const cuts = pageCuts(sheet);
    const canvas = await renderSheet(sheet);
    const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
    const pt = 595.28 / PAGE_W;
    for (let i = 0; i < cuts.length - 1; i++) {
      const from = cuts[i];
      const h = cuts[i + 1] - from;
      const part = document.createElement("canvas");
      part.width = canvas.width;
      part.height = Math.round(h * SCALE);
      part.getContext("2d")?.drawImage(canvas, 0, Math.round(from * SCALE), canvas.width, part.height, 0, 0, canvas.width, part.height);
      if (i > 0) pdf.addPage();
      /* PNG — алдагдалгүй, бичвэрийн ирмэг хурц (JPEG ирмэгийг бүдгэрүүлдэг) */
      pdf.addImage(part.toDataURL("image/png"), "PNG", 0, i === 0 ? 0 : MARGIN_TOP * pt, PAGE_W * pt, h * pt, undefined, "FAST");
    }
    pdf.save(`${name.replace(/[\\/:*?"<>|]/g, "").trim()}.pdf`);
  } finally {
    holder.remove();
  }
}

function DownloadButton({ run }: { run: () => Promise<void> }) {
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        setFailed(null);
        try {
          await run();
        } catch (e) {
          setFailed(e instanceof Error ? e.message : "PDF үүсгэж чадсангүй");
        } finally {
          setBusy(false);
        }
      }}
      className={cn(styles.button, failed && styles.failed)}
      title={failed ?? "PDF файлаар татах"}
    >
      {busy ? <Loader2 size={13} className="animate-spin" aria-hidden /> : failed ? <AlertTriangle size={13} aria-hidden /> : <Download size={13} aria-hidden />}
      Татах
    </button>
  );
}

/* ---------------------------------------------------------------- "Хяналтын хуудас" цэс */

export function ChecklistDocument() {
  const { source, setSource, error: loadError } = useChecklists();
  const lists = React.useMemo(() => withPending(source.data.checklists), [source.data.checklists]);
  const [key, setKey] = React.useState(lists[0]?.key ?? "");
  const [query, setQuery] = React.useState("");
  const [draft, setDraft] = React.useState<Checklist | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const zoom = useZoom();
  const sheetBox = React.useRef<HTMLDivElement>(null);

  const saved = lists.find((c) => c.key === key) ?? lists[0];
  const edit = draft !== null;
  const doc = draft ?? saved;

  if (!doc) {
    return (
      <div className="hatch flex h-full items-center justify-center rounded-xs border border-dashed border-line-2">
        <p className="px-6 text-center text-[12.5px] leading-snug text-ink-3">Мэдээлэл хүлээгдэж байна</p>
      </div>
    );
  }

  const changes = draft && saved ? diffOf(saved, draft) : [];

  const editor: Editor = {
    item: (si, i, p) =>
      setDraft((d) =>
        !d
          ? d
          : si == null
            ? { ...d, intro: d.intro.map((x, j) => (j === i ? p(x) : x)) }
            : { ...d, sections: d.sections.map((s, k) => (k === si ? { ...s, items: s.items.map((x, j) => (j === i ? p(x) : x)) } : s)) },
      ),
    section: (si, p) => setDraft((d) => (d ? { ...d, sections: d.sections.map((s, k) => (k === si ? { ...s, ...p } : s)) } : d)),
    doc: (p) => setDraft((d) => (d ? { ...d, ...p } : d)),
  };

  const start = () => {
    setQuery("");
    setSaveError(null);
    setDraft(structuredClone(saved));
  };
  const cancel = () => {
    setDraft(null);
    setSaveError(null);
  };
  const save = async () => {
    if (!draft || !saved || !source.owner) return;
    if (!changes.length) return cancel();
    setSaving(true);
    setSaveError(null);
    const next: ChecklistData = { ...source.data, checklists: source.data.checklists.map((c) => (c.key === draft.key ? draft : c)) };
    try {
      const stored = await saveChecklists(source.owner, next);
      logEvent({
        kind: "edit",
        scope: "hyanalt",
        tab: "questions",
        layer: `checklist:${draft.code}`,
        action: "update",
        detail: { changes: changes.slice(0, 40), total: changes.length },
      });
      setSource({ ...source, data: stored });
      setDraft(null);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Хадгалагдсангүй");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.root}>
      <div className={styles.toolbar}>
        <span className={styles.toolIcon}>
          <ClipboardList size={15} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <span className="eyebrow block">Хяналтын хуудас</span>
          {lists.length > 1 ? (
            <ChecklistPicker lists={lists} value={doc.key} onPick={setKey} disabled={edit} />
          ) : (
            <span className="mt-0.5 block truncate text-[12px] text-ink-2">№ {doc.code}</span>
          )}
        </div>
        {/* Хэсэг · асуулт · нийт оноогийн тоо ХАСАГДСАН (хэрэглэгч 2026-12-01: "del") — сонгох цэс, цаас өөрөө хэлнэ */}
        {/* Хайлт → томруулалт (хэрэглэгч 2026-12-01: "2-iin bairiig soli") */}
        {edit ? (
          <div className="flex items-center gap-2">
            <ZoomControl {...zoom} />
            <span className="text-[11px] text-ink-3">{changes.length ? `${num(changes.length)} өөрчлөлт` : "Өөрчлөлт байхгүй"}</span>
            <button type="button" onClick={cancel} disabled={saving} className={styles.button}>
              <X size={13} aria-hidden />
              Цуцлах
            </button>
            <button type="button" onClick={save} disabled={saving || !changes.length} className={cn(styles.button, styles.primary)}>
              {saving ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Check size={13} aria-hidden />}
              Хадгалах
            </button>
          </div>
        ) : (
          <>
            <label className={styles.search}>
              <Search size={13} className="shrink-0 text-ink-3" aria-hidden />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Асуулт, хууль хайх…" aria-label="Асуулт, хууль хайх" />
              {query && (
                <button type="button" onClick={() => setQuery("")} aria-label="Цэвэрлэх" className={styles.clear}>
                  <X size={12} />
                </button>
              )}
            </label>
            <ZoomControl {...zoom} />
            {source.canEdit && !doc.pending && (
              <button type="button" onClick={start} className={styles.button}>
                <Pencil size={13} aria-hidden />
                Засах
              </button>
            )}
            <DownloadButton
              run={() => {
                /* хайлтаар шүүсэн бол бүтэн хуудсыг */
                if (query) flushSync(() => setQuery(""));
                return downloadSheet(sheetBox.current, `Хяналтын хуудас ${doc.code}`);
              }}
            />
          </>
        )}
      </div>

      {(saveError || loadError) && (
        <p className={styles.error}>
          <AlertTriangle size={13} className="shrink-0" aria-hidden />
          {saveError ?? loadError}
        </p>
      )}

      <div className={styles.body}>
        <div ref={sheetBox} style={{ zoom: zoom.zoom }}>
          <Sheet doc={doc} q={edit ? "" : query.trim()} editor={edit ? editor : undefined} />
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- бүртгэлийн бөглөсөн хуудас */

export function ChecklistRecord({ row, checklist, title, onClose }: { row: Row; checklist: string; title: string; onClose: () => void }) {
  const { source, error } = useChecklists();
  const zoom = useZoom();
  const sheetBox = React.useRef<HTMLDivElement>(null);
  const doc = withPending(source.data.checklists).find((c) => c.key === checklist);
  const filled = React.useMemo<Filled>(() => {
    const answers = new Map<string, Answer>();
    for (const it of doc ? allItems(doc) : []) {
      const a = it.field ? answerOf(row[it.field]) : null;
      if (it.field && a) answers.set(it.field, a);
    }
    return { row, answers };
  }, [doc, row]);

  React.useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  const answered = filled.answers.size;
  const count = doc ? allItems(doc).length : 0;
  const unmet = [...filled.answers.values()].filter((a) => a === "unmet").length;

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Хяналтын хуудас">
      <div className={styles.root}>
        <div className={styles.toolbar}>
          <span className={styles.toolIcon}>
            <ClipboardList size={15} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <span className="eyebrow block">Хяналтын хуудас{doc && ` · ${/^\d/.test(doc.code) ? `№ ${doc.code}` : doc.code}`}</span>
            <span className="mt-0.5 block truncate text-[12.5px] text-ink" title={title}>
              {title}
            </span>
          </div>
          {doc && (
            <div className={styles.stats}>
              <span>
                <b className="num">{num(answered)}</b>/{num(count)} хариулсан
              </span>
              <span>
                <b className={cn("num", unmet > 0 && styles.unmet)}>{num(unmet)}</b> шаардлага хангаагүй
              </span>
            </div>
          )}
          {doc && <ZoomControl {...zoom} />}
          {doc && <DownloadButton run={() => downloadSheet(sheetBox.current, `Хяналтын хуудас ${doc.code} — ${title}`)} />}
          <button type="button" onClick={onClose} className={styles.button}>
            <X size={13} aria-hidden />
            Хаах
          </button>
        </div>
        {error && (
          <p className={styles.error}>
            <AlertTriangle size={13} className="shrink-0" aria-hidden />
            {error}
          </p>
        )}
        <div className={styles.body}>
          {doc ? (
            <div ref={sheetBox} style={{ zoom: zoom.zoom }}>
              <Sheet doc={doc} q="" filled={filled} />
            </div>
          ) : (
            <p className={styles.empty}>Энэ хяналтын хуудасны асуулт бүртгэгдээгүй байна</p>
          )}
        </div>
      </div>
    </div>
  );
}
