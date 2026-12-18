"use client";

/**
 * Байгууллагын арга хэмжээний хөтөлбөр — САРЫН КАЛЕНДАРЬ.
 *
 * Хэрэглэгчийн хүсэлт (2026-10-22): "календарь оруулаад гараас тэдний
 * өдөр тийм юм гэж бичдэг болгоё". Дата нь порталын `Z03_Arga_hemjee`
 * хүснэгт ({@link EVENTS_EDIT_URL}); хуудас унших view-ээс уншина.
 *
 * ⚠ НЭМЭХ, ЗАСАХ, УСТГАХ нь зөвхөн засварлагч бүлгийн гишүүнд
 * ({@link canEditEvents}) — бусдад товч огт гарахгүй, календарь нь
 * зөвхөн унших. Эрх нь СЕРВЕР дээр хамгаалагдсан тул товчийг нуух нь
 * зөвхөн тав тухын асуудал.
 * ⚠ Сонгосон өдрийн жагсаалт ба маягт нь календарийн БАРУУН талд
 * (нарийн дэлгэцэд доор нь) — тусдаа цонх нээхгүй.
 */

import * as React from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileText,
  GraduationCap,
  Handshake,
  Pencil,
  Plus,
  Sprout,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Panel, PanelHead } from "@/components/ui/panel";
import { DEPARTMENTS, SHORT_NAMES, type Department } from "@/lib/departments";
import {
  canEditEvents,
  deleteEvent,
  fetchEvents,
  saveEvent,
  type EventInput,
  type EventRow,
} from "@/lib/zahirgaa";
import { cn } from "@/lib/utils";
import styles from "./overview.module.css";

const WEEKDAYS = [
  "Даваа",
  "Мягмар",
  "Лхагва",
  "Пүрэв",
  "Баасан",
  "Бямба",
  "Ням",
];
const STATUSES = ["Төлөвлөгөөт", "Хэрэгжсэн", "Хойшлогдсон", "Цуцлагдсан"];
const ALL_DEPTS = "Бүх хэлтэс";

const pad = (n: number) => String(n).padStart(2, "0");
/** Орон нутгийн огнооны түлхүүр "2026-10-22" */
const keyOf = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const weekday = (date: Date) => WEEKDAYS[(date.getDay() + 6) % 7];
const monthLabel = (y: number, m: number) => `${y} оны ${m + 1}-р сар`;

// Z03 stores a date only. A time at the start of the note is optional.
function splitNote(note: string) {
  const match = /^(?:[01]?\d|2[0-3]):[0-5]\d(?=\s|$)/.exec(note.trimStart());
  if (!match) return { time: "", detail: note };
  return { time: match[0].padStart(5, "0"), detail: note.trimStart().slice(match[0].length).trimStart() };
}

/*
  ТӨРӨЛ — өнгө ба тэмдэгтэй (хэрэглэгч 2026-10-22: "төрлөөр өнгө өнгөөр
  харагдана, тэгээд icon-той"). Маягтын СОНГОЛТ тул тогтмол жагсаалт;
  өмнө нь чөлөөт бичвэр байсан тул жагсаалтад байхгүй утга "Бусад"-ын
  өнгө, тэмдгээр өөрийн нэрээрээ гарна.
  ⚠ Өнгө нь зөвхөн ӨНЦГӨӨРӨӨ ялгаатай (L, C ижил — платформын 3-р дүрэм);
  дохионы `--clay` (25), `--ochre` (85) өнцгийг АВААГҮЙ.
*/
type Kind = { label: string; icon: LucideIcon; hue: number };
const KINDS: Kind[] = [
  { label: "Хурал", icon: Users, hue: 255 },
  { label: "Сургалт", icon: GraduationCap, hue: 300 },
  { label: "Өдөрлөг", icon: Sprout, hue: 150 },
  { label: "Уулзалт", icon: Handshake, hue: 195 },
  { label: "Тайлан", icon: FileText, hue: 340 },
  { label: "Шалгалт", icon: ClipboardCheck, hue: 115 },
];
const OTHER: Kind = { label: "Бусад", icon: CalendarDays, hue: 230 };
const kindOf = (label: string): Kind => {
  const k = label.trim().toLowerCase();
  return (
    KINDS.find((x) => x.label.toLowerCase() === k) ?? {
      ...OTHER,
      label: label.trim() || OTHER.label,
    }
  );
};
/** Дүүргэлт, зураас — эх өнгө; бичвэр, тэмдэг — горимд тохирсон гэрэлтэлт */
const kindFill = (k: Kind) => `oklch(0.63 0.14 ${k.hue})`;
const kindInk = (k: Kind) =>
  `oklch(var(--value-l) calc(0.12 * var(--value-c)) ${k.hue})`;

