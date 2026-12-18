"use client";

/**
 * Захиргаа удирдлагын хэлтэс — байгууллагын тойм.
 *
 * Бүтэц нь хэрэглэгчийн хэвлэсэн загвар зургийнх (2026-10-20), загвар нь
 * платформынх: байгууллагын бүтэц (нэгтгэсэн үзүүлэлттэй) → албан тушаал ба
 * арга хэмжээний календарь.
 *
 * ⚠ Загвар зургийн уулын арын зураг, ногоон өнгө, бөөрөнхий булан,
 * сүүдрийг ХУУЛААГҮЙ (хэрэглэгчийн сонголт) — хяналтын схемтэй нэг
 * шийдвэр: хэлбэр нь эх загварынх, дүрслэл нь платформынх.
 *
 * Блок бүр ӨӨРИЙН давхаргаас бие даан ачаалагдана: нэг давхарга
 * ирээгүй, унасан нь бусдыг зогсоохгүй. Хаяг хоосон бол "Мэдээлэл
 * хүлээгдэж байна" ({@link Waiting}) — алдаа биш хүлээгдэж буй төлөв.
 */

import * as React from "react";
import Link from "next/link";
import { CityOutline } from "@/components/ui/city-outline";
import {
  ArrowUpRight,
  ChevronDown,
  BriefcaseBusiness,
  UserCog,
  Landmark,
  Network,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Panel, PanelHead } from "@/components/ui/panel";
import { DEPARTMENTS, SHORT_NAMES, getDepartment } from "@/lib/departments";
import {
  LEAD_DEPT,
  ZAHIRGAA_LAYERS,
  canEditEvents,
  fetchStaff,
  type Staff,
} from "@/lib/zahirgaa";
import { cn, num } from "@/lib/utils";
import { EventsCalendar } from "./events-calendar";
import { StaffEditor } from "./staff-editor";
import styles from "./overview.module.css";

/* ------------------------------------------------------------------ */

type Load<T> =
  | { state: "pending" }
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; rows: T[] };

/**
 * Нэг давхаргыг татна. Хаяг хоосон бол `pending` — сүлжээнд гарахгүй.
 * Төлөв нь хариунаас ДАМ гарна (`res.url`): эффект дотор синхроноор
 * `set*` дуудахыг `react-hooks/set-state-in-effect` хориглодог.
 */
function useLayer<T>(url: string, load: (signal: AbortSignal) => Promise<T[]>, rev = 0): Load<T> {
  const [res, setRes] = React.useState<{ url: string; rows?: T[]; error?: string } | null>(null);
  /* `rev` өөрчлөгдөхөд (засвар хадгалагдсан) дахин татна — хуучин мөрүүд
     шинэ нь ирэх хүртэл харагдсаар, "Ачаалж байна" анивчихгүй */
  React.useEffect(() => {
    if (!url) return;
    const ac = new AbortController();
    load(ac.signal).then(
      (rows) => setRes({ url, rows }),
      (e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setRes({ url, error: e instanceof Error ? e.message : String(e) });
      },
    );
    return () => ac.abort();
  }, [url, load, rev]);
  if (!url) return { state: "pending" };
  if (!res || res.url !== url) return { state: "loading" };
  if (res.error !== undefined) return { state: "error", message: res.error };
  return { state: "ready", rows: res.rows ?? [] };
}

/* ------------------------------------------------------------------ */

