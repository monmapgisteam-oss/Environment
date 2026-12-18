"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { useStored } from "@/components/ui/source-tabs";
import { cn, num } from "@/lib/utils";

/* --------------------------------------------------------------------------
   Босоо баганан диаграм — он, сар зэрэг дараалалтай хэмжигдэхүүнд.
   Товшиход шүүлтүүр болно (cross-filter).
   -------------------------------------------------------------------------- */

/**
 * Диаграмын СОНГОЛТ — нэг утга эсвэл ОЛОН.
 *
 * Самбарууд хоёуланг нь хэрэглэдэг: ганц зүсэлт хийхэд нэг утга
 * хангалттай, харин хэдэн ангиллыг зэрэг харьцуулах шаардлага гарвал
 * жагсаалт хэрэгтэй. Хоёр өөр проп нэмэхийн оронд НЭГ прополтой ч
 * хоёуланг нь хүлээж авна — дуудагч тал ямар хэлбэрээр барихаа өөрөө
 * шийднэ.
 */
export type Selection = string | string[] | null;

/** Мөр сонгогдсон эсэх */
function picked(sel: Selection | undefined, key: string): boolean {
  return Array.isArray(sel) ? sel.includes(key) : sel === key;
}

/** Сонголт огт тавиагүй эсэх — бүх мөр бүрэн тод харагдана */
function nothingPicked(sel: Selection | undefined): boolean {
  return sel == null || (Array.isArray(sel) && sel.length === 0);
}

/**
 * Товшилт дуудагч тал руу ЮУ дамжуулах вэ.
 *
 * Нэг утгын горимд сонгогдсоныг дахин товшвол `null` (цуцлах) — хуучин
 * бүх самбар үүнд тулгуурладаг. ОЛОН утгын горимд харин ҮРГЭЛЖ
 * түлхүүрээ дамжуулна: аль утгыг хасахыг дуудагч тал мэдэх ёстой тул
 * `null` нь хангалтгүй мэдээлэл болно.
 */
function clickValue(sel: Selection | undefined, key: string): string | null {
  if (Array.isArray(sel)) return key;
  return sel === key ? null : key;
}

export type Datum = {
  key: string;
  label: string;
  value: number;
  /**
   * Утга БӨГЛӨГДӨӨГҮЙ — `value` нь 0 боловч "тэг" гэсэн үг БИШ
   * (`GroupedBarChart` "—" гэж бичиж, багана зурахгүй). Ойн төлбөрийн
   * давхаргад зарим дүүргийн 2024, 2025 оны нүд хоосон байхад "0
   * төгрөг" гэж гарч байв (2026-10-06).
   */
  missing?: boolean;
  /** Толь бичиг дэх байрлал — өнгө сонгоход хэрэглэнэ */
  rank?: number;
  /**
   * Мөрийн ӨӨРИЙН өнгө — өгвөл диаграмын `tone`-ыг дарна.
   *
   * ⚠ Зөвхөн ЭРЭМБЭТЭЙ хэмжигдэхүүнд (PLI, эрсдэлийн зэрэг): нэрлэсэн
   * ангиллыг өнгөөр ялгавал утгагүй солонго болно — "дата дүрслэлийн
   * өнгө ганц" дүрэм. Ариун цэврийн самбар дүүрэг, хороо, бүсийн
   * зурвасаа дундаж PLI-ээр өнгөлдөг (хэрэглэгчийн хүсэлт, 2026-09-17).
   */
  color?: string;
  /**
   * Утгын хажууд гарах ХОЁР ДАХЬ ТООН ТЭМДЭГЛЭЛ — өгвөл `locationDetail`
   * горимын хувийг орлоно. Ариун цэврийн самбар хорооны дундаж PLI-г
   * тавьдаг (хэрэглэгчийн хүсэлт, 2026-09-17: "25.8%-ийн оронд PLI
   * дундаж"): хувь нь тооноос дам гардаг тул шинэ мэдээлэл өгдөггүй,
   * PLI нь өгдөг.
   */
  hint?: string;
};

export function BarChart({
  data, height = 130, tone = "var(--data)", selected, onSelect, formatTick, labels, unit, format = num,
  fill = false, sub, colorOf,
}: {
  data: Datum[]; height?: number; tone?: string; selected?: Selection;
  /** Багана бүрийн өнгө — газрын зургийн палитр (ойн хэсэглэл, 2026-10-07) */
  colorOf?: (d: Datum) => string;
  onSelect?: (key: string | null) => void; formatTick?: (d: Datum, i: number) => string;
  labels?: boolean; unit?: string; format?: (v: number) => string;
  /**
   * КАРТАА ДҮҮРГЭНЭ — өндөр нь контейнерээс (ойн төлбөр, 2026-10-06:
   * хэвтээ зурвас өндөр картад тарж хоосон зай үлдээж байв). Тэнхлэг
   * гарахгүй — утга бүр баганынхаа орой дээр бичигддэг. `height` нь
   * зөвхөн шошгын зайг тооцоход.
   */
  fill?: boolean;
  /** Нэрийн ДООР хоёр дахь мөр — өөр нэгжтэй нэмэлт утга ("174 га") */
  sub?: (d: Datum) => string;
}) {
  if (!data.length) return <div className="chart-empty">Үзүүлэлт байхгүй</div>;
  const max = Math.max(...data.map((d) => d.value), 1);
  const interactive = Boolean(onSelect);
  const showValues = labels ?? data.length <= 8;
  const room = showValues ? Math.min(28, 20 / height * 100) : 6;
  const scale = (v: number) => Math.max(0, v / max * (100 - room));
  const axisTicks = format(max / 2) === format(0) || format(max / 2) === format(max) ? [0, 1] : [0, .5, 1];

  return (
    <div className={cn("bar-chart", fill && "is-fill")}>
      {unit && <div className="chart-unit">{unit}</div>}
      <div className="bar-chart-layout">
        {fill ? null : <div className="bar-chart-axis" style={{ height }} aria-hidden="true">
          {axisTicks.map((ratio) => <span key={ratio} style={{ bottom: `${ratio * (100 - room)}%` }} title={format(max * ratio)}>{format(max * ratio)}</span>)}
        </div>}
        <div className="min-w-0">
          <div className="bar-chart-plot" style={fill ? undefined : { height }}>
            {[0, .25, .5, .75, 1].map((ratio) => <span key={ratio} className="chart-gridline" style={{ bottom: `${ratio * (100 - room)}%` }} aria-hidden="true" />)}
            <div className="bar-chart-columns">
              {data.map((d) => {
                const active = nothingPicked(selected) || picked(selected, d.key);
                return <button key={d.key} type="button" disabled={!interactive} aria-label={`${d.label}: ${format(d.value)}${unit ? ` ${unit}` : ""}`} aria-pressed={interactive ? picked(selected, d.key) : undefined} title={`${d.label} · ${format(d.value)}${unit ? ` ${unit}` : ""}`} onClick={() => onSelect?.(clickValue(selected, d.key))} className="bar-chart-column">
                  <span className="bar-chart-fill" style={{ height: `${scale(d.value)}%`, background: colorOf?.(d) ?? tone, opacity: active ? .88 : .18 }} />
                  {showValues && <span className="bar-chart-value" style={{ bottom: `calc(${scale(d.value)}% + 5px)`, opacity: active ? 1 : .35 }}>{format(d.value)}</span>}
                </button>;
              })}
            </div>
          </div>
          <div className="bar-chart-ticks">{data.map((d, i) => <span key={d.key} title={d.label} className={picked(selected, d.key) ? "is-selected" : undefined}>{formatTick ? formatTick(d, i) : d.label}{sub ? <em>{sub(d) || " "}</em> : null}</span>)}</div>
        </div>
      </div>
    </div>
  );
}


/**
 * ОНООР ДАВХАРЛАСАН ЗУРВАС — бүлэг бүр НЭГ хэвтээ зурвас, цуваа нь
 * (2023 · 2024 · 2025) дараалан нийлсэн хэсгүүд, урт нь нийлбэр.
 *
 * Ойн төлбөр (хэрэглэгч 2026-10-06: "дахиад өөрчил" → дөрвөн
 * хувилбараас): нийт ба он бүрийн хувь нэг харцаар. Зэрэгцээ зурвас нь
 * дүүрэг бүрт гурван мөр эзэлж карт хэт урт болдог байв.
 *
 * ⚠ Хуваарь нь БҮХ бүлгийн хамгийн их НИЙЛБЭРЭЭР — бүлэг тус бүрийн
 * дотор биш, эс тэгвээс уртууд харьцуулагдахгүй.
 * ⚠ Бөглөгдөөгүй хэсэг (`missing`) зурагдахгүй; нийлбэр нь зөвхөн
 * бөглөгдсөн хэсгүүдийнх.
 */