/*
  ХАРИУЦАХ ХЭЛТЭС — ОЛОН СОНГОЛТ (мөн өдөр: "хариуцах хэлтэс multiple").
  `heltes` талбар (300 тэмдэгт) нь хэлтсийн ТОВЧ нэрсийг таслалаар
  хадгална ("ЗУХ, ХХ") — бүтэн нэрсээр бол долоо сонгоход 300-аас хэтэрнэ.
  Бүгдийг сонговол "Бүх хэлтэс". Унших үед бүтэн нэр ч танигдана (анхны
  бичлэгүүд бүтэн нэрээр хадгалагдсан).
*/
type Depts = { all: boolean; list: Department[]; other: string[] };
const parseDepts = (raw: string): Depts => {
  const out: Depts = { all: false, list: [], other: [] };
  for (const part of raw
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean)) {
    if (part === ALL_DEPTS) out.all = true;
    else {
      const d = DEPARTMENTS.find(
        (x) => x.name === part || SHORT_NAMES[x.slug] === part,
      );
      if (d) {
        if (!out.list.includes(d)) out.list.push(d);
      } else out.other.push(part);
    }
  }
  if (out.list.length === DEPARTMENTS.length) out.all = true;
  return out;
};
const formatDepts = (all: boolean, list: Department[]) =>
  all || list.length === DEPARTMENTS.length
    ? ALL_DEPTS
    : DEPARTMENTS.filter((d) => list.includes(d))
        .map((d) => SHORT_NAMES[d.slug] ?? d.name)
        .join(", ");

type Loaded = { rev: number; rows?: EventRow[]; error?: string };

const DEMO_DAY = "2026-12-18";
const DEMO_EVENTS: EventRow[] = ([
  [2, "Хурал", "Шуурхай хурал"],
  [8, "Сургалт", "Ажлын байрны сургалт"],
  [11, "Тайлан", "Явцын тайлан"],
  [15, "Уулзалт", "Хэлтсийн уулзалт"],
  [18, "Хурал", "Хэлтсийн хурал", "09:30"],
  [18, "Сургалт", "Аюулгүй ажиллагааны сургалт", "14:00"],
  [22, "Уулзалт", "Төслийн уулзалт"],
  [25, "Тайлан", "Жилийн тайлан"],
  [29, "Хурал", "Нэгдсэн хурал"],
] as const).map(([day, kind, name, note = ""], i) => ({
  id: -(i + 1), date: new Date(2026, 11, day, 12).getTime(),
  kind, name, note, dept: "", status: "",
}));