export function ZahirgaaOverview() {
  const [staffRev, setStaffRev] = React.useState(0);
  const staff = useLayer(ZAHIRGAA_LAYERS.staff, fetchStaff, staffRev);
  /** Засах эрх — календарийн засварлагч бүлэг (хэрэглэгчийн шийдвэр 2026-10-26) */
  const [editable, setEditable] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  React.useEffect(() => {
    const ac = new AbortController();
    canEditEvents(ac.signal).then(setEditable, () => {});
    return () => ac.abort();
  }, []);
  /** Сонгосон хэлтэс (бүлгийн түлхүүр) — албан тушаалын жагсаалтыг шүүж, бүтцэд тодорно */
  const [picked, setPicked] = React.useState<string | null>(null);

  return (
    <div className={styles.overview}>
      <Structure staff={staff} picked={picked} onPick={setPicked} />

      {/* ⚠⚠ 1024px-ээс дээш хуудас ЯМАР Ч ДЭЛГЭЦИЙН өндөрт ГҮЙЛГҮҮРГҮЙ багтана
          (хэрэглэгч 2026-10-26: "ymrch delgetsen deer tawisan page scrolldohgui"):
          энэ мөр үлдсэн өндрийг авч доод хязгааргүй агшина; календарийн долоо
          хоногийн мөрүүд түүнийг тэнцүү хуваана, албан тушаалын жагсаалт карт
          дотроо гүйнэ. */}
      <div className={styles.details}>
        <PositionsChart staff={staff} picked={picked} onPick={setPicked} onEdit={editable ? () => setEditing(true) : undefined} />
        <EventsCalendar />
      </div>
      {editing ? <StaffEditor onClose={() => setEditing(false)} onChanged={() => setStaffRev((v) => v + 1)} /> : null}
    </div>
  );
}

/* ---------------------------- төлөвүүд ---------------------------- */

function Waiting({ className }: { className?: string }) {
  return (
    <div className={cn("hatch flex items-center justify-center rounded-xs border border-dashed border-line-2", className)}>
      <span className="bg-paper-2 px-2.5 text-[12px] text-ink-3">Мэдээлэл хүлээгдэж байна</span>
    </div>
  );
}

/** Ачааллаж буй, алдаа гарсан, хүлээгдэж буй төлөвийг нэг дор зурна */
function LoadState<T>({ load, className }: { load: Load<T>; className?: string }) {
  if (load.state === "pending") return <Waiting className={className} />;
  if (load.state === "loading")
    return <div className={cn("flex items-center justify-center text-[12px] text-ink-3", className)}>Ачаалж байна</div>;
  if (load.state === "error")
    return <div className={cn("flex items-center justify-center px-4 text-center text-[12px] text-clay", className)}>{load.message}</div>;
  return null;
}

/* ------------------------- албан хаагчийн бүлэг -------------------- */

/** Албан хаагчийг бүлэглэх түлхүүр: удирдлага · бүртгэлийн slug · эх бичиглэл */
const groupOf = (s: Staff) => (s.lead ? LEAD_DEPT : (s.slug ?? (s.dept || "Бүртгэгдээгүй")));

function groupMeta(key: string) {
  const d = getDepartment(key);
  if (d) return { label: d.name, icon: d.icon };
  const lead = key === LEAD_DEPT;
  return { label: lead ? "Газрын удирдлага" : key, icon: lead ? Landmark : Users };
}

/* ------------------------- албан тушаалаар ------------------------ */

/**
 * Албан тушаалаар — хэлтэс сонгоогүй бол бүх газрын, сонгосон бол тэр
 * хэлтсийн албан тушаалууд, тоогоор буурахаар.
 *
 * ⚠⚠ "ХЭЛТСЭЭР" ХАРАГДАЦ УСТСАН (хэрэглэгч 2026-10-22: "энэ 2-ын агуулга
 * давхцаж байгаа"): хэлтэс тус бүрийн тоо, хувь, зурвас нь байгууллагын
 * бүтцийн картуудад аль хэдийн бий. Бүтцийн карт нь хэлтэс СОНГОГЧ болж,
 * энэ карт зөвхөн албан тушаалыг харуулна. Дахин бүү нэм.
 *
 * ⚠ Албан тушаалын нэрийг бүлэглэж ЗОХИОХГҮЙ ("ахлах мэргэжилтэн" гэх мэт
 * ангилалд хураахгүй) — эх сурвалжийн нэрээр нь, бүтнээр нь харуулна.
 */
