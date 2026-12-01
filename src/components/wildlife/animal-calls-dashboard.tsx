"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Loader2, MapPin, PawPrint, Tag, X } from "lucide-react";
import { AreaChart, type Datum } from "@/components/charts";
import { BasemapGallery } from "@/components/map/basemap-gallery";
import { FilterBar, FilterMenu, PickList } from "@/components/wells/filter-bar";
import { defaultBasemap, type Basemap, type Extent, type MapPoints } from "@/components/wells/map";
import { Columns } from "@/components/ui/resizable-columns";
import { Bounds } from "@/lib/extent";
import {
  DETAIL_FIELDS,
  KIND_NAME,
  fetchCalls,
  type CallKind,
  type CallRecord,
  type CallsData,
} from "@/lib/animal-calls";
import { cn, num } from "@/lib/utils";
import { SheetBars, SheetSection, SheetStats, catMeta } from "./sheet";
import { ClassGroups } from "./class-groups";
import { animalClass } from "@/lib/animal-class";
import { speciesIconSvg } from "@/lib/species-icons";
import { speciesPhoto } from "@/lib/species-photos";
import { MapLegend } from "./map-legend";

const PointMap = dynamic(
  () => import("@/components/wells/map").then((m) => m.WellsMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-paper-3">
        <Loader2 size={16} className="animate-spin text-ink-3" />
      </div>
    ),
  },
);

/**
 * Амьтны дуудлага, мониторинг судалгаа — нэгдсэн маягтын амьтны хэсэг
 * ({@link fetchCalls}). Бүтэц нь хэлтсийн бусад самбартай НЭГ (NBAHH-ын
 * хуудас): зүүнд зүйл, голд зураг (төрлөөр өнгөлсөн), баруунд Тойм →
 * задаргаа. Хөндлөн шүүлт хоёр тийш (CLAUDE.md "Бүх самбарын хуваалцдаг
 * хэсэг").
 * ⚠ Координатгүй бүртгэл тоо, диаграмд ОРНО, зурагт ГАРАХГҮЙ.
 */

type Axis = "kind" | "angi" | "district" | "species" | "redlist" | "habitat" | "month";
type TimeView = "year" | "month";

const AXES: { id: Axis; title: string }[] = [
  { id: "kind", title: "Төрөл" },
  { id: "angi", title: "Амьтны анги" },
  { id: "district", title: "Дүүрэг" },
  { id: "species", title: "Зүйл" },
  { id: "redlist", title: "Ховордлын зэрэг (бүс нутгийн)" },
  { id: "habitat", title: "Амьдрах орчин" },
  { id: "month", title: "Огноо" },
];

/** Цэсэнд гарах тэнхлэгүүд */
const MENU: Axis[] = ["kind", "angi", "district", "species"];

const BLANK = "Бүртгэгдээгүй";

/** Төрлийн өнгө — тогтмол hex (газрын зураг хоёр горимд ижил) */
const KIND_HEX: Record<CallKind, string> = {
  duudlaga: "#5fa8ff",
  monitoring: "#54c57a",
};