export function StackedBarChart({
  groups, colors, unit, format = num, selected, onSelect, labels = false, legend, onLegend,
}: {
  groups: DatumGroup[];
  /** Цуваа бүрийн өнгө — бүлэг доторх дараалалтай тохирно */
  colors: string[];
  /** Хэмжих нэгж — тайлбарын эхэнд */
  unit?: string;
  format?: (v: number) => string;
  selected?: Selection;
  onSelect?: (key: string | null) => void;
  /**
   * Хэсэг бүр дээр ӨӨРИЙН утга (хэрэглэгч 2026-10-06: "чарт дээр label
   * асаагаад үздээ"). Зурвас 16px болж тоо дотор нь суна.
   * ⚠ Тоо нь БАГТАХ хэсэгт л гарна: зурвасын БОДИТ өргөнийг хэмжиж
   * (`ResizeObserver`), хэсгийн пиксел өргөн тооны уртаас бага бол
   * бичихгүй — тасархай "13,4…" нь тоо биш шуугиан. Утга нь `title`-д
   * хэвээр.
   */
  labels?: boolean;
  /**
   * Тайлбарын БҮХ цуваа — нуугдсан ч (`on: false`) жагсаалтад үлдэнэ
   * (хэрэглэгч 2026-10-06: "энэ оноос filter хийдэг болгоё").
   * ⚠ `groups`-оос гаргаж БОЛОХГҮЙ: тэр нь аль хэдийн шүүгдсэн тул
   * нуусан оныг буцааж асаах товч алга болно.
   */
  legend?: { key: string; label: string; color: string; on: boolean }[];
  /** Тайлбарын мөр товшиход — шүүлтүүрийн "Он" цэстэй НЭГ төлөв */
  onLegend?: (label: string) => void;
}) {
  /* Зурвасын өргөн, px — бүх мөрийн зурвас ижил өргөнтэй тул эхнийхийг
     хэмжинэ. Хэмжигдэхээс өмнө (0) шошго гарахгүй */
  const [trackPx, setTrackPx] = React.useState(0);
  const observer = React.useRef<ResizeObserver | null>(null);
  const measure = React.useCallback((el: HTMLSpanElement | null) => {
    observer.current?.disconnect();
    if (!el || !labels) return;
    observer.current = new ResizeObserver(([e]) => setTrackPx(e.contentRect.width));
    observer.current.observe(el);
  }, [labels]);
  React.useEffect(() => () => observer.current?.disconnect(), []);

  if (!groups.length) return <div className="chart-empty">Үзүүлэлт байхгүй</div>;
  const sumOf = (g: DatumGroup) => g.rows.reduce((s, r) => s + (r.missing ? 0 : r.value), 0);
  const max = Math.max(...groups.map(sumOf), 1e-9);
  const series = groups[0]?.rows ?? [];
  const interactive = Boolean(onSelect);
  /* 10px tabular тоо ~6.2px/тэмдэгт + хоёр талын 4px зай */
  const fits = (v: number, text: string) => (v / max) * trackPx >= text.length * 6.2 + 8;
  return (
    <div className={cn("stacked-chart", labels && "is-labeled")}>
      <div className="stacked-chart-legend">
        {unit ? <span className="eyebrow">{unit}</span> : null}
        {legend && onLegend
          ? legend.map((l) => (
            <button key={l.key} type="button" aria-pressed={l.on} onClick={() => onLegend(l.label)}
              title={`${l.label} оноор шүүх`} className={cn("stacked-chart-key", !l.on && "is-off")}>
              <i aria-hidden="true" style={{ background: l.color }} />{l.label}
            </button>
          ))
          : series.map((r, i) => <span key={r.key}><i aria-hidden="true" style={{ background: colors[i % colors.length] }} />{r.label}</span>)}
      </div>
      {groups.map((g, gi) => {
        const total = sumOf(g);
        const on = nothingPicked(selected) || picked(selected, g.key);
        return (
          <button key={g.key} type="button" disabled={!interactive} aria-pressed={interactive ? picked(selected, g.key) : undefined}
            onClick={() => onSelect?.(clickValue(selected, g.key))}
            title={`${g.label} · ${g.rows.map((r) => `${r.label}: ${r.missing ? "—" : format(r.value)}`).join(" · ")}`}
            className={cn("stacked-chart-row", picked(selected, g.key) && "is-selected")} style={{ opacity: on ? 1 : .35 }}>
            <span className="stacked-chart-label">{g.label}</span>
            <span className="stacked-chart-track" ref={gi === 0 ? measure : undefined}>
              {g.rows.map((r, i) => {
                if (r.missing || r.value <= 0) return null;
                const text = format(r.value);
                return (
                  <span key={r.key} style={{ width: `${(r.value / max) * 100}%`, background: colors[i % colors.length] }}>
                    {labels && fits(r.value, text) ? text : null}
                  </span>
                );
              })}
            </span>
            <strong className="stacked-chart-value">{format(total)}</strong>
          </button>
        );
      })}
    </div>
  );
}