function PositionsChart({
  staff,
  picked,
  onPick,
  onEdit,
}: {
  staff: Load<Staff>;
  picked: string | null;
  onPick: (k: string | null) => void;
  /** Засварлагчид л — "Албан хаагч бүртгэх" товч */
  onEdit?: () => void;
}) {
  const meta = picked ? groupMeta(picked) : null;
  const rows = React.useMemo(() => {
    if (staff.state !== "ready") return [];
    const by = new Map<string, { n: number; depts: Map<string, number> }>();
    for (const s of staff.rows) {
      const g = groupOf(s);
      if (picked && g !== picked) continue;
      const k = s.position || "Бүртгэгдээгүй";
      const r = by.get(k) ?? { n: 0, depts: new Map() };
      r.n++;
      r.depts.set(g, (r.depts.get(g) ?? 0) + 1);
      by.set(k, r);
    }
    return [...by]
      .map(([name, r]) => ({ name, n: r.n, depts: [...r.depts].sort((x, y) => y[1] - x[1]) }))
      .sort((x, y) => y.n - x.n || x.name.localeCompare(y.name, "mn"));
  }, [staff, picked]);
  const [open, setOpen] = React.useState(false);
  const people = rows.reduce((t, r) => t + r.n, 0);
  const max = Math.max(1, ...rows.map((r) => r.n));
  /* Хураасан үед КАРТЫГ ДҮҮРГЭНЭ (хэрэглэгч 2026-10-26: "card дүүргэж
     харуулаарай"): жагсаалтын өндөрт багтах мөрийн тоог хэмжиж (`fit`), үлдсэнийг
     "Бусад N албан тушаал" мөрөнд хураана. Хэмжилт нь зөвхөн 1024px-ээс дээш
     (өндөр нь календариар тогтдог) — доош бол ганц хүнтэйг хураах хуучин дүрэм. */
  const listRef = React.useRef<HTMLUListElement>(null);
  const [fit, setFit] = React.useState<number | null>(null);
  React.useEffect(() => {
    const ul = listRef.current;
    if (!ul) return;
    const measure = () => {
      if (!window.matchMedia("(min-width: 1024px)").matches) return setFit(null);
      const row = ul.querySelector<HTMLElement>("li[data-row]");
      const h = row?.offsetHeight || 32;
      setFit(Math.max(3, Math.floor(ul.clientHeight / h)));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(ul);
    return () => ro.disconnect();
  }, [staff.state]);
  let shown = rows;
  let rest: typeof rows = [];
  if (!open) {
    if (fit !== null) {
      if (rows.length > fit) {
        shown = rows.slice(0, fit - 1);
        rest = rows.slice(fit - 1);
      }
    } else if (rows.filter((r) => r.n === 1).length > 6) {
      shown = rows.filter((r) => r.n > 1);
      rest = rows.filter((r) => r.n === 1);
    }
  }
  const fold = open || rest.length > 0;
  const restPeople = rest.reduce((t, r) => t + r.n, 0);
  const Icon = meta?.icon ?? Users;

  return (
    <Panel className={styles.positions}>
      <PanelHead
        className={styles.heading}
        title={<><BriefcaseBusiness aria-hidden size={17} />Албан хаагчид, албан тушаалаар</>}
        action={
          onEdit ? (
            <button
              type="button"
              onClick={onEdit}
              className={styles.action}
            >
              <UserCog size={13} /> Албан хаагч бүртгэх
            </button>
          ) : undefined
        }
      />
      {staff.state === "ready" ? (
        <div className="relative flex-1">
          <div className="flex flex-col lg:absolute lg:inset-0">
            <div className={styles.scope}>
              <Icon size={15} strokeWidth={1.7} aria-hidden />
              <span className={styles.scopeName} title={meta?.label}>{meta ? meta.label : "Бүх хэлтэс"}</span>
              <span className={cn("num", styles.totals)}>
                <b>{num(people)}</b> албан хаагч · <b>{num(rows.length)}</b> албан тушаал
              </span>
              {picked ? (
                <button
                  type="button"
                  onClick={() => onPick(null)}
                  className="rounded-xs border border-line px-1.5 py-0.5 text-[11px] text-ink-2 hover:border-line-2 hover:text-ink"
                >
                  Бүх хэлтэс
                </button>
              ) : null}
            </div>
            {rows.length ? null : (
              <div className="px-4 py-6 text-center text-[12px] text-ink-3">Албан хаагч бүртгэгдээгүй байна</div>
            )}
            <ul ref={listRef} className={styles.list}>
              {shown.map((r, i) => (
                <li key={r.name} data-row className={styles.row}>
                  <span className="num text-[11px] text-ink-3">{String(i + 1).padStart(2, "0")}</span>
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="min-w-0 truncate text-[12.5px] leading-snug text-ink" title={r.name}>
                      {r.name}
                    </span>
                    {picked ? null : (
                      <span
                        className={cn("num", styles.deptTag)}
                        title={r.depts.map(([g, v]) => `${groupMeta(g).label} — ${v}`).join(" · ")}
                      >
                        {r.depts.map(([g, v]) => `${shortOf(g)}${r.depts.length > 1 ? ` ${v}` : ""}`).join(" · ")}
                      </span>
                    )}
                  </span>
                  <span className={styles.track} aria-hidden>
                    <span style={{ width: `${(r.n / max) * 100}%` }} />
                  </span>
                  <span className="num text-right text-[13px] font-semibold text-ink">{num(r.n)}</span>
                </li>
              ))}
              {fold ? (
                <li>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpen((v) => !v)}
                    className={styles.fold}
                  >
                    <ChevronDown size={14} className={cn("shrink-0 transition-transform", open && "rotate-180")} />
                    {open
                      ? "Хураах"
                      : `Бусад ${num(rest.length)} албан тушаал · ${rest.every((r) => r.n === 1) ? "тус бүр 1" : num(restPeople)} албан хаагч`}
                  </button>
                </li>
              ) : null}
            </ul>
          </div>
        </div>
      ) : (
        <LoadState load={staff} className="m-3 min-h-[240px] flex-1" />
      )}
    </Panel>
  );
}