function monthKey(ms: number | null): string {
  if (ms == null) return BLANK;
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function monthLabel(key: string): string {
  if (key === BLANK) return key;
  const [y, m] = key.split("-");
  return `${y} оны ${Number(m)}-р сар`;
}

function keysOf(r: CallRecord, a: Axis, timeView: TimeView): string[] {
  const one = (v: string) => [v || BLANK];
  switch (a) {
    case "kind":
      return [KIND_NAME[r.kind]];
    case "angi":
      /* Маягтын анги (Шувуу → Жигүүртэн), байхгүй бол нэрээр — авран хамгаалсантай нэг */
      return [animalClass(r.species, r.latin, r.angi)];
    case "district":
      return one(r.district);
    case "species":
      return one(r.species);
    case "redlist":
      return one(r.redlist);
    case "habitat":
      return r.kind === "monitoring" ? (r.habitat.length ? r.habitat : [BLANK]) : [];
    case "month":
      return [r.date == null ? BLANK : timeView === "year" ? String(new Date(r.date).getFullYear()) : monthKey(r.date)];
  }
}

const NO_PICK: Record<Axis, string | null> = {
  kind: null,
  angi: null,
  district: null,
  species: null,
  redlist: null,
  habitat: null,
  month: null,
};

export function AnimalCallsDashboard() {
  const [data, setData] = React.useState<CallsData | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pick, setPick] = React.useState(NO_PICK);
  const [timeView, setTimeView] = React.useState<TimeView>("year");
  const [picked, setPicked] = React.useState<number | null>(null);
  const [basemap, setBasemap] = React.useState<Basemap>(() => defaultBasemap());

  React.useEffect(() => {
    const ac = new AbortController();
    fetchCalls(ac.signal)
      .then((d) => {
        if (!ac.signal.aborted) setData(d);
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setError(e.message);
      });
    return () => ac.abort();
  }, []);

  const records = React.useMemo(() => data?.records ?? [], [data]);

  const passes = React.useCallback(
    (r: CallRecord, skip?: Axis | Axis[]) =>
      AXES.every((a) => (Array.isArray(skip) ? skip.includes(a.id) : a.id === skip) || !pick[a.id] || keysOf(r, a.id, timeView).includes(pick[a.id]!)),
    [pick, timeView],
  );

  const shownRecs = React.useMemo(() => records.filter((r) => passes(r)), [records, passes]);

  /* Сонгосон бүртгэл нь ШҮҮЛТ; шүүлтэд үлдээгүй бол хүчингүй (дам) */
  const sel = picked != null && shownRecs.some((r) => r.oid === picked) ? picked : null;
  const scope = sel != null ? shownRecs.filter((r) => r.oid === sel) : shownRecs;

  const tally = React.useCallback(
    (axis: Axis, withSel: boolean, skip: Axis[] = [axis]): Datum[] => {
      const m = new Map<string, number>();
      for (const r of records) {
        if (!passes(r, skip)) continue;
        if (withSel && sel != null && r.oid !== sel) continue;
        for (const k of keysOf(r, axis, timeView)) m.set(k, (m.get(k) ?? 0) + 1);
      }
      // Keep elapsed periods evenly spaced; a missing period has zero records.
      if (axis === "month") {
        const periods = [...m.keys()].filter((key) => key !== BLANK).sort();
        const first = periods[0];
        const last = periods.at(-1);
        if (first && last) {
          const ordinal = (key: string) => timeView === "year"
            ? Number(key)
            : Number(key.slice(0, 4)) * 12 + Number(key.slice(5)) - 1;
          for (let i = ordinal(first); i <= ordinal(last); i++) {
            const key = timeView === "year" ? String(i) : `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`;
            if (!m.has(key)) m.set(key, 0);
          }
        }
      }
      const rows = [...m].map(([key, value]) => ({
        key,
        label: axis === "month" && timeView === "month" ? monthLabel(key) : key,
        value,
      }));
      return axis === "month"
        ? rows.sort((a, b) => (a.key === BLANK ? 1 : b.key === BLANK ? -1 : a.key.localeCompare(b.key)))
        : rows.sort(
            (a, b) => (a.key === BLANK ? 1 : 0) - (b.key === BLANK ? 1 : 0) || b.value - a.value,
          );
    },
    [records, passes, sel, timeView],
  );

  const charts = React.useMemo(
    () => Object.fromEntries(AXES.map((a) => [a.id, tally(a.id, true)])) as Record<Axis, Datum[]>,
    [tally],
  );
  /* Бүлэглэсэн зүйлийн жагсаалт — зүйл, анги сонгоход бусад нь алга болохгүй */
  const groupSpecies = React.useMemo(() => tally("species", true, ["species", "angi"]), [tally]);
  const menus = React.useMemo(
    () => Object.fromEntries(MENU.map((a) => [a, tally(a, false)])) as Record<Axis, Datum[]>,
    [tally],
  );

  /** Зүйл → анги (зүйлийн жагсаалтыг бүлэглэхэд) */
  const classOf = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const r of records) if (!m.has(r.species || BLANK)) m.set(r.species || BLANK, animalClass(r.species, r.latin, r.angi));
    return m;
  }, [records]);

  /* Зураг — зөвхөн координаттай бүртгэл */
  const located = React.useMemo(() => records.filter((r) => r.lon != null), [records]);
  const points = React.useMemo<MapPoints>(
    () => ({
      oid: located.map((r) => r.oid),
      lon: located.map((r) => r.lon!),
      lat: located.map((r) => r.lat!),
    }),
    [located],
  );
  const colors = React.useMemo(() => located.map((r) => KIND_HEX[r.kind]), [located]);
  /*
    АМЬТНЫ ЗУРАГТАЙ ТЭМДЭГ — авран хамгаалсан амьтдын самбартай нэг (хэрэглэгч
    2026-12-01: "symbol iim amitnii zurgaar n hrgddg bolgooroi" → "heweeree bn").
    Хэлтсээс ирсэн зүйлийн зураг (`speciesPhoto`), олдохгүй бол ангийн тэмдэг.
  */
  const marks = React.useMemo(() => {
    const out: Record<number, string> = {};
    for (const r of located)
      out[r.oid] = speciesPhoto(r.species, r.latin) ?? speciesIconSvg(r.species, animalClass(r.species, r.latin, r.angi));
    return out;
  }, [located]);
  /* Тэмдгийн хүрээ — төрлийн өнгө (таних тэмдэгтэй нэг) */
  const pinColor = React.useCallback(
    (oid: number) => {
      const r = located.find((x) => x.oid === oid);
      return r ? KIND_HEX[r.kind] : undefined;
    },
    [located],
  );
  const visible = React.useMemo(() => {
    const ok = new Set(shownRecs.map((r) => r.oid));
    return Uint32Array.from(located.flatMap((r, i) => (ok.has(r.oid) ? [i] : [])));
  }, [located, shownRecs]);
  const labels = React.useMemo(
    () => ({ text: located.map((r) => r.species || KIND_NAME[r.kind]), minzoom: 13 }),
    [located],
  );

  const detail = sel != null ? (records.find((r) => r.oid === sel) ?? null) : null;

  const filtered = Object.values(pick).some(Boolean);
  const focus = React.useMemo<Extent | null>(() => {
    const b = new Bounds();
    if (detail) {
      if (detail.lon == null) return null;
      b.add(detail.lon, detail.lat!);
      return b.get();
    }
    if (!filtered) return null;
    let any = false;
    for (const r of shownRecs)
      if (r.lon != null) {
        b.add(r.lon, r.lat!);
        any = true;
      }
    return any ? b.get() : null;
  }, [detail, filtered, shownRecs]);

  if (error) {
    return (
      <div className="flex h-full items-center justify-center rounded-xs border border-line bg-paper-2">
        <div className="text-center">
          <p className="text-[14px] font-medium">Эх сурвалжийн мэдээллийг татаж чадсангүй</p>
          <p className="num mt-2 text-[12px] text-ink-3">{error}</p>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex h-full items-center justify-center rounded-xs border border-line bg-paper-2">
        <span className="flex items-center gap-2 text-[13.5px] text-ink-3">
          <Loader2 size={14} className="animate-spin" />
          Бүртгэл татаж байна…
        </span>
      </div>
    );
  }
  if (!records.length) {
    return (
      <div className="hatch flex h-full items-center justify-center rounded-xs border border-dashed border-line-2">
        <p className="px-6 text-center text-[12.5px] leading-snug text-ink-3">
          Мэдээлэл хүлээгдэж байна
        </p>
      </div>
    );
  }

  const set = (axis: Axis) => (k: string | null) => setPick((p) => ({ ...p, [axis]: k }));
  const activeCount = Object.values(pick).filter(Boolean).length + (sel != null ? 1 : 0);
  const mons = scope.filter((r) => r.kind === "monitoring");
  const counted = mons.reduce((s, r) => s + (r.count ?? 0), 0);
  const species = new Set(scope.map((r) => r.species).filter(Boolean)).size;
  const districts = new Set(scope.map((r) => r.district).filter(Boolean)).size;
  /*
    ТОО ТОЛГОЙ — мониторингийн бүртгэлийн маягтын "Тоо толгой" хэсгийн нийлбэр
    (хэрэглэгч 2026-12-01: "ene paneliig saijruulay"). Бие гүйцсэн = эр + эм,
    тоологдсон бодгаль = бие гүйцсэн + төл; "2-оос дээш настай" нь бие гүйцсэний
    дотор. Хоосон (шавж зэрэгт нуугддаг) талбар тоологдохгүй.
  */
  const sumOf = (field: string) =>
    mons.reduce((t, r) => {
      const v = Number(r.attrs[field]);
      return t + (Number.isFinite(v) ? v : 0);
    }, 0);
  const herd: Datum[] = mons.length
    ? [
        { key: "er", label: "Эр", value: sumOf("am_m_er") },
        { key: "em", label: "Эм", value: sumOf("am_m_em") },
        { key: "bie", label: "Бие гүйцсэн", value: sumOf("am_m_bie_guitssen") },
        { key: "nas", label: "2-оос дээш настай", value: sumOf("am_m_2_deesh_nas") },
        { key: "tul", label: "Төл", value: sumOf("am_m_tul") },
      ]
    : [];

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <FilterBar
        title="Амьтны дуудлага, мониторинг судалгаа"
        activeCount={activeCount}
        onReset={() => {
          setPick(NO_PICK);
          setPicked(null);
        }}
      >
        {MENU.map((id) => {
          const a = AXES.find((x) => x.id === id)!;
          return (
            <FilterMenu
              key={id}
              label={a.title}
              icon={id === "species" ? PawPrint : id === "district" ? MapPin : Tag}
              value={pick[id]}
              active={Boolean(pick[id])}
              onClear={() => set(id)(null)}
              width={id === "species" ? 280 : 220}
            >
              <PickList
                items={menus[id]}
                selected={pick[id]}
                onPick={set(id)}
                searchable={id === "species"}
              />
            </FilterMenu>
          );
        })}
      </FilterBar>

      <Columns layout="flex" id="animal-calls" left={280} right={340} className="min-h-0 flex-1">
        {/* ---- ЗҮҮН: зүйлээр ---- */}
        <SheetSection
          title="Зүйлээр"
          meta={catMeta(charts.species.length)}
          action={pick.species ? (
            <ClearChartFilter label="Зүйлийн шүүлтүүрийг цэвэрлэх" onClear={() => set("species")(null)} />
          ) : undefined}
          className="min-h-[160px] flex-1 xl:w-(--col-l) xl:flex-none"
          bodyClassName="min-h-0 flex-1 overflow-y-auto"
        >
          {/* Анги бүрээр хураагддаг бүлэг (авран хамгаалсан амьтдын бүртгэлтэй нэг) */}
          <ClassGroups
            emphasized
            species={groupSpecies}
            classOf={classOf}
            klass={pick.angi}
            selected={pick.species}
            onSpecies={set("species")}
          />
        </SheetSection>

        {/* ---- ГОЛ: газрын зураг ---- */}
        <div className="flex min-h-0 flex-1 flex-col gap-2.5">
          <div className="relative min-h-[300px] flex-1 overflow-hidden rounded-xs border border-line bg-paper-2">
            <div className="relative h-full w-full">
              <PointMap
                points={points}
                visible={visible}
                colors={colors}
                labels={labels}
                marks={marks}
                pulseColor={pinColor}
                cluster={false}
                highlight={detail && detail.lon != null ? [detail.lon, detail.lat!] : null}
                basemap={basemap}
                onSelect={(oid) => setPicked(sel === oid ? null : oid)}
                focus={focus}
              />
              <BasemapGallery value={basemap} onChange={setBasemap} />

              <MapLegend
                groups={[
                  {
                    key: "kind",
                    title: "Амьтны дуудлага, мониторинг судалгаа",
                    field: "Төрөл",
                    items: (Object.keys(KIND_HEX) as CallKind[]).map((k) => ({
                      key: k,
                      label: KIND_NAME[k],
                      color: KIND_HEX[k],
                    })),
                  },
                ]}
              />

              {detail ? (
                <div className="elevated absolute right-2.5 bottom-8 z-10 max-h-[70%] w-[300px] overflow-y-auto rounded-xs border border-line-2 bg-paper/92 backdrop-blur-md">
                  <div className="flex items-start justify-between gap-2 border-b border-line px-2.5 py-1.5">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium text-ink">
                        {detail.species || KIND_NAME[detail.kind]}
                      </p>
                      <p className="flex items-center gap-1.5 text-[10.5px] text-ink-3">
                        <span
                          aria-hidden
                          className="h-2 w-2 rounded-full"
                          style={{ background: KIND_HEX[detail.kind] }}
                        />
                        {KIND_NAME[detail.kind]}
                        {detail.latin ? <i className="truncate">· {detail.latin}</i> : null}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Хаах"
                      onClick={() => setPicked(null)}
                      className="shrink-0 text-ink-3 transition-colors hover:text-ink"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <dl className="space-y-1.5 px-2.5 py-2">
                    {DETAIL_FIELDS[detail.kind]
                      .filter((n) => n in detail.attrs)
                      .map((n) => {
                        const v = detail.attrs[n];
                        return (
                          <div key={n} className="flex gap-2">
                            <dt className="w-[104px] shrink-0 text-[10px] tracking-[0.06em] text-ink-3 uppercase">
                              {data.aliases[n] ?? n}
                            </dt>
                            <dd
                              className={cn(
                                "min-w-0 flex-1 text-[11.5px] leading-snug",
                                v ? "text-ink-2" : "text-ink-3",
                              )}
                            >
                              {v || "—"}
                            </dd>
                          </div>
                        );
                      })}
                    {detail.lon == null ? (
                      <p className="text-[11px] text-ink-3">Координат бүртгэгдээгүй</p>
                    ) : null}
                  </dl>
                </div>
              ) : null}
            </div>
          </div>
          <p className="shrink-0 px-0.5 text-[10.5px] leading-none text-ink-3">
            Суурь зураг: Esri · Дата: ArcGIS Enterprise
          </p>
        </div>

        {/* ---- БАРУУН: Тойм → задаргаа ---- */}
        <div className="flex min-h-0 flex-col gap-2 overflow-y-auto xl:w-(--col-r) xl:shrink-0">
          <SheetStats
            stats={[
              /* Дуудлага, мониторингийн тоо "Төрөл" хэсэгт — энд давтахгүй */
              { label: "Нийт бүртгэл", value: scope.length },
              { label: "Амьтны зүйл", value: species },
              { label: "Тоологдсон бодгаль", value: mons.length ? num(counted) : "—" },
              { label: "Дүүрэг", value: districts },
            ]}
          />
          {AXES.filter((a) => a.id !== "species" && charts[a.id].length).map((a) => (
            <React.Fragment key={a.id}>
            <SheetSection
              title={a.title}
              meta={a.id === "month" ? null : catMeta(charts[a.id].length)}
              action={pick[a.id] ? (
                <ClearChartFilter label={`${a.title}: шүүлтүүрийг цэвэрлэх`} onClear={() => set(a.id)(null)} />
              ) : undefined}
            >
              {a.id === "month" ? (
                <>
                  <div className="mb-1.5 flex gap-1" role="group" aria-label="Огнооны бүлэглэлт">
                    {(["year", "month"] as const).map((view) => (
                      <button
                        key={view}
                        type="button"
                        aria-pressed={timeView === view}
                        onClick={() => {
                          if (view === timeView) return;
                          setTimeView(view);
                          set("month")(null);
                        }}
                        className={cn(
                          "rounded-xs border px-2 py-0.5 text-[10.5px] transition-colors focus-visible:outline-2 focus-visible:outline-data",
                          timeView === view ? "border-data text-ink" : "border-line text-ink-3 hover:text-ink",
                        )}
                      >
                        {view === "year" ? "Жилээр" : "Сараар"}
                      </button>
                    ))}
                  </div>
                  {charts.month.filter((d) => d.key !== BLANK).length < 2 ? (
                    /* Ганц хугацаа — шугаман диаграм нэг цэг болно; мөрөөр */
                    <SheetBars
                      emphasized
                      data={charts.month.filter((d) => d.key !== BLANK)}
                      selected={pick.month}
                      onSelect={set("month")}
                    />
                  ) : (
                  <div className="overflow-x-auto px-0.5 pt-1 pb-1">
                    <div style={{ minWidth: Math.max(0, (charts.month.filter((d) => d.key !== BLANK).length - 1) * (timeView === "year" ? 40 : 60)) }}>
                      <AreaChart
                        key={timeView}
                        data={charts.month.filter((d) => d.key !== BLANK)}
                        height={94}
                        selected={pick.month}
                        onSelect={set("month")}
                        unit="бүртгэл"
                        labels
                        formatTick={(d) => d.key}
                      />
                    </div>
                  </div>
                  )}
                  {charts.month.some((d) => d.key === BLANK) ? (
                    <SheetBars
                      emphasized
                      data={charts.month.filter((d) => d.key === BLANK)}
                      selected={pick.month}
                      onSelect={set("month")}
                    />
                  ) : null}
                </>
              ) : <SheetBars
                emphasized
                data={charts[a.id]}
                measure="Бүртгэлийн тоо"
                selected={pick[a.id]}
                onSelect={set(a.id)}
                colorOf={
                  a.id === "kind"
                    ? (d) =>
                        KIND_HEX[
                          (Object.keys(KIND_NAME) as CallKind[]).find(
                            (k) => KIND_NAME[k] === d.key,
                          ) ?? "duudlaga"
                        ]
                    : undefined
                }
              />}
            </SheetSection>
            {a.id === "angi" && herd.some((d) => d.value > 0) ? (
              /* Мониторингийн тоо толгой — шүүлт биш, нийлбэр */
              <SheetSection title="Тоо толгой" meta={`${num(mons.length)} судалгаа`}>
                <SheetBars emphasized data={herd} measure="Бодгаль" />
              </SheetSection>
            ) : null}
            </React.Fragment>
          ))}
        </div>
      </Columns>
    </div>
  );
}

function ClearChartFilter({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClear}
      className="ml-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-xs text-ink-2 transition-colors hover:bg-paper-hi hover:text-ink focus-visible:outline-2 focus-visible:outline-data"
    >
      <X size={13} />
    </button>
  );
}