export function EventsCalendar() {
  const [rev, setRev] = React.useState(0);
  const [res, setRes] = React.useState<Loaded | null>(null);
  const [editable, setEditable] = React.useState(false);
  const [today] = React.useState(() => keyOf(new Date()));
  const [picked, setPicked] = React.useState(DEMO_DAY);
  const [demoRows, setDemoRows] = React.useState<EventRow[] | null>(DEMO_EVENTS);
  const demo = demoRows !== null;
  const rows = demoRows ?? res?.rows;
  const referenceDay = demo ? DEMO_DAY : today;

  React.useEffect(() => {
    const ac = new AbortController();
    fetchEvents(ac.signal).then(
      (rows) => setRes({ rev, rows }),
      (e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setRes({ rev, error: e instanceof Error ? e.message : String(e) });
      },
    );
    return () => ac.abort();
  }, [rev]);

  React.useEffect(() => {
    const ac = new AbortController();
    canEditEvents(ac.signal).then(setEditable, () => {});
    return () => ac.abort();
  }, []);

  const selectedDate = new Date(`${picked}T12:00:00`);
  const year = selectedDate.getFullYear();
  const month = selectedDate.getMonth();
  /** Маягт: `null` — хаалттай, `id` байхгүй — шинэ, байвал засах */
  const [form, setForm] = React.useState<{
    id?: number;
    input: EventInput;
  } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const events = React.useMemo(() => (rows ?? [])
    .flatMap((row) => row.date === null ? [] : [{
      ...row,
      day: keyOf(new Date(row.date)),
      ...splitNote(row.note),
      category: kindOf(row.kind),
    }])
    .sort((a, b) => a.day.localeCompare(b.day) || (a.time || "24:00").localeCompare(b.time || "24:00")), [rows]);

  const byDay = React.useMemo(() => {
    const map = new Map<string, typeof events>();
    for (const event of events) {
      const list = map.get(event.day);
      if (list) list.push(event);
      else map.set(event.day, [event]);
    }
    return map;
  }, [events]);

  /* Сарын тор: Даваа гарагаас эхэлж, тухайн сарын эзлэх долоо хоног (4–6) —
     тогтмол зургаа байхад хоосон долоо хоног картыг дэмий өндөрсгөж байв */
  const cells = React.useMemo(() => {
    const first = new Date(year, month, 1);
    const lead = (first.getDay() + 6) % 7;
    const days = new Date(year, month + 1, 0).getDate();
    const start = new Date(year, month, 1 - lead);
    return Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => {
      const d = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + i,
      );
      return {
        key: keyOf(d),
        day: d.getDate(),
        inMonth: d.getMonth() === month,
        label: `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}, ${weekday(d)}`,
      };
    });
  }, [year, month]);

  const pick = (key: string) => {
    setPicked(key);
    setForm(null);
    setError(null);
  };
  const shift = (n: number) => {
    const last = new Date(year, month + n + 1, 0).getDate();
    pick(keyOf(new Date(year, month + n, Math.min(selectedDate.getDate(), last))));
  };

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
      setForm(null);
      if (!demo) setRev((r) => r + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!form) return;
    const { id, input } = form;
    if (demoRows) {
      const row = {
        ...input,
        id: id ?? Math.min(0, ...demoRows.map((e) => e.id)) - 1,
        date: new Date(`${input.day}T12:00:00`).getTime(),
      };
      setDemoRows([...demoRows.filter((e) => e.id !== id), row]);
    } else {
      await saveEvent(input, id);
    }
    setPicked(input.day);
  };
  const remove = async (id: number) => {
    if (demoRows) setDemoRows(demoRows.filter((e) => e.id !== id));
    else await deleteEvent(id);
  };

  const dayRows = byDay.get(picked) ?? [];
  const loading = !demo && (!res || res.rev !== rev);
  const monthCount = cells.reduce((sum, c) => sum + (c.inMonth ? byDay.get(c.key)?.length ?? 0 : 0), 0);
  const visibleHues = new Set(cells.flatMap((c) => byDay.get(c.key)?.map((e) => e.category.hue) ?? []));
  const legend = [...KINDS, OTHER].filter((kind) => visibleHues.has(kind.hue));
  const upcoming = events.filter((e) => e.day >= referenceDay && e.day !== picked).slice(0, 6);
  const openNew = () => {
    setError(null);
    setForm({
      input: {
        day: picked,
        name: "",
        kind: "",
        dept: "",
        status: STATUSES[0],
        note: "",
      },
    });
  };

  return (
    <Panel className={styles.calendar}>
      <PanelHead
        className={styles.heading}
        title={<><CalendarDays size={17} aria-hidden />Арга хэмжээний хөтөлбөр</>}
        action={
          editable && !form && !loading ? (
            <button
              type="button"
              onClick={openNew}
              className={styles.action}
            >
              <Plus size={13} /> {demo ? "Жишээ нэмэх" : "Арга хэмжээ нэмэх"}
            </button>
          ) : undefined
        }
      />

      {/* ---- сар солих мөр ---- */}
      <div className={styles.month}>
        <button
          type="button"
          aria-label="Өмнөх сар"
          onClick={() => shift(-1)}
          className="rounded-xs p-1 text-ink-3 hover:bg-paper-hi hover:text-ink"
        >
          <ChevronLeft size={16} />
        </button>
        <strong className="num">{monthLabel(year, month)}</strong>
        <button
          type="button"
          aria-label="Дараагийн сар"
          onClick={() => shift(1)}
          className="rounded-xs p-1 text-ink-3 hover:bg-paper-hi hover:text-ink"
        >
          <ChevronRight size={16} />
        </button>
        <button
          type="button"
          onClick={() => pick(referenceDay)}
          disabled={picked === referenceDay}
          className="ml-1 rounded-xs border border-line px-2 py-0.5 text-[11px] text-ink-2 hover:border-line-2 hover:text-ink disabled:opacity-40 disabled:hover:border-line disabled:hover:text-ink-2"
        >
          Өнөөдөр
        </button>
        <div className={styles.monthCount}>
          <button
            type="button"
            role="switch"
            aria-checked={demo}
            disabled={loading || busy || !!form}
            className={styles.demoToggle}
            title={demo ? "Жишээг хааж, бодит хөтөлбөрт шилжих" : "Жишээ хөтөлбөр үзэх"}
            onClick={() => {
              setDemoRows(demo ? null : DEMO_EVENTS);
              pick(demo ? today : DEMO_DAY);
            }}
          >
            <span aria-hidden />
            Жишээ горим
          </button>
          <span className="num">Энэ сард {monthCount} арга хэмжээ</span>
        </div>
      </div>

      {res?.error && !loading && !demo ? (
        <div className="px-4 py-8 text-center text-[12px] text-clay">
          {res.error}
        </div>
      ) : (
        <div className={styles.schedule}>
          {/* ---- сарын тор ---- */}
          <div
            className={cn(styles.monthBody, loading && "opacity-60")}
          >
            <div className={styles.weekdays}>
              {WEEKDAYS.map((w, i) => (
                <span
                  key={w}
                  className={cn(
                    "text-center text-[10px] tracking-wide uppercase",
                    i >= 5 ? "text-ink-3/70" : "text-ink-3",
                  )}
                >
                  <span>{w}</span><span>{w.slice(0, 2)}</span>
                </span>
              ))}
            </div>
            <div className={styles.days}>
              {cells.map((c, i) => {
                const evs = byDay.get(c.key) ?? [];
                const on = c.key === picked;
                const isToday = c.key === referenceDay;
                const weekend = i % 7 >= 5;
                const shown = evs.length > 3 ? evs.slice(0, 2) : evs;
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => pick(c.key)}
                    aria-pressed={on}
                    aria-current={isToday ? "date" : undefined}
                    aria-label={evs.length ? `${c.label}, ${evs.length} арга хэмжээ` : c.label}
                    title={evs.length ? evs.map((e) => [e.time, e.name].filter(Boolean).join(" ")).join("\n") : undefined}
                    className={cn(styles.day, weekend && styles.weekend, !c.inMonth && styles.outside)}
                  >
                    <span className={cn("num", styles.dayNumber)}>{c.day}</span>
                    <span className={styles.events} aria-hidden>
                      {shown.map((e) => (
                        <span key={e.id} className={styles.dot} style={{ background: kindFill(e.category) }} />
                      ))}
                      {evs.length > shown.length && <span>+{evs.length - shown.length}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
            {legend.length > 0 && (
              <ul className={styles.legend}>
                {legend.map((kind) => (
                  <li key={kind.label}>
                    <span className={styles.dot} style={{ background: kindFill(kind) }} />
                    {kind.label}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* ---- сонгосон өдөр ба удахгүй болох ---- */}
          <div className={styles.agenda}>
            {/* Өндрийг сарын тор тогтооно: баган дотроо гүйнэ, торыг сунгахгүй */}
            <div className="flex flex-col lg:absolute lg:inset-0">
              <div className={styles.dateHeading} aria-live="polite">
                <b>{weekday(selectedDate)}</b>
                <span>{monthLabel(year, month)}</span>
              </div>

              {form ? (
                <EventForm
                  value={form.input}
                  kinds={[...new Set((rows ?? []).map((r) => r.kind).filter(Boolean))]}
                  demo={demo}
                  busy={busy}
                  error={error}
                  editing={form.id !== undefined}
                  onChange={(input) => setForm({ ...form, input })}
                  onCancel={() => {
                    setForm(null);
                    setError(null);
                  }}
                  onSave={() => run(save)}
                />
              ) : (
                <div key={picked} className="min-h-0 flex-1 overflow-y-auto">
                  {dayRows.length ? (
                    <ul className={styles.entries}>
                      {dayRows.map((e) => (
                        <li
                          key={e.id}
                          className={cn("group", styles.entry)}
                          style={{ borderColor: kindFill(e.category) }}
                        >
                          <div className="flex items-start gap-1">
                            <div className="min-w-0 flex-1">
                              <div className={styles.eventLabel} style={{ color: kindInk(e.category) }}>
                                {e.time ? <><Clock3 size={13} aria-hidden />{e.time}</> : <><e.category.icon size={14} aria-hidden />{e.category.label}</>}
                              </div>
                              <div className="mt-1 text-[13px] leading-snug font-semibold text-ink">
                                {e.name}
                              </div>
                              {(e.time || e.status || e.dept) && (
                                <div
                                  className="mt-1 text-[11px] leading-snug text-ink-3"
                                  title={e.dept ? deptTitle(e.dept) : undefined}
                                >
                                  {[e.time && e.kind, e.status, e.dept && deptText(e.dept)].filter(Boolean).join(" · ")}
                                </div>
                              )}
                              {e.detail && (
                                <div className="mt-1 text-[11.5px] leading-snug text-ink-2">
                                  {e.detail}
                                </div>
                              )}
                            </div>
                            {editable ? (
                              <div className="flex shrink-0 gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
                                <button
                                  type="button"
                                  aria-label="Засах"
                                  title="Засах"
                                  onClick={() =>
                                    setForm({
                                      id: e.id,
                                      input: {
                                        day: picked,
                                        name: e.name,
                                        kind: e.kind,
                                        dept: e.dept,
                                        status: e.status,
                                        note: e.note,
                                      },
                                    })
                                  }
                                  className="rounded-xs p-1 text-ink-3 hover:bg-paper-hi hover:text-ink"
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Устгах"
                                  title="Устгах"
                                  disabled={busy}
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `"${e.name}" арга хэмжээг устгах уу?`,
                                      )
                                    )
                                      void run(() => remove(e.id));
                                  }}
                                  className="rounded-xs p-1 text-ink-3 hover:bg-paper-hi hover:text-clay"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className={styles.empty}>
                      <CalendarDays size={21} strokeWidth={1.5} aria-hidden />
                      Энэ өдөр арга хэмжээ бүртгэгдээгүй байна
                      {editable && !loading ? (
                        <button
                          type="button"
                          onClick={openNew}
                          className={styles.addDay}
                        >
                          <Plus size={12} /> {demo ? "Жишээ нэмэх" : "Энэ өдөрт нэмэх"}
                        </button>
                      ) : null}
                    </div>
                  )}
                  {error ? (
                    <div className="px-3 py-2 text-[11.5px] text-clay">
                      {error}
                    </div>
                  ) : null}

                  {/* Удахгүй болох — өнөөдрөөс хойшхи эхний зургаа; товшиход тэр өдөр рүү очно */}
                  <div className="border-t border-line">
                    <div className={styles.upcoming}>
                      Удахгүй болох
                    </div>
                    {upcoming.length ? (
                      <ul className="pb-2">
                        {upcoming.map((e) => (
                          <li key={e.id}>
                            <button type="button" onClick={() => pick(e.day)} className={styles.future}>
                              <span className="num">{e.day.slice(5).replace("-", ".")}</span>
                              <span className={styles.dot} style={{ background: kindFill(e.category) }} />
                              <span className="truncate" title={e.name}>{e.name}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="px-3 pb-3 text-[11.5px] text-ink-3">
                        Төлөвлөсөн арга хэмжээ бүртгэгдээгүй байна
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------ маягт ----------------------------- */

function EventForm({
  value,
  kinds,
  demo,
  busy,
  error,
  editing,
  onChange,
  onCancel,
  onSave,
}: {
  value: EventInput;
  kinds: string[];
  demo: boolean;
  busy: boolean;
  error: string | null;
  editing: boolean;
  onChange: (v: EventInput) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const set =
    (k: keyof EventInput) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) =>
      onChange({ ...value, [k]: e.target.value });
  const field =
    "w-full rounded-xs border border-line bg-paper px-2 py-1 text-[12px] text-ink outline-none focus:border-(--tone)";
  const label = "mb-1 block text-[11px] text-ink-3";
  const ok = value.name.trim() && value.day;

  return (
    <form
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok && !busy) onSave();
      }}
    >
      {demo && <p className="text-[11px] text-ink-2">Жишээ горимд өөрчлөлт мэдээллийн санд хадгалагдахгүй.</p>}
      <label>
        <span className={label}>Арга хэмжээний нэр</span>
        <input
          type="text"
          required
          value={value.name}
          onChange={set("name")}
          className={field}
          autoFocus
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label>
          <span className={label}>Огноо</span>
          <input
            type="date"
            required
            value={value.day}
            onChange={set("day")}
            className={cn(field, "num px-1.5")}
          />
        </label>
        <label>
          <span className={label}>Төрөл</span>
          <select value={value.kind} onChange={set("kind")} className={field}>
            <option value="">—</option>
            {[
              ...KINDS.map((k) => k.label),
              OTHER.label,
              ...kinds.filter(
                (k) => kindOf(k).icon === OTHER.icon && k !== OTHER.label,
              ),
            ].map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
      </div>
      <DeptPicker
        value={value.dept}
        onChange={(dept) => onChange({ ...value, dept })}
        label={label}
      />
      <label>
        <span className={label}>Төлөв</span>
        <select value={value.status} onChange={set("status")} className={field}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className={label}>Тайлбар</span>
        <textarea
          rows={2}
          value={value.note}
          placeholder="09:30 Хурлын танхим"
          onChange={set("note")}
          className={cn(field, "resize-none")}
        />
      </label>
      {error ? <div className="text-[11.5px] text-clay">{error}</div> : null}
      <div className="mt-auto flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xs border border-line px-2.5 py-1 text-[12px] text-ink-2 hover:border-line-2 hover:text-ink"
        >
          Болих
        </button>
        <button
          type="submit"
          disabled={!ok || busy}
          className="rounded-xs bg-(--tone) px-2.5 py-1 text-[12px] font-medium text-paper disabled:opacity-40"
        >
          {busy ? "Хадгалж байна" : editing ? "Хадгалах" : "Нэмэх"}
        </button>
      </div>
    </form>
  );
}

/* ---------------------------- хэлтэс ------------------------------ */

/** Хариуцах хэлтсүүд — товч нэрээр ("ЗУХ, ХХ"); бүтэн нэр нь `title`-д */
const deptText = (raw: string) => {
  const d = parseDepts(raw);
  return d.all
    ? ALL_DEPTS
    : [...d.list.map((x) => SHORT_NAMES[x.slug] ?? x.name), ...d.other].join(
        ", ",
      );
};
const deptTitle = (raw: string) => {
  const d = parseDepts(raw);
  return d.all
    ? ALL_DEPTS
    : [...d.list.map((x) => x.name), ...d.other].join(", ");
};

/**
 * Олон сонголттой хэлтэс — ТОВЧ нэрийн жижиг товчнууд (бүтэн нэр `title`-д).
 * ⚠ Тэмдэг, сонгох нүдтэй бүтэн нэрийн жагсаалт байсныг хэрэглэгч "хэт
 * нүсэр" гэж буцаав (2026-10-22) — найман мөр маягтын ихэнхийг эзэлж байв.
 */
function DeptPicker({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  const cur = parseDepts(value);
  const all = cur.all;
  const toggle = (d: Department) => {
    const base = all ? DEPARTMENTS : cur.list;
    const next = base.includes(d) ? base.filter((x) => x !== d) : [...base, d];
    onChange(formatDepts(false, next));
  };
  const chip = (on: boolean) =>
    cn(
      "rounded-xs border px-1.5 py-0.5 text-[11px] transition-colors",
      on
        ? "border-(--tone) bg-(--tone)/15 text-ink"
        : "border-line text-ink-2 hover:border-line-2 hover:text-ink",
    );
  return (
    <div>
      <span className={label}>Хариуцах хэлтэс</span>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          aria-pressed={all}
          onClick={() => onChange(all ? "" : ALL_DEPTS)}
          className={chip(all)}
        >
          {ALL_DEPTS}
        </button>
        {DEPARTMENTS.map((d) => {
          const on = !all && cur.list.includes(d);
          return (
            <button
              key={d.slug}
              type="button"
              aria-pressed={on}
              title={d.name}
              onClick={() => toggle(d)}
              className={chip(on)}
            >
              {SHORT_NAMES[d.slug] ?? d.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