/** Бүлгийн товч нэр — хэлтсийн товчлол, удирдлага нь "Удирдлага" */
const shortOf = (g: string) => SHORT_NAMES[g] ?? g;

/* ---------------------------- бүтэц -------------------------------- */

/*
  ⚠ Бичиг хэргийн гурван үзүүлэлт (ирсэн, явсан бичиг, өргөдөл гомдол)
  загвар зураг дээр байсан ч ХАСАГДСАН (хэрэглэгч, 2026-10-20: "энэ
  хэрэггүй") — Z02 давхарга ч хамт. Дахин бүү нэм.
*/

/**
 * Байгууллагын бүтэц — ҮЗҮҮЛЭЛТҮҮД НИЙЛСЭН (хэрэглэгч 2026-10-22: "энэ
 * хэсгийг цоо шинээр сайжруул"). Урьд нь гурван тусдаа үзүүлэлтийн карт
 * (нийт албан хаагч · хэлтэс · одоо ажиллаж байгаа) ба бүтцийн карт байсан;
 * тэдгээр нь ижил асуултад (байгууллага хэр том, хэрхэн бүтэцтэй) хариулдаг
 * тул ҮНДЭСНИЙ зангилааны мөрөнд суув.
 *
 * Хэлтсийн карт: тэмдэг, товчлол, албан хаагчийн тоо ба нийтэд эзлэх
 * хувийн зурвас. Товшиход хэлтэс
 * СОНГОГДОЖ доорх албан хаагчийн карт шүүгдэнэ (дахин товшиход цуцлагдана);
 * буланд нь хэлтсийн хуудас руу очих холбоос.
 *
 * ⚠ Хэлтсийг ЗӨВХӨН бүртгэлээс авна; бүртгэлд байхгүй нэгж ЗОХИОХГҮЙ.
 * ⚠ Холбоос шугам нь SVG-гүй: үндэснээс доош унжаа, хэвтээ төмөр (эхний ба
 * сүүлчийн хайрцгийн ТӨВӨӨС төв хүртэл), хайрцаг бүрийн дээрх унжаа.
 */