export function GroupedBarChart({
  groups,
  colors,
  unit,
  layout = "vertical",
  height = 116,
  format = num,
  labels,
  selected,
  onSelect,
}: {
  groups: DatumGroup[];
  /** Цуваа бүрийн өнгө — бүлэг доторх дараалалтай тохирно */
  colors: string[];
  /**
   * Хэмжих нэгж — тоонуудын ХАЖУУД гарна.
   *
   * Гарчиг нь картын нөгөө үзүүрт, жижиг саарал бичвэрээр сууна: "40"
   * гэсэн тоо мянга уу, сая уу гэдгийг тэндээс хайж уншина гэж
   * найдаж болохгүй. Нэгж нь тоонуудынхаа дэргэд байх ёстой.
   */
  unit?: string;
  /**
   * Багана БОСОО эсвэл ХЭВТЭЭ.
   *
   * Босоо нь цаг хугацааны дараалалтай, ангилал цөөтэй үед зөв.
   * Харин ангилал олон, нэр нь урт (дүүрэг, аж ахуйн нэгж) үед
   * хэвтээ нь хамаагүй дээр: нэр нь хажуудаа бүтнээрээ багтаж, утга
   * нь мөрийнхөө төгсгөлд бичигдэнэ — нарийн багананд ч шахагдахгүй.
   */
  layout?: "vertical" | "horizontal";
  height?: number;
  format?: (v: number) => string;
  /** Багана бүрийн утгыг бичих эсэх (зөвхөн БОСОО горимд) */
  labels?: boolean;
  /** Сонгосон БҮЛЭГ (ангилал) */
  selected?: Selection;
  onSelect?: (key: string | null) => void;
}) {
  /* Хуваарь нь БҮХ бүлэгт нэг: бүлэг тус бүрийг өөрийнх нь дээд утгаар
     хэмжвэл зэрэгцүүлсний учир алга болно */
  const max = Math.max(...groups.flatMap((g) => g.rows.map((r) => r.value)), 1);
  const series = groups[0]?.rows ?? [];
  const interactive = Boolean(onSelect);

  /* Шошгонд дээрээс зай — хамгийн өндөр багананы тоо халихаас
     сэргийлнэ (`BarChart`-тай нэг зарчим) */
  const room = labels ? Math.min(26, (14 / height) * 100) : 0;
  const scale = (v: number) =>
    Math.max((v / max) * (100 - room), v > 0 ? 1.5 : 0);

  if (groups.length === 0) {
    return (
      <div className="py-5 text-center text-[12px] text-ink-3">
        Үзүүлэлт байхгүй
      </div>
    );
  }

  return (
    /* Картаа ДҮҮРГЭНЭ: хэвтээ горимд мөрүүд үлдсэн өндрийг
       хуваалцах тул карт доод талаасаа хоосон үлдэхгүй */
    <div className={cn("flex flex-col", layout === "horizontal" && "h-full")}>
      <div className="mb-2 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1">
        {unit ? <span className="eyebrow shrink-0">{unit}</span> : null}
        {series.map((r, i) => (
          <span
            key={r.key}
            className="flex items-center gap-1.5 text-[10.5px] text-ink-2"
          >
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-[1px]"
              style={{ background: colors[i % colors.length] }}
            />
            {r.label}
          </span>
        ))}
      </div>

      {layout === "horizontal" ? (
        /*
          Нэр нь мөрийнхөө ЗҮҮН талд, баганууд баруун талд.

          Нэрийг дээр нь тавьбал бүлэг бүр хоёр давхар болж, долоон
          ангилал картдаа багтахаа больж байв. Хажуугийн багана нь
          бас илүү зөв: бүх бүлгийн баганууд НЭГ эхлэлээс татагдах
          тул хооронд нь харьцуулах боломжтой болно.

          Бүлгүүдийг хоосон зайгаар биш ЗУРААСААР тусгаарлана —
          платформын нягт сүлжээний дүрэм.
        */
        <div className="-mx-3 -mb-3 flex flex-1 flex-col divide-y divide-line border-t border-line">
          {groups.map((g) => {
            const on = nothingPicked(selected) || picked(selected, g.key);
            return (
              <button
                key={g.key}
                type="button"
                disabled={!interactive}
                onClick={() => onSelect?.(clickValue(selected, g.key))}
                title={`${g.label} · ${format(g.total)}${unit ? ` ${unit}` : ""}`}
                className={cn(
                  /* Мөр бүр үлдсэн зайг тэнцүү хуваана — цөөн ангилал
                     байхад ч карт дүүрэн харагдана */
                  "flex w-full flex-1 items-center gap-2 px-3 py-1.5 text-left outline-none transition-colors",
                  "focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-(--data)",
                  interactive && "cursor-pointer hover:bg-paper-hi",
                )}
              >
                <span
                  className={cn(
                    "w-[96px] shrink-0 truncate text-[11.5px] leading-none transition-colors",
                    picked(selected, g.key)
                      ? "font-medium text-ink"
                      : "text-ink-2",
                    !on && "opacity-40",
                  )}
                >
                  {g.label}
                </span>

                <span className="min-w-0 flex-1 space-y-[3px]">
                  {g.rows.map((r, i) => (
                    <span key={r.key} className="flex items-center gap-1.5">
                      <span className="relative h-[6px] min-w-0 flex-1">
                        <span
                          className="absolute inset-y-0 left-0 rounded-[1px] transition-[width,opacity]"
                          style={{
                            width: `${Math.max((r.value / max) * 100, r.value > 0 ? 0.8 : 0)}%`,
                            background: colors[i % colors.length],
                            opacity: on ? 1 : 0.22,
                          }}
                        />
                      </span>
                      <span
                        className={cn(
                          "num w-[52px] shrink-0 text-right text-[10px] leading-none",
                          on ? "text-ink-2" : "text-ink-3/60",
                        )}
                      >
                        {r.missing ? "—" : format(r.value)}
                      </span>
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <>
          <div className="flex items-end gap-2" style={{ height }}>
            {groups.map((g) => {
              const on = nothingPicked(selected) || picked(selected, g.key);
              return (
                <button
                  key={g.key}
                  type="button"
                  disabled={!interactive}
                  onClick={() => onSelect?.(clickValue(selected, g.key))}
                  title={`${g.label} · ${format(g.total)}${unit ? ` ${unit}` : ""}`}
                  className={cn(
                    "group flex h-full flex-1 items-end gap-[2px] outline-none",
                    "focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-(--data)",
                    interactive && "cursor-pointer",
                  )}
                >
                  {g.rows.map((r, i) => (
                    <span
                      key={r.key}
                      /* Багана бүр ӨӨРИЙН утгаа хэлнэ: шошго багтахгүй
                     нарийн үед энэ нь тоог мэдэх цорын ганц зам */
                      title={`${g.label} · ${r.label} · ${r.missing ? "—" : `${format(r.value)}${unit ? ` ${unit}` : ""}`}`}
                      className="relative flex h-full flex-1 items-end"
                    >
                      <span
                        className="w-full rounded-t-[4px] transition-[height,opacity]"
                        style={{
                          height: `${scale(r.value)}%`,
                          background: colors[i % colors.length],
                          opacity: on ? 1 : 0.22,
                        }}
                      />
                      {labels && r.value > 0 ? (
                        <span
                          aria-hidden
                          className={cn(
                            /* ТАСЛАХГҮЙ: "9,451" нь "9…" болбол тоо биш
                           шуугиан болно. Багтахгүй бол дуудагч тал
                           шошгыг огт асаахгүй */
                            "num pointer-events-none absolute inset-x-0 text-center text-[9px] leading-none whitespace-nowrap",
                            on ? "text-ink-2" : "text-ink-3/60",
                          )}
                          style={{ bottom: `calc(${scale(r.value)}% + 3px)` }}
                        >
                          {format(r.value)}
                        </span>
                      ) : null}
                    </span>
                  ))}
                </button>
              );
            })}
          </div>

          <div className="mt-1.5 flex gap-2">
            {groups.map((g) => (
              <span
                key={g.key}
                title={g.label}
                className={cn(
                  "flex-1 truncate text-center text-[10px] transition-colors",
                  picked(selected, g.key) ? "text-ink" : "text-ink-3",
                )}
              >
                {g.label}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------
   Талбайт диаграм — дараалалтай хэмжигдэхүүний хэлбэрийг харуулна.
   Товшиход шүүлтүүр болно (cross-filter).
   -------------------------------------------------------------------------- */

/**
 * Монотон куб интерполяци (Fritsch–Carlson).
 * Энгийн Catmull-Rom бол оргилоос хальж, тэгээс доош унах тул тоон утгад
 * тохирохгүй. Энэ арга нь өгөгдлийн дараалал (өсөх/буурах)-ыг зөрчихгүй.
 */
export function smoothPath(pts: { x: number; y: number }[]) {
  const n = pts.length;
  if (n < 2) return "";

  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1].x - pts[i].x;
    slope[i] = (pts[i + 1].y - pts[i].y) / dx[i];
  }

  const m: number[] = new Array(n);
  m[0] = slope[0];
  m[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) {
      m[i] = 0; // эргэлтийн цэг — хальж гарахгүй
    } else {
      m[i] = (slope[i - 1] + slope[i]) / 2;
      const lim = 3 * Math.min(Math.abs(slope[i - 1]), Math.abs(slope[i]));
      if (Math.abs(m[i]) > lim) m[i] = Math.sign(m[i]) * lim;
    }
  }

  let d = `M ${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const c1x = pts[i].x + dx[i] / 3;
    const c1y = pts[i].y + (m[i] * dx[i]) / 3;
    const c2x = pts[i + 1].x - dx[i] / 3;
    const c2y = pts[i + 1].y - (m[i + 1] * dx[i]) / 3;
    d += ` C ${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${pts[
      i + 1
    ].x.toFixed(2)},${pts[i + 1].y.toFixed(2)}`;
  }
  return d;
}

/*
  `fill` горимын диаграмын ХАМГИЙН БАГА өндөр.

  `height` нь энд доод хязгаар БОЛОХГҮЙ: тэр нь 108px бөгөөд картын
  доод хязгаартаа (160px) шахагдсан үед бие нь 124px л үлддэг тул
  тэнхлэгийн шошготойгоо багтахгүй, карт өөрөө гүйдэг. 72px нь шугам
  танигдсаар байх хамгийн бага өндөр — зайтай үед диаграм 108-аас ч
  дээш сунана.
*/
const FILL_MIN = 72;

export function AreaChart({
  data,
  height = 96,
  tone = "var(--data)",
  selected,
  onSelect,
  formatTick,
  centerTicks = false,
  unit = "бүртгэл",
  labels = false,
  fill = false,
}: {
  data: Datum[];
  height?: number;
  tone?: string;
  selected?: Selection;
  onSelect?: (key: string | null) => void;
  formatTick?: (d: Datum, i: number) => string;
  /** Богино шошгыг хэвтээгээр цэг бүрийн доор голлуулна. Хоёр захад хагас шошгоны зай үлдээнэ. */
  centerTicks?: boolean;
  /** Hover самбарт гарах хэмжих нэгж */
  unit?: string;
  /**
   * Цэг бүрийн дээр УТГЫГ нь бичих эсэх.
   *
   * Шугам нь ЧИГ ХАНДЛАГЫГ хэлдэг ч яг хэдийг хэлдэггүй тул утга
   * уншихын тулд цэг бүр дээр хулгана аваачих шаардлагатай болдог
   * (`BarChart labels`-тэй ижил үндэслэл).
   */
  labels?: boolean;
  /**
   * Диаграм КАРТЫНХАА ҮЛДСЭН ӨНДРИЙГ эзлэх эсэх.
   *
   * ⚠⚠ Тогтмол өндөр нь богино дэлгэц дээр КАРТЫГ ГҮЙЛГЭДЭГ: бие нь
   * 108px диаграм + тэнхлэгийн шошгыг багтаах зайгүй болмогц он
   * бичсэн доод мөр нь тасардаг (хэрэглэгч 2026-09-29: "доторх зайг
   * нь янзлаад scroll-гүй болго").
   *
   * Асаахад `height` нь ХОЁР үүрэгтэй болно: `viewBox`-ийн харьцаа
   * БА доод хязгаар. Бодит өндөр нь картаас хамаарна.
   *
   * ⚠ Ингэж болох нь `preserveAspectRatio="none"` ба ХУВИАР
   * байрлуулсан цэг, шошгоос гарна: SVG нь босоогоороо сунах ба
   * `vectorEffect="non-scaling-stroke"` нь шугамын зузааныг барина,
   * цэг ба тоо нь контейнерийнхээ бодит өндрөөс хувиа боддог тул
   * ямар ч өндөрт зөв суудалдаа үлдэнэ.
   */
  fill?: boolean;
}) {
  const gid = React.useId().replace(/:/g, "");
  const [hover, setHover] = React.useState<number | null>(null);
  /* Шошгын мөрийн ба хамгийн урт шошгын бодит өргөн — налуулах шийдвэрт (`tilt`) */
  const [size, setSize] = React.useState<{ row: number; label: number } | null>(null);
  const rowEl = React.useRef<HTMLDivElement | null>(null);
  const measure = React.useCallback(() => {
    const el = rowEl.current;
    if (!el) return;
    /* `offsetWidth` нь CSS `transform`-оос ангид — налсан шошго ч хэвтээ өргөнөө өгнө */
    let label = 0;
    for (const t of el.querySelectorAll<HTMLElement>("[data-tick]")) label = Math.max(label, t.offsetWidth);
    const row = el.clientWidth;
    setSize((p) => (p && p.row === row && Math.abs(p.label - label) < 0.5 ? p : { row, label }));
  }, []);
  const tickRow = React.useCallback(
    (el: HTMLDivElement | null) => {
      rowEl.current = el;
      if (!el) return;
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      measure();
    },
    [measure],
  );
  /*
    ⚠ Шошго СОЛИГДОХОД дахин хэмжинэ (2026-12-08): ResizeObserver зөвхөн мөрийн
    өргөн өөрчлөгдөхөд дуугардаг тул он сэлгэхэд (7 → 12 сар, "12-р сар" урт)
    хуучин өргөн үлдэж налсан мөр богино хэвээр, шошго картаас халиж байв.
  */
  const tickKey = data.map((d, i) => (formatTick ? formatTick(d, i) : d.label)).join("\u0000");
  React.useLayoutEffect(() => {
    measure();
  }, [tickKey, measure]);

  const max = Math.max(...data.map((d) => d.value), 1);
  const total = data.reduce((a, d) => a + d.value, 0);
  const interactive = Boolean(onSelect);

  if (!data.length) {
    return (
      <div className="py-6 text-center text-[12px] text-ink-3">
        Үзүүлэлт байхгүй
      </div>
    );
  }

  const W = 100;
  /*
    Дээд талын зай — оргил тасрахгүй. Шошго асаалттай үед утга нь
    цэгийнхээ ДЭЭР бичигдэх тул илүү зай хэрэгтэй: `viewBox`-ийн
    өндөр нь картын пикселийн өндөртэй 1:1 тохирдог
    (`preserveAspectRatio="none"` нь зөвхөн хэвтээ тэнхлэгийг сунгана)
    тул энэ тоо шууд пиксель гэсэн үг.
  */
  const pad = labels ? 15 : 3;
  const xs = (i: number) => data.length === 1 ? W / 2 : (i / (data.length - 1)) * W;
  const ys = (v: number) => pad + (1 - v / max) * (height - pad);

  const pts = data.map((d, i) => ({ x: xs(i), y: ys(d.value) }));
  const line = smoothPath(pts);
  const area = data.length > 1 ? `${line} L ${W},${height} L 0,${height} Z` : "";

  /* Олон сонголттой үед ЭХНИЙХ нь голын бичвэрийг эзэлнэ — бөгжний
     нүх нэгээс олон утга багтаахгүй */
  const selIdx = nothingPicked(selected)
    ? -1
    : data.findIndex((d) => picked(selected, d.key));
  const active = hover != null && hover < data.length ? hover : selIdx;

  const ticks = data.map((d, i) => (formatTick ? formatTick(d, i) : d.label));
  /*
    Шошгыг НАЛУУЛАХ эсэх. Хоёр нөхцөл ЗЭРЭГ биелэх ёстой:
      · цэг олон (нэг шошгонд ноогдох зай багасна),
      · шошго өөрөө урт (4 оронтой он гэх мэт).
    Зөвхөн тоогоор шийдвэл сарын дугаар (1…12) шиг нэг оронтой шошго ч
    налж, ямар ч ашиггүйгээр 28px өндөр иднэ. Зөвхөн уртаар шийдвэл
    цөөхөн жилийн цуваа дэмий налах байв.
  */
  /*
    ⚠ ШОШГО НЬ СИЙРЭГ бол ХЭВТЭЭ (хэрэглэгч, 2026-10-07: "үүнийг
    хэвтүүл"). Оны тэнхлэг одоо бүтэн дөрвөн оронтой ч зөвхөн тав, хоёр
    тутамд бичигддэг (`tickOf`) — найм ба түүнээс цөөн шошгын хооронд
    хоосон нүд үлддэг тул давхцахгүй, налуулах шаардлагагүй.
  */
  /*
    ⚠⚠ БОДИТ ӨРГӨНӨӨР (хэрэглэгч 2026-12-08, ерөнхий үнэлгээний "Шийдвэрлэсэн үнэлгээ, сараар": "doorh sariig
    naluu bolgo" — 354px баганад долоон "1-р сар" (39px) давхцаж байхад дүрэм нь "8-аас олон цэг" тул хэвтээ
    үлдэж байв). Мөр ба хамгийн урт шошгыг DOM-оос хэмжинэ. Ирмэгийн шошго ДОТОГШОО эгнэдэг (эхнийх зүүн
    ирмэгээсээ, хөрш нь голлосон) тул хоёрын завсар нь зай − 1.5 × шошго: тэр нь 6px-ээс бага бол налуулна.
    Өргөн хэмжигдээгүй (анхны зурагдалт) үед хуучин тоон дүрэм.
  */
  const slot = size != null && data.length > 1 ? size.row / (data.length - 1) : null;
  const tilt = !centerTicks && (
    slot != null && size!.label > 0
      ? ticks.filter(Boolean).length > 2 && slot - 1.5 * size!.label < 6
      : data.length > 8 && ticks.some((t) => t.length >= 4) && ticks.filter(Boolean).length > 8
  );

  return (
    <div className={cn(fill && "flex h-full flex-col")}>
      <div
        className={cn("relative", fill && "min-h-0 flex-1")}
        style={fill ? { minHeight: FILL_MIN } : { height }}
        onMouseLeave={() => setHover(null)}
      >
        <svg
          viewBox={`0 0 ${W} ${height}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden
        >
          <defs>
            <linearGradient id={`fill-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={tone} stopOpacity={0.22} />
              <stop offset="100%" stopColor={tone} stopOpacity={0.02} />
            </linearGradient>
          </defs>

          {[.25, .5, .75, 1].map((ratio) => <line key={ratio} x1={0} x2={W} y1={height * ratio} y2={height * ratio} stroke="var(--line)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />)}
          <path d={area} fill={`url(#fill-${gid})`} />
          <path
            d={line}
            fill="none"
            stroke={tone}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />

          {active >= 0 ? (
            <line
              x1={xs(active)}
              y1={0}
              x2={xs(active)}
              y2={height}
              stroke={tone}
              strokeWidth={1}
              strokeDasharray="2 2"
              vectorEffect="non-scaling-stroke"
              opacity={0.7}
            />
          ) : null}
        </svg>

        {/*
          ЦЭГ БҮРИЙН УТГА.

          ⚠ ДАВХЦВАЛ АЛГАСНА, эхний ба сүүлчийнх ҮРГЭЛЖ гарна — цаг
          агаарын тайлбарын туузтай ижил дүрэм. Долоон жилийн цуваанд
          бүгд багтана; хорь гаруй жилийн цуваанд шошго нь бөөгнөрч
          уншигдахаа болих тул сийрэгжинэ.

          ⚠ Ирмэгийн шошго ХАЛИХГҮЙ: эхнийх нь зүүн ирмэгээсээ, сүүлчийнх
          нь баруун ирмэгээсээ эгнэнэ — голлуулбал картаас хальж
          тасарна.
        */}
        {labels
          ? (() => {
              const GAP = 100 / Math.max(1, data.length - 1);
              /* Хоёр шошгын хооронд үлдэх ХАМГИЙН БАГА зай, хувиар */
              const MIN = 11;
              const step = Math.max(1, Math.ceil(MIN / GAP));
              return data.map((d, i) => {
                const last = data.length - 1;
                if (i !== 0 && i !== last && i % step !== 0) return null;
                /* Сүүлчийнхтэй мөргөлдөх завсрын шошгыг алгасна */
                if (i !== 0 && i !== last && (last - i) * GAP < MIN) return null;
                const at = xs(i);
                return (
                  <span
                    key={d.key}
                    aria-hidden
                    className={cn(
                      "num pointer-events-none absolute text-[10px] leading-none whitespace-nowrap",
                      active === i ? "text-ink" : "text-ink-2",
                    )}
                    style={{
                      left: `${at}%`,
                      top: `${(ys(d.value) / height) * 100}%`,
                      transform: `translate(${
                        last === 0 ? "-50%" : i === 0 ? "0%" : i === last ? "-100%" : "-50%"
                      }, calc(-100% - 6px))`,
                    }}
                  >
                    {num(d.value)}
                  </span>
                );
              });
            })()
          : null}

        {/* Цэгүүд — SVG-ийн хэвийн бус масштабаас ангид байлгахын тулд DOM дээр */}
        {data.map((d, i) => (
          <span
            key={d.key}
            aria-hidden
            className="pointer-events-none absolute size-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-paper-2 transition-opacity"
            style={{
              left: `${xs(i)}%`,
              top: `${(ys(d.value) / height) * 100}%`,
              background: tone,
              opacity: active < 0 ? 0.5 : active === i ? 1 : 0.15,
            }}
          />
        ))}

        {/*
          Товших / hover талбарууд.

          Шүүлтүүргүй (`onSelect` өгөөгүй) диаграм дээр ч hover самбар
          гарах ЁСТОЙ — тоог унших нь сонгохоос тусдаа хэрэгцээ. Тиймээс
          товчийг `disabled` болгохгүй: идэвхгүй товч хулганы үйлдэл
          цацдаггүй тул самбар бүрмөсөн алга болно. Оронд нь гарын
          шилжилтээс (`tabIndex={-1}`) хасаж, 25 хоосон зогсоол
          үүсгэхээс сэргийлнэ.
        */}
        {/* ⚠ Бүс бүр ЦЭГИЙНХЭЭ голд (`i/(n−1)`), тэнцүү нүдээр БИШ —
            эс тэгвээс хулганы бүс цэгээсээ хагас нүдээр зөрнө
            (хэрэглэгч 2026-10-23, ойн ТХГН "Он": "eniig") */}
        <div className="absolute inset-0">
          {data.map((d, i) => {
            const step = 100 / Math.max(1, data.length - 1);
            const from = data.length === 1 ? 0 : Math.max(0, (i - 0.5) * step);
            const to = data.length === 1 ? 100 : Math.min(100, (i + 0.5) * step);
            return (
              <button
                key={d.key}
                type="button"
                tabIndex={interactive ? 0 : -1}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                onClick={() => onSelect?.(clickValue(selected, d.key))}
                aria-label={`${d.label}: ${num(d.value)}`}
                aria-pressed={interactive ? picked(selected, d.key) : undefined}
                className={cn("absolute inset-y-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-data", interactive && "cursor-pointer")}
                style={{ left: `${from}%`, width: `${to - from}%` }}
              />
            );
          })}
        </div>

        {/* Hover самбар */}
        {hover !== null && hover < data.length ? (
          <Tooltip
            index={hover}
            count={data.length}
            top={(ys(data[hover].value) / height) * 100}
            tone={tone}
            label={data[hover].label}
            value={data[hover].value}
            share={total ? (data[hover].value / total) * 100 : 0}
            delta={hover > 0 ? data[hover].value - data[hover - 1].value : null}
            unit={unit}
            selected={picked(selected, data[hover].key)}
          />
        ) : null}
      </div>

      {/*
        Тэнхлэгийн шошго.

        Цуваа урт болоход хэвтээ шошгууд бие биендээ наалддаг: 25 жилийн
        цуваанд нэг шошгонд 12px л ноогдох ба хоёр оронтой тоо түүнээс
        өргөн. Тиймээс 12-оос олон цэгтэй үед НАЛУУЛНА — зэргэлдээ шошго
        босоо чиглэлд салж, давхцахаа болино.

        Налуу шошгын эргэлтийн тулгуур нь баруун ДЭЭД булан: тэгснээр
        шошгын төгсгөл цэгийнхээ доор ирж, бичвэр нь зүүн доошоо унжина.
        Тулгуурыг нүдний голд аваачихын тулд урьдчилж хагас өргөнөөр
        зүүн тийш шилжүүлнэ. Эргэлт нь байрлалын өндөр эзэлдэггүй тул
        мөрөнд өндрийг нь гараар өгнө.

        Өнцөг нь 45 биш 60 градус. Шошго хоорондын зай нь өнцгөөс шууд
        гардаг: 4 оронтой он 10px-д ~24px өргөн, 25 жилийн цуваанд нэг
        цэгт 13px ноогдоно. 45 градуст хэвтээ ул мөр нь 17px буюу нүднээс
        өргөн хэвээр (давхцсаар) байх бол 60 градуст 12px болж, хооронд
        нь бодит завсар үүснэ. Огцом байх тусам өндөр илүү иддэг тул
        цааш нэмэхгүй.
      */}
      {/*
        ⚠⚠ ШОШГО ЦЭГИЙНХЭЭ ЯГ ДООР (хэрэглэгч 2026-10-23, ойн ТХГН "Он":
        "eniig"). Урьд нь тэнцүү нүдний голд (`(i+½)/n`) суудаг байсан тул
        цэгүүд (`i/(n−1)`, ирмэгээс ирмэг) -ээс зөрж, "1995" нь эхний цэгээс
        баруун тийш, "2020" нь сүүлийнхээс зүүн тийш харагдаж байв. Одоо
        цэгтэй НЭГ байрлалд; эхний, сүүлийн шошго дотогшоо эгнэнэ (халихгүй).
      */}
      {/*
        ⚠ Налсан мөрийн ӨНДӨР хамгийн урт шошгоос (хэрэглэгч 2026-12-08, "cardnaasa
        hetreed bn"): тогтмол 28px байхад "1-р сар" (39px) 60°-д ~39px босоо эзэлж
        картын доод ирмэгээс халиж байв. Одоо `label·sin60° + 10·cos60°` + 2px.
      */}
      <div
        ref={centerTicks ? undefined : tickRow}
        className={cn("relative", tilt ? "mt-2" : "mt-1.5 h-[10px]")}
        style={tilt ? { height: Math.ceil((size?.label ?? 26) * 0.866 + 10 * 0.5 + 2) } : undefined}
      >
        {data.map((d, i) => {
          const last = data.length - 1;
          const edge = centerTicks || tilt || last === 0 ? "-50%" : i === 0 ? "0%" : i === last ? "-100%" : "-50%";
          return (
            <span
              key={d.key}
              className="absolute top-0 flex"
              style={{ left: `${xs(i)}%`, transform: `translateX(${edge})` }}
            >
              <span
                data-tick
                className={cn(
                  "num text-[10px] leading-none whitespace-nowrap transition-colors",
                  active === i ? "text-ink" : "text-ink-3",
                  tilt && "origin-top-right -translate-x-1/2 -rotate-[60deg]",
                )}
              >
                {ticks[i]}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------------------
   Hover самбар — газрын зургийн хөвөгч картуудтай ижил хэв маягаар
   -------------------------------------------------------------------------- */

function Tooltip({
  index,
  count,
  top,
  tone,
  label,
  value,
  share,
  delta,
  unit,
  selected,
}: {
  index: number;
  count: number;
  top: number;
  tone: string;
  label: string;
  value: number;
  share: number;
  delta: number | null;
  unit: string;
  selected: boolean;
}) {
  // Ирмэг рүү ойртохоор голлуулахаа больж, дотогшоо түшинэ
  const t = count === 1 ? 0.5 : index / (count - 1);
  const anchor = t < 0.22 ? "left" : t > 0.78 ? "right" : "center";
  const shift =
    anchor === "left" ? "0%" : anchor === "right" ? "-100%" : "-50%";

  /*
    Оргил цэг дээр самбар нь панелаас гарч дээшээ халхлахгүйн тулд доош эргэнэ.
    `top` нь диаграмын өндрийн хувь — 45%-аас дээш байвал (өөрөөр хэлбэл цэг нь
    дээгүүр байвал) самбарыг доор нь байрлуулна.
  */
  const below = top < 45;

  return (
    <div
      className="pointer-events-none absolute z-20"
      style={{
        left: `${t * 100}%`,
        top: `${top}%`,
        transform: `translate(${shift}, ${below ? "10px" : "calc(-100% - 10px)"})`,
      }}
    >
      <div className="elevated min-w-[140px] overflow-hidden rounded-xl border border-line-2 bg-paper-2/95 backdrop-blur-md">
        <div
          className="flex items-center gap-1.5 border-b border-line px-2 py-1"
          style={{
            background: `color-mix(in oklab, ${tone} 10%, transparent)`,
          }}
        >
          <span
            className="size-1.5 rounded-full"
            style={{ background: tone }}
          />
          <span className="num text-[11.5px] font-medium text-ink">
            {label}
          </span>
          {selected ? (
            <span className="ml-auto text-[9.5px] tracking-[0.1em] text-ink-3 uppercase">
              сонгосон
            </span>
          ) : null}
        </div>

        <div className="px-2 py-1.5">
          <div className="flex items-baseline gap-1">
            <span
              className="num text-[17px] leading-none font-medium"
              style={{ color: tone }}
            >
              {num(value)}
            </span>
            <span className="text-[10.5px] text-ink-3">{unit}</span>
          </div>

          <div className="mt-1.5 flex items-center gap-2 text-[10.5px] text-ink-3">
            <span className="num">{share.toFixed(1)}%</span>
            {delta !== null ? (
              <span
                className="num"
                style={{
                  color: delta !== 0 ? "var(--data)" : "var(--ink-3)",
                }}
              >
                {delta > 0 ? "▲" : delta < 0 ? "▼" : "="} {num(Math.abs(delta))}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------------------
   Хэвтээ жагсаалтан диаграм — нэр урт ангилалд (гүйцэтгэгч, дүүрэг)
   -------------------------------------------------------------------------- */

export function RowChart({
  data, tone = "var(--data)", colorOf, selected, onSelect, max: maxOverride, base = 0, format = num, guide,
  dense = false, note, clamp = false, share = false, inline = false, fill = false,
}: {
  data: Datum[]; tone?: string; colorOf?: (d: Datum) => string; selected?: Selection;
  onSelect?: (key: string | null) => void; max?: number; base?: number;
  format?: (v: number) => string; guide?: number;
  /**
   * Мөр бүрийн НЭМЭЛТ утга — нэрийн ард, бүдэг өнгөөр.
   *
   * ⚠ Зурвас нь ЗӨВХӨН `value`-г хэмжинэ. Өөр НЭГЖТЭЙ хоёр дахь тоог
   * (коридорын га ба нэгж талбарын тоо) нэг хуваарьт оруулах
   * боломжгүй тул энэ нь БИЧВЭР болж гарна — "ижил нэгжтэй хэмжилт л
   * нэг диаграмд харьцуулагдана" дүрмийг зөрчихгүй.
   *
   * {@link PieChart}-ийн `note`-той ижил үүрэг.
   */
  note?: (d: Datum) => string;
  /**
   * ШАХСАН мөр — ангилал олон үед картдаа багтаах.
   *
   * Ердийн мөр ~57px тул ес, арван ангилал 500px гаруй болж гүйлгүүр
   * гаргадаг. Шахсан үед ~31px: зай нь багасна, БИЧВЭР нь 11.5px
   * хэвээр (платформын 11–13px мужид).
   */
  dense?: boolean;
  /**
   * Нэрийг НЭГ ЭГНЭЭНД барих эсэх (халисныг цэгээр тайрна).
   *
   * Урт ангиллын нэр хоёр эгнээ болж мөрийн өндрийг тэн хагасаар
   * нэмэгдүүлдэг. Ангилал олон үед (18 зориулалт) тэр нь картыг
   * гүйлгүүртэй болгоно — 763px ба 654px.
   *
   * ⚠ Бүтэн нэр АЛГА БОЛОХГҮЙ: мөрийн `title`-д хэвээр (хулгана
   * аваачихад гарна), шүүлтүүрийн мөрийн ХАЙЛТТАЙ цэсэнд ч бүтнээрээ
   * жагсаана.
   *
   * ⚠ `colorOf`-той ХАМТ бүү хэрэглэ: өнгөт цэг нь нэрийн ДОТОР
   * сууддаг тул нэг эгнээний тайралт түүнийг ч мөн хамарна.
   */
  clamp?: boolean;
  /**
   * Мөр бүрийн ЭЗЛЭХ ХУВЬ — тооных нь ард, бүдэг өнгөөр.
   *
   * ⚠ Хувь нь ЗӨВХӨН БҮХЭЛ нь мэдэгдэж байгаа үед утгатай. Дуудагч
   * тал гурван тохиолдолд ӨГӨХГҮЙ: дундаж (хувийн дундажууд нийлээд
   * бүхэл болдоггүй), олон утгат задаргаа (нэг бичлэг хэд хэдэн
   * ангилалд орох тул нийлбэр нь бүхлээс их), хураасан жагсаалт
   * (харагдаж буй мөрүүд бүхлийг хамраагүй). Энэ нь бөгжийг
   * хэрэглэхгүй гурван тохиолдолтой ЯГ ИЖИЛ жагсаалт.
   */
  share?: boolean;
  /**
   * НЭГ ЭГНЭЭНИЙ мөр — нэр · зурвас · утга зэрэгцэнэ.
   *
   * Ердийн бүтэц нь нэрийг ЗУРВАСНЫ ДЭЭР тавьдаг тул мөр 28px
   * болдог; нэг эгнээнд 23px (арван найман мөр 502 → 413px).
   *
   * ⚠ ЗӨВХӨН нэр нь ТАНИГЧ үед: дугаар, код, дүүргийн нэр. Урт
   * ангиллын нэр 92px-ийн баганад тайрагдана (бүтэн нь `title`-д) —
   * нэр нь өөрөө уншигдах ёстой диаграмд `dense` үлдээ.
   * ⚠ `clamp` ДАВХАР хэрэггүй: тайралт аль хэдийн багтсан.
   * ⚠ `share`-тэй ХАМТ бүү хэрэглэ.
   */
  inline?: boolean;
  /**
   * КАРТАА ДҮҮРГЭНЭ — мөрүүд үлдсэн өндрийг хуваалцаж, бичвэр, зурвас
   * томорно. Баганад ГАНЦААРАА суух карт дээр (ойн төлбөр, 2026-10-06:
   * "энэ зайнд таарсан байдлаар"). Мөр бүр 120px-ээс өндөрсөхгүй —
   * цөөн мөр нь дэлгэц дээгүүр тарж харьцуулалт алдагдахгүй.
   */
  fill?: boolean;
}) {
  const max = maxOverride ?? Math.max(...data.map((d) => d.value), 1);
  /* Хувийн суурь — БҮХ мөрийн нийлбэр (хамгийн их утга БИШ) */
  const whole = data.reduce((sum, d) => sum + d.value, 0);
  const pct = (v: number) =>
    whole > 0 ? `${Math.round((v / whole) * 100)}%` : "";
  const span = Math.max(max - base, 1e-9);
  const at = (v: number) => Math.max(0, Math.min(1, (v - base) / span)) * 100;
  const guideAt = guide != null && guide > base && guide < max ? at(guide) : null;
  if (!data.length) return <div className="chart-empty">Үзүүлэлт байхгүй</div>;
  return (
    <div className={cn("row-chart", dense && "is-dense", clamp && "is-clamped", inline && "is-inline", fill && "is-fill")}>
      {data.map((d) => {
        const active = nothingPicked(selected) || picked(selected, d.key);
        const isSelected = picked(selected, d.key);
        const color = colorOf ? colorOf(d) : tone;
        return <button key={d.key} type="button" disabled={!onSelect} aria-pressed={onSelect ? isSelected : undefined} title={`${d.label} · ${format(d.value)}`} onClick={() => onSelect?.(clickValue(selected, d.key))} className={cn("row-chart-item", isSelected && "is-selected")} style={{ opacity: active ? 1 : .35 }}>
          <span className="row-chart-heading"><span className="row-chart-label">{colorOf && <i aria-hidden="true" style={{ background: color }} />}{d.label}{note ? <em>{note(d)}</em> : null}</span><strong>{format(d.value)}</strong>{share ? <b className="row-chart-share">{pct(d.value)}</b> : null}</span>
          <span className="row-chart-track">
            <span className="row-chart-track-inner">
              <span style={{ width: `${guideAt != null ? Math.min(at(d.value), guideAt) : at(d.value)}%`, background: color }} />
              {guideAt != null && at(d.value) > guideAt && <span className={active ? "alert-pulse" : undefined} style={{ width: `${at(d.value) - guideAt}%`, background: color }} />}
            </span>
            {guideAt != null && <span className="row-chart-guide" style={{ left: `${guideAt}%` }} aria-hidden="true" />}
          </span>
        </button>;
      })}
    </div>
  );
}


function donutSlice(c: number, R: number, r: number, a0: number, a1: number) {
  const p = (rad: number, a: number) => [
    c + rad * Math.cos(a),
    c + rad * Math.sin(a),
  ];
  const big = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = p(R, a0);
  const [x1, y1] = p(R, a1);
  const [x2, y2] = p(r, a1);
  const [x3, y3] = p(r, a0);
  return `M ${x0} ${y0} A ${R} ${R} 0 ${big} 1 ${x1} ${y1} L ${x2} ${y2} A ${r} ${r} 0 ${big} 0 ${x3} ${y3} Z`;
}

export function PieChart({
  data, tone = "var(--data)", colorOf, note, format = num, size = 112, selected, onSelect,
  legend = "side", outlined = false, shares = true,
}: {
  data: Datum[]; tone?: string; colorOf?: (d: Datum) => string; note?: (d: Datum) => string;
  /**
   * ХҮРЭЭ ӨНГӨӨР, ДҮҮРГЭЛТ ТУНГАЛАГ (хэрэглэгч 2026-11-13, хяналт шалгалтын
   * самбар): зүсэм бүр өөрийн өнгөөр 0.8px хүрээтэй (1.5 байсныг "urgun bagasga"), дүүргэлт нь тэр өнгөний
   * 22%. Тайлбарын дөрвөлжин мөн адил. Анхдагч (бүтэн дүүргэлт) хөндөгдөхгүй.
   */
  outlined?: boolean;
  /** Тайлбарын мөрд эзлэх хувь гарах эсэх (анхдагч — тийм). Хяналт шалгалтын
   *  самбарт (хэрэглэгч 2026-11-16) зөвхөн тоо — картын өндрийг хэмнэнэ */
  shares?: boolean;
  format?: (v: number) => string; size?: number; selected?: Selection;
  onSelect?: (key: string | null) => void;
  /**
   * Тайлбар ХААНА сууна.
   *
   * `"side"` — бөгжний хажууд, нэг багана (анхдагч).
   * `"below"` — бөгжний ДООР, хоёр багана. Ангилал олон (зургаагаас
   * дээш) үед хажуугийн багана нарийсаж нэр нь мөрөндөө буудаг, карт
   * нь ангиллынхаа тоогоор сунадаг тул доор нь хоёр багана болгоно.
   */
  legend?: "side" | "below";
}) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  if (!data.length || total <= 0) return <div className="chart-empty">Үзүүлэлт байхгүй</div>;
  const c = size / 2, R = c - 4, r = R * .72;
  const hue = (d: Datum) => colorOf ? colorOf(d) : tone;
  const opacity = (i: number) => outlined ? .22 : colorOf ? .88 : Math.max(.92 - i * .22, .24);
  const slices: { d: Datum; i: number; a0: number; a1: number }[] = [];
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    const a0 = sum / total * Math.PI * 2 - Math.PI / 2;
    sum += data[i].value;
    slices.push({ d: data[i], i, a0, a1: sum / total * Math.PI * 2 - Math.PI / 2 });
  }
  const single = data.filter((d) => d.value > 0).length === 1;
  const singleDatum = data.find((d) => d.value > 0)!;
  const text = format(total);
  return (
    <div className={cn("donut-chart", legend === "below" && "is-stacked")}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="donut-chart-ring" role="img" aria-label={`Нийт ${text}`}>
        <circle cx={c} cy={c} r={(R + r) / 2} fill="none" stroke="var(--paper-hi)" strokeWidth={R - r} />
        {single ? <g onClick={() => onSelect?.(clickValue(selected, singleDatum.key))} className={onSelect ? "cursor-pointer" : undefined} opacity={nothingPicked(selected) || picked(selected, singleDatum.key) ? 1 : outlined ? .3 : 1}>
          <circle cx={c} cy={c} r={(R + r) / 2} fill="none" stroke={hue(singleDatum)} strokeWidth={R - r} strokeOpacity={outlined ? .22 : nothingPicked(selected) || picked(selected, singleDatum.key) ? .88 : .15}><title>{`${singleDatum.label} · ${format(singleDatum.value)}`}</title></circle>
          {outlined && <><circle cx={c} cy={c} r={R} fill="none" stroke={hue(singleDatum)} strokeWidth={0.8} /><circle cx={c} cy={c} r={r} fill="none" stroke={hue(singleDatum)} strokeWidth={0.8} /></>}
        </g> : slices.filter(({ d }) => d.value > 0).map(({ d, i, a0, a1 }) => {
          const on = nothingPicked(selected) || picked(selected, d.key);
          return <path key={d.key} d={donutSlice(c, R, r, a0, a1)} fill={hue(d)} fillOpacity={on ? opacity(i) : outlined ? .06 : .12} stroke={outlined ? hue(d) : "var(--paper-2)"} strokeOpacity={outlined && !on ? .3 : 1} strokeWidth={outlined ? 0.8 : 2} strokeLinejoin="round" className={onSelect ? "cursor-pointer" : undefined} onClick={() => onSelect?.(clickValue(selected, d.key))}><title>{`${d.label} · ${format(d.value)}`}</title></path>;
        })}
        <text x={c} y={c - 6} textAnchor="middle" className="fill-ink-3" fontSize={Math.max(8, size * .08)}>НИЙТ</text>
        <text x={c} y={c + 14} textAnchor="middle" className="num fill-ink font-semibold" fontSize={Math.min(size * .18, (r * 2 - 8) / Math.max(text.length * .64, 1))}>{text}</text>
      </svg>
      <div className="donut-chart-legend">
        {data.map((d, i) => <button key={d.key} type="button" disabled={!onSelect} aria-pressed={onSelect ? picked(selected, d.key) : undefined} onClick={() => onSelect?.(clickValue(selected, d.key))} title={`${d.label} · ${format(d.value)}`} className={cn("donut-legend-item", picked(selected, d.key) && "is-selected", !note && !shares && "no-share")} style={{ opacity: nothingPicked(selected) || picked(selected, d.key) ? 1 : .35 }}>
          <span className="donut-legend-swatch" style={outlined ? { background: `color-mix(in srgb, ${hue(d)} 22%, transparent)`, boxShadow: `inset 0 0 0 1px ${hue(d)}` } : { background: hue(d), opacity: opacity(i) }} />
          <span className="donut-legend-label">{d.label}</span>
          <strong>{format(d.value)}</strong>
          {(note || shares) && <span className="donut-legend-note">{note ? note(d) : `${(d.value / total * 100).toFixed(1)}%`}</span>}
        </button>)}
      </div>
    </div>
  );
}


export type DatumGroup = {
  key: string;
  label: string;
  total: number;
  rows: Datum[];
  /** Бүлгийн хоёр дахь тэмдэглэл (жишээ нь дүүргийн дундаж PLI) — толгойд, нийт тооны ард */
  hint?: string;
  /** `hint`-ийн өнгө — эрэмбэтэй хэмжигдэхүүнд л */
  color?: string;
};

export function GroupedRowChart({
  groups,
  tone = "var(--data)",
  selected,
  onSelect,
  selectedGroup,
  onSelectGroup,
  defaultOpen = "all",
  storageKey,
  locationDetail = false,
}: {
  groups: DatumGroup[];
  tone?: string;
  selected?: Selection;
  onSelect?: (key: string | null) => void;
  selectedGroup?: Selection;
  onSelectGroup?: (key: string | null) => void;
  /** Эхлээд ямар бүлэг задарсан байх вэ (тоо — эхний N бүлэг) */
  defaultOpen?: "all" | "first" | "none" | number;
  /**
   * Өгвөл хураалтын төлөв `localStorage`-д үлдэж, хуудас дахин
   * ачаалахад сэргэнэ. Өгөхгүй бол зөвхөн санах ойд.
   */
  storageKey?: string;
  /** Дүүрэг → хороо: дүүрэг доторх хэмжээс, хувь, тогтмол гарчиг. */
  locationDetail?: boolean;
}) {
  /*
    Хураалтын төлөв: задарсан бүлгүүдийн НЭРИЙН олонлог. `null` нь
    "хэрэглэгч гар хүрээгүй" гэсэн үг — тэр үед `defaultOpen` шийднэ.

    Хоёр тусдаа төлөв (олонлог + "хүрсэн" туг) байсныг НЭГТГЭВ: хоёр
    товшилт нэг багцад орвол хоёр дахь нь хуучин утгыг уншиж, эхнийхийн
    үр дүн алдагддаг байлаа. Функц хэлбэрийн шинэчлэл үүнээс хамгаална.

    Хадгалсан утгыг `useState`-ийн эхлүүлэгчээр УНШИХГҮЙ: сайт статикаар
    экспортлогддог тул серверийн HTML үргэлж `defaultOpen`-той байх ба
    зөрвөл гидраци эвдэрнэ. `useStored` (useSyncExternalStore) нь
    гидрацийн үед серверийн зургийг өгөөд дараа нь хадгалсан утга руу
    шилжинэ. Товшилтын дараах утга нь `open`-д — `setItem` нь ижил таб
    дотор `storage` үйл явдал өдөөдөггүй тул давхарлаж барина.
  */
  const [open, setOpen] = React.useState<Set<string> | null>(null);

  /*
    ХӨВӨГЧ ТАЙЛБАР (хэрэглэгчийн хүсэлт, 2026-09-17: "hover панелийн
    дизайныг гоё болгоё"). Урьд нь хөтчийн `title` — саарал систем
    цонх. Одоо платформын хөвөгч тайлбартай ижил харагдац: дээд ирмэгт
    мөрийн өнгөний зураас, нэр, доор нь тоо / бүлэгт эзлэх хувь /
    тэмдэглэл гэсэн жижиг хүснэгт.
    ⚠ Байрлалыг React төлөвөөр БҮҮ бари — хулгана хөдлөх бүрд 111
    мөртэй жагсаалт дахин зурагдана. Хулганы байрлалыг шууд DOM-д
    бичнэ (`map/hover-tip.tsx`-тэй нэг зарчим); төлөвд зөвхөн АЛЬ мөр
    гэдгийг (мөр солигдоход л дахин зурагдана). `position: fixed` тул
    картын `overflow` таслахгүй; баруун, доод ирмэгээс халихгүй.
  */
  const [tip, setTip] = React.useState<{ g: DatumGroup; d: Datum } | null>(null);
  const tipRef = React.useRef<HTMLDivElement>(null);
  const placeTip = React.useCallback((x: number, y: number) => {
    const el = tipRef.current;
    if (!el) return;
    const w = el.offsetWidth || 220;
    const h = el.offsetHeight || 90;
    const left = x + 14 + w > window.innerWidth ? x - 14 - w : x + 14;
    const top = y + 14 + h > window.innerHeight ? y - 14 - h : y + 14;
    el.style.transform = `translate(${Math.max(4, left)}px, ${Math.max(4, top)}px)`;
  }, []);
  const stored = useStored(storageKey ?? "");

  const openByDefault = React.useCallback(
    (i: number) =>
      typeof defaultOpen === "number"
        ? i < defaultOpen
        : defaultOpen === "all" ? true : defaultOpen === "first" ? i === 0 : false,
    [defaultOpen],
  );

  /** Хадгалсан жагсаалт — эвдэрсэн утгыг чимээгүйхэн голно */
  const restored = React.useMemo(() => {
    if (!storageKey || stored == null) return null;
    try {
      const v: unknown = JSON.parse(stored);
      return Array.isArray(v) ? new Set(v.map(String)) : null;
    } catch {
      return null;
    }
  }, [storageKey, stored]);

  const current = open ?? restored;

  const isOpen = (key: string, i: number) =>
    current ? current.has(key) : openByDefault(i);

  function toggle(key: string) {
    setOpen((prev) => {
      const base = prev ?? restored;
      const next = new Set(
        base ?? groups.filter((_, i) => openByDefault(i)).map((g) => g.key),
      );
      if (next.has(key)) next.delete(key);
      else next.add(key);
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, JSON.stringify([...next]));
        } catch {}
      }
      return next;
    });
  }

  /* Зурвасыг БҮХ бүлгийн дээд утгаар хэмжинэ — бүлэг бүрийг өөрийнх нь
     дээд утгаар хэмжвэл өөр өөр масштабтай болж харьцуулах боломжгүй */
  const max = Math.max(...groups.flatMap((g) => g.rows.map((r) => r.value)), 1);

  if (groups.length === 0) {
    return (
      <div className="py-5 text-center text-[12px] text-ink-3">
        Үзүүлэлт байхгүй
      </div>
    );
  }

  return (
    <div className={locationDetail ? "space-y-1" : "space-y-3"}>
      {tip && (
        <div
          ref={tipRef}
          className="tip-in pointer-events-none fixed top-0 left-0 z-50 w-[220px] overflow-hidden rounded-xs border border-line-2 bg-paper/95 backdrop-blur-md"
        >
          <div className="h-[2px] w-full" style={{ background: tip.d.color ?? "var(--data)" }} />
          <div className="px-2.5 py-2">
            <div className="flex items-center gap-1.5">
              <span className="size-2 shrink-0 rounded-full" style={{ background: tip.d.color ?? "var(--data)" }} />
              <span className="truncate text-[12px] font-medium text-ink">{tip.d.label}</span>
            </div>
            <div className="mt-1.5 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[11px]">
              <span className="text-ink-3">{tip.g.label}</span>
              <span className="num text-right text-ink-2">{num(tip.g.total)}</span>
              <span className="text-ink-3">Тоо</span>
              <span className="num text-right font-medium text-ink">{num(tip.d.value)}</span>
              <span className="text-ink-3">Бүлэгт эзлэх хувь</span>
              <span className="num text-right text-ink-2">{tip.g.total > 0 ? ((tip.d.value / tip.g.total) * 100).toFixed(1) : "0.0"}%</span>
              {tip.d.hint && (
                <>
                  <span className="text-ink-3">{tip.d.hint.replace(/\s[\d.,]+$/, "")}</span>
                  <span className="num text-right font-medium" style={{ color: tip.d.color ?? "var(--ink)" }}>{tip.d.hint.replace(/^.*?\s(?=[\d.,]+$)/, "")}</span>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {groups.map((g, i) => {
        const shown = isOpen(g.key, i);
        const rowMax = locationDetail ? Math.max(...g.rows.map((r) => r.value), 1) : max;
        /* Бүлгийн зурвас — бүх бүлгийн нийлбэрт эзлэх хувь (бүсийн зурвастай нэг хэмжүүр) */
        const grand = groups.reduce((s, x) => s + x.total, 0) || 1;
        return (
          <div key={g.key}>
            {/*
            Гарчгийн мөр ХОЁР үйлдэлтэй: сум нь задлах/хураах, нэр нь
            шүүх. Нэг товч дээр хоёуланг нь ачаалбал "би шүүх гэсэн юм,
            яагаад хураачихав" гэсэн эргэлзээ төрнө.
          */}
            <div className={cn("mb-1.5 flex flex-wrap items-center gap-1.5 border-b border-line pb-1", locationDetail && "sticky top-0 z-10 rounded-md border bg-paper-2 px-1.5 py-1.5 shadow-sm", locationDetail && g.label === "Тодорхойгүй" && "text-ink-3")}>
              <button
                type="button"
                onClick={() => toggle(g.key)}
                aria-expanded={shown}
                aria-label={`${g.label}: ${shown ? "Хураах" : "Задлах"}`}
                className="shrink-0 rounded p-1 text-ink-3 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-(--data)"
              >
                <ChevronDown
                  size={12}
                  strokeWidth={2}
                  className={cn("transition-transform", !shown && "-rotate-90")}
                />
              </button>
              <button
                type="button"
                disabled={!onSelectGroup}
                aria-pressed={onSelectGroup ? picked(selectedGroup, g.key) : undefined}
                onClick={() =>
                  onSelectGroup?.(clickValue(selectedGroup, g.key))
                }
                className={cn(
                  "flex min-w-0 flex-1 items-baseline gap-2 text-left",
                  "rounded focus-visible:outline-2 focus-visible:outline-(--data)",
                  onSelectGroup && "cursor-pointer",
                )}
              >
                <span
                  className={cn(
                    locationDetail ? "min-w-0 flex-1 text-[12px] font-medium leading-snug transition-colors" : "eyebrow min-w-0 flex-1 truncate transition-colors",
                    picked(selectedGroup, g.key) && "text-data",
                  )}
                >
                  {g.label}
                  {locationDetail && <span className="ml-1.5 whitespace-nowrap text-[10px] font-normal text-ink-3">· {g.rows.length} хороо</span>}
                </span>
                <span className="num shrink-0 text-[11.5px] text-ink-2">
                  {num(g.total)}
                </span>
                {g.hint && (
                  <span
                    className="num shrink-0 text-[10.5px] font-medium"
                    style={g.color ? { color: g.color } : undefined}
                  >
                    {g.hint}
                  </span>
                )}
              </button>
              {/* Дүүргийн зурвас — нэрийн доор, бүсийн зурвастай ижил
                  хэлбэр: урт нь нийтэд эзлэх хувь, өнгө нь дундаж PLI
                  (хэрэглэгчийн хүсэлт, 2026-09-17) */}
              {locationDetail && g.color && (
                /* Зүүн ирмэг нь дүүргийн НЭРТЭЙ нэг шугамд: сумны товч (12px
                   икон + 4px×2 зай) ба 6px завсрыг алгасна */
                <span className="mt-0.5 block basis-full pl-[26px]">
                  <span className="block h-1.5 overflow-hidden rounded-full bg-paper-hi">
                    <span
                      className="block h-full rounded-full transition-[width]"
                      style={{ width: `${(g.total / grand) * 100}%`, background: g.color }}
                    />
                  </span>
                </span>
              )}
            </div>

            <div className={cn(locationDetail ? "space-y-0 pl-2" : "space-y-1 pl-2", locationDetail && "ml-3 border-l border-line pl-3", !shown && "hidden")}>
              {g.rows.map((d) => {
                const on = nothingPicked(selected) || picked(selected, d.key);
                const share = g.total > 0 ? (d.value / g.total * 100).toFixed(1) : "0.0";
                return (
                  <button
                    key={d.key}
                    type="button"
                    disabled={locationDetail && !onSelect}
                    aria-pressed={onSelect ? picked(selected, d.key) : undefined}
                    onMouseEnter={locationDetail ? () => setTip({ g, d }) : undefined}
                    onMouseMove={locationDetail ? (e) => placeTip(e.clientX, e.clientY) : undefined}
                    onMouseLeave={locationDetail ? () => setTip(null) : undefined}
                    onClick={() => onSelect?.(clickValue(selected, d.key))}
                    className={cn("group block w-full text-left", locationDetail && "rounded-md px-1 py-1 focus-visible:outline-2 focus-visible:outline-(--data)", locationDetail && onSelect && "cursor-pointer hover:bg-paper-hi", locationDetail && picked(selected, d.key) && "bg-paper-hi ring-1 ring-(--data)")}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className={cn(
                          locationDetail ? "min-w-0 truncate text-[11px] transition-colors" : "min-w-0 truncate text-[12px] transition-colors",
                          picked(selected, d.key)
                            ? "font-medium text-ink"
                            : "text-ink-2",
                          !on && "opacity-40",
                        )}
                      >
                        {d.label}
                      </span>
                      <span
                        className={cn(
                          "num shrink-0 text-[11.5px] transition-colors",
                          picked(selected, d.key) ? "text-ink" : "text-ink-3",
                          !on && "opacity-40",
                        )}
                      >
                        {num(d.value)}
                        {locationDetail && <span className="ml-2 inline-block min-w-10 text-right text-[10px] text-ink-3">{d.hint ?? `${share}%`}</span>}
                      </span>
                    </div>
                    <div className={cn("w-full overflow-hidden rounded-full bg-paper-hi", locationDetail ? "mt-1 h-1" : "mt-2 h-[6px]")}>
                      <div
                        className="h-full transition-[width,opacity]"
                        style={{
                          width: `${(d.value / rowMax) * 100}%`,
                          background: d.color ?? tone,
                          opacity: on ? 1 : 0.3,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* --------------------------------------------------------------------------
   Ангиллын диаграм — хэлбэрээ ӨӨРӨӨ сонгоно.

   Цөөн ангилалтай үед харьцаа нь гол утга (бөгж), олон болоход харьцаа
   уншигдахаа больж эрэмбэ нь чухал болно (мөрөн диаграм). Дата өсөхөд
   гараар сольж явахгүйн тулд хилийг энд нэг л газар барина.
   -------------------------------------------------------------------------- */


/* --------------------------------------------------------------------------
   Хоёр үзүүрт муж сонгогч (range slider).
   Нэр нь түүхэн шалтгаанаар `YearRange` — сар зэрэг бусад дараалалтай
   хэмжигдэхүүнд ч хэрэглэнэ (`unit`, `format`-оор нэршлийг нь солино).
   -------------------------------------------------------------------------- */

export function YearRange({
  min,
  max,
  value,
  onChange,
  unit = "жил",
  whole: wholeLabel = "бүх хугацаа",
  format = String,
}: {
  min: number;
  max: number;
  value: [number, number];
  onChange: (v: [number, number]) => void;
  /** Сонгосон мужийн уртыг нэрлэх нэгж: "3 жил", "5 сар" */
  unit?: string;
  /** Бүтэн муж сонгогдсон үеийн бичиг */
  whole?: string;
  /** Үзүүрийн шошгыг харуулах хэлбэр */
  format?: (v: number) => string;
}) {
  const [lo, hi] = value;
  const span = Math.max(max - min, 1);
  const years = Array.from({ length: span + 1 }, (_, i) => min + i);
  const whole = lo === min && hi === max;

  return (
    <div>
      {/* Одоогийн муж — хоёр үзүүрт нь ил тоо */}
      <div className="mb-2 flex items-center gap-2">
        <span className="num rounded-xs border border-line-2 bg-paper px-1.5 py-[3px] text-[12px] font-medium text-ink">
          {format(lo)}
        </span>
        <span className="h-px flex-1 bg-line" />
        <span className="shrink-0 text-[11px] text-ink-3">
          {whole ? wholeLabel : `${hi - lo + 1} ${unit}`}
        </span>
        <span className="h-px flex-1 bg-line" />
        <span className="num rounded-xs border border-line-2 bg-paper px-1.5 py-[3px] text-[12px] font-medium text-ink">
          {format(hi)}
        </span>
      </div>

      <div className="relative h-4">
        <div className="absolute top-1/2 right-0 left-0 h-[3px] -translate-y-1/2 rounded-[1px] bg-paper-hi" />
        <div
          className="absolute top-1/2 h-[3px] -translate-y-1/2 rounded-[1px] bg-data"
          style={{
            left: `${((lo - min) / span) * 100}%`,
            right: `${((max - hi) / span) * 100}%`,
          }}
        />
        <input
          type="range"
          min={min}
          max={max}
          value={lo}
          onChange={(e) => onChange([Math.min(+e.target.value, hi), hi])}
          aria-label="Мужийн эхлэл"
          className="range-thumb absolute inset-0 w-full"
        />
        <input
          type="range"
          min={min}
          max={max}
          value={hi}
          onChange={(e) => onChange([lo, Math.max(+e.target.value, lo)])}
          aria-label="Мужийн төгсгөл"
          className="range-thumb absolute inset-0 w-full"
        />
      </div>

      {/* Жил бүрийн зураас — бариул хаана байгааг ойлгоход тусална */}
      <div className="mt-0.5 flex justify-between px-[5px]" aria-hidden>
        {years.map((y) => (
          <span
            key={y}
            className="h-1 w-px"
            style={{
              background: y >= lo && y <= hi ? "var(--data)" : "var(--line-2)",
              opacity: y >= lo && y <= hi ? 0.8 : 1,
            }}
          />
        ))}
      </div>
    </div>
  );
}