function Structure({ staff, picked, onPick }: { staff: Load<Staff>; picked: string | null; onPick: (k: string | null) => void }) {
  const counts = new Map<string, number>();
  let lead = 0;
  const rows = staff.state === "ready" ? staff.rows : null;
  for (const s of rows ?? []) {
    if (s.lead) lead++;
    else if (s.slug) counts.set(s.slug, (counts.get(s.slug) ?? 0) + 1);
  }
  const total = rows?.length ?? 0;
  /* Ажиллаж байгаа эсэх нь тодорхой мөрүүдээр харьцуулна. */
  const known = rows?.filter((s) => s.active !== null) ?? [];
  const active = known.filter((s) => s.active).length;
  const n = DEPARTMENTS.length;
  const unavailable = staff.state === "loading" ? "…" : "—";

  return (
    <Panel className={styles.structure}>
      <div className={styles.root}>
        <div className={styles.org}>
          <span><Landmark size={23} strokeWidth={1.6} aria-hidden /></span>
          <div>
            <p>Тойм</p>
            <h2>Байгууллагын бүтэц</h2>
          </div>
        </div>
        <CityOutline className={styles.skyline} />
        <dl className={styles.stats}>
          <RootStat icon={Users} label="Нийт албан хаагч">{rows ? num(total) : unavailable}</RootStat>
          <RootStat icon={Network} label="Хэлтэс">{num(n)}</RootStat>
          <RootStat icon={UserCog} label="Удирдлага">{rows ? num(lead) : unavailable}</RootStat>
          <RootStat icon={UserCheck} label="Одоо ажиллаж байгаа">
            {known.length ? <>{num(active)}<small> / {num(known.length)}</small></> : unavailable}
          </RootStat>
        </dl>
      </div>
      <ul className={styles.branches} style={{ "--n": n } as React.CSSProperties}>
        {DEPARTMENTS.map((d) => {
          const count = counts.get(d.slug) ?? 0;
          const share = total ? (count / total) * 100 : 0;
          const on = picked === d.slug;
          return (
            <li key={d.slug}>
              <button
                className={styles.department}
                type="button"
                aria-pressed={on}
                aria-label={rows ? `${d.name}, ${num(count)} албан хаагч` : d.name}
                onClick={() => onPick(on ? null : d.slug)}
                title={d.name}
              >
                <span className={styles.code}>
                  <span><d.icon size={22} strokeWidth={1.7} aria-hidden /></span>
                  {SHORT_NAMES[d.slug]}
                </span>
                <span className={styles.amount}>
                  <b className="num">{rows ? num(count) : unavailable}</b>
                  <span>албан хаагч</span>
                  {total ? <small className="num">{Math.round(share)}%</small> : null}
                </span>
                <span className={styles.shareTrack} aria-hidden>
                  <span style={{ width: `${share}%` }} />
                </span>
              </button>
              <Link
                className={styles.link}
                href={`/departments/${d.slug}`}
                aria-label={`${d.name} — хэлтсийн хуудас`}
                title="Хэлтсийн хуудас"
              >
                <ArrowUpRight size={14} />
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function RootStat({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="num">
        <Icon size={18} strokeWidth={1.7} aria-hidden />
        <span>{children}</span>
      </dd>
    </div>
  );
}
