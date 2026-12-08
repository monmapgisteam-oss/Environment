"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  Building2,
  CalendarClock,
  CalendarRange,
  Loader2,
  MapPin,
  Mountain,
  MousePointerClick,
  Pickaxe,
  Ruler,
} from "lucide-react";
import { AreaChart, RowChart, YearRange, type Datum } from "@/components/charts";
import { BasemapGallery } from "@/components/map/basemap-gallery";
import { MapTip, MapTipRow, useMapTip } from "@/components/map/hover-tip";
import { FilterBar, FilterMenu, PickList } from "@/components/wells/filter-bar";
import { Columns } from "@/components/ui/resizable-columns";
import {
  defaultBasemap,
  type Basemap,
  type Extent,
  
  type MapPoints,
} from "@/components/wells/map";
import { Bounds } from "@/lib/extent";
import { CMCS_STYLES, cmcsKind } from "@/lib/cmcs-symbols";
import { CmcsLegend } from "@/components/map/cmcs-legend";
import {
  fetchLicenses,
  termOf,
  TERMS,
  type License,
  type LicenseData,
} from "@/lib/licenses";
import { cn, num } from "@/lib/utils";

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

const NO_POINTS: MapPoints = { oid: [], lon: [], lat: [] };
const NO_INDEX = new Uint32Array(0);

/**
 * Тусгай зөвшөөрлийн самбар.
 *
 * Бусад самбар "хаана, хэр их" гэж асуудаг бол энэ нь ХЭЗЭЭ гэж
 * асууна: зөвшөөрөл бүр дуусах хугацаатай. Тиймээс төв диаграм нь
 * дуусах жилийн ЦУВАА бөгөөд шүүлтүүрийн эхэнд хугацааны төлөв
 * (дууссан / удахгүй дуусах / хүчинтэй) байрлана.
 */
export function LicensesDashboard() {
  const [data, setData] = React.useState<LicenseData | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const [term, setTerm] = React.useState<string | null>(null);
  const [mineral, setMineral] = React.useState<string | null>(null);
  const [district, setDistrict] = React.useState<string | null>(null);
  /*
    Жагсаалтын ХАЙЛТ (хэрэглэгч 2026-11-02: "Зөвшөөрлийн жагсаалт — хайх хэсэг
    нэм"): эзэмшигч, дугаар, ашигт малтмал, дүүрэг, хорооны бичвэрээс. Бусад
    шүүлттэй НЭГ шугамд (`keep`) — жагсаалт, зураг, үзүүлэлт, диаграм бүгд
    дагана; идэвхтэй шүүлтийн тоонд орж, "Цэвэрлэх" цуцална.
  */
  const [query, setQuery] = React.useState("");
  /*
    Дуусах хугацааны МУЖ. "Аль нэг он" гэсэн тусдаа шүүлтүүр БАЙХГҮЙ —
    диаграм дээр он товшиход энэ муж [он, он] болж хумигдана. Хоёр
    тусдаа хугацааны шүүлтүүр байвал хоорондоо зөрчилдөнө.
  */
  const [range, setRange] = React.useState<[number, number] | null>(null);
  const [picked, setPicked] = React.useState<number | null>(null);
  const [hover, setHover] = React.useState<number | null>(null);
  /** Хулгана дагасан хөвөгч тайлбар — байрлалыг өөрөө удирдана */
  const tip = useMapTip();

  const [basemap, setBasemap] = React.useState<Basemap>(defaultBasemap);

  /*
    Одоогийн оныг НЭГ УДАА барина. Зурагдалт бүрд `new Date()` дуудвал
    сервер ба хөтөч дээр өөр утга гарч, гидраци зөрөх эрсдэлтэй.
  */
  const [now] = React.useState(() => new Date().getFullYear());

  React.useEffect(() => {
    let alive = true;
    fetchLicenses()
      .then((d) => {
        if (!alive) return;
        setData(d);
        const ys = d.rows.map((l) => l.expires).filter((y): y is number => y != null);
        if (ys.length) setRange([Math.min(...ys), Math.max(...ys)]);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  const rows = data?.rows;

  const q = query.trim().toLowerCase();
  const keep = React.useCallback(
    (l: License, skip?: "term" | "mineral" | "district" | "expiry") => {
      if (q && !`${l.holder} ${l.code} ${l.mineral} ${l.district} ${l.khoroo}`.toLowerCase().includes(q))
        return false;
      if (skip !== "term" && term && termOf(l.expires, now) !== term) return false;
      /* Дуусах он бөглөгдөөгүй бичлэг нь муж хумигдсан үед хасагдана —
         "энэ хооронд дуусна" гэдэгт хамаарах эсэх нь тодорхойгүй */
      if (
        skip !== "expiry" &&
        range &&
        (l.expires == null || l.expires < range[0] || l.expires > range[1])
      )
        return false;
      if (skip !== "mineral" && mineral && l.mineral !== mineral) return false;
      if (skip !== "district" && district && l.district !== district) return false;
      return true;
    },
    [q, term, mineral, district, range, now],
  );

  const shown = React.useMemo(() => (rows ?? []).filter((l) => keep(l)), [rows, keep]);

  /*
    Сонгосон зөвшөөрөл нь диаграм, үзүүлэлт, ЖАГСААЛТЫН шүүлт (хөндлөн
    шүүлт хоёр тийш; жагсаалт хэрэглэгч 2026-10-22: "зөвшөөрлийн жагсаалт
    шүүгдэхгүй юм уу"). Бусад шүүлтэд тохирохгүй бол сонголт ДАМ
    цуцлагдана. Газрын зураг сонголтоор хумигдахгүй — өөр зөвшөөрөл сонгох
    зам; жагсаалтын мөрийг дахин дарахад сонголт цуцлагдана.
  */
  const sel = React.useMemo(
    () => (picked != null && shown.some((l) => l.oid === picked) ? picked : null),
    [shown, picked],
  );

  /** Жагсаалт — сонгосон зөвшөөрөл байвал зөвхөн тэр */
  const listed = React.useMemo(
    () => (sel == null ? shown : shown.filter((l) => l.oid === sel)),
    [shown, sel],
  );

  /** Диаграм, үзүүлэлтийн шүүлт — сонгосон зөвшөөрөлтэй хамт */
  const keepSel = React.useCallback(
    (l: License, skip?: "term" | "mineral" | "district" | "expiry") =>
      keep(l, skip) && (sel == null || l.oid === sel),
    [keep, sel],
  );

  /** Датаны хамрах хугацаа — шүүлтүүрийн хязгаар, "бүх хугацаа"-ны жишиг */
  const span = React.useMemo<[number, number] | null>(() => {
    const ys = (rows ?? []).map((l) => l.expires).filter((y): y is number => y != null);
    if (!ys.length) return null;
    return [Math.min(...ys), Math.max(...ys)];
  }, [rows]);

  /** Муж нь бүх хугацааг хамарч байвал шүүлт хийгээгүйтэй адил */
  const wholeRange =
    !span || !range || (range[0] === span[0] && range[1] === span[1]);

  /*
    Талбайн хүрээ, дээр нь зөвшөөрлийн ДУГААР шошго болж бичигдэнэ
    (`properties.t`). Эзэмшигчийн нэр биш дугаарыг сонгосон нь: нэр нь
    урт, талбай нь жижиг тул хүрээнээсээ давж гарна.
  */
  const shapes = React.useMemo<GeoJSON.FeatureCollection>(() => {
    if (!data) return { type: "FeatureCollection", features: [] };
    const code = new Map(data.rows.map((l) => [l.oid, l.code]));
    const on = new Set(shown.map((l) => l.oid));
    return {
      type: "FeatureCollection",
      features: data.shapes.features
        .filter((f) => on.has(Number(f.id)))
        .map((f) => ({
          ...f,
          /* CMCS-ийн тэмдэг: нийслэлийн (MV-11000xxx) ба улсын зөвшөөрөл ({@link cmcsKind}) */
          properties: { oid: Number(f.id), c: cmcsKind(code.get(Number(f.id))), t: code.get(Number(f.id)) ?? "" },
        })),
    };
  }, [data, shown]);

  const legendCodes = React.useMemo(() => (data ? data.rows.map((l) => l.code) : []), [data]);

  /* ---------------- Задаргаа ---------------- */
  const byTerm = React.useMemo<Datum[]>(() => {
    const m = new Map<string, number>();
    for (const l of rows ?? []) {
      if (!keep(l, "term")) continue;
      const t = termOf(l.expires, now);
      m.set(t, (m.get(t) ?? 0) + 1);
    }
    return TERMS.filter((t) => m.has(t.id)).map((t) => ({
      key: t.id,
      label: t.label,
      value: m.get(t.id) ?? 0,
    }));
  }, [rows, keep, now]);

  const byMineral = React.useMemo<Datum[]>(() => {
    const m = new Map<string, number>();
    for (const l of rows ?? []) {
      if (!keepSel(l, "mineral")) continue;
      m.set(l.mineral, (m.get(l.mineral) ?? 0) + 1);
    }
    return [...m]
      .map(([k, v]) => ({ key: k, label: k, value: v }))
      .sort((a, b) => b.value - a.value);
  }, [rows, keepSel]);

  /* Шүүлтүүрийн цэс сонголтоор хумигдахгүй — шүүгдээгүй жагсаалтаас */
  const mineralMenu = React.useMemo<Datum[]>(() => {
    const m = new Map<string, number>();
    for (const l of rows ?? []) {
      if (!keep(l, "mineral")) continue;
      m.set(l.mineral, (m.get(l.mineral) ?? 0) + 1);
    }
    return [...m]
      .map(([k, v]) => ({ key: k, label: k, value: v }))
      .sort((a, b) => b.value - a.value);
  }, [rows, keep]);

  const byDistrict = React.useMemo<Datum[]>(() => {
    const m = new Map<string, number>();
    for (const l of rows ?? []) {
      if (!keep(l, "district")) continue;
      m.set(l.district, (m.get(l.district) ?? 0) + 1);
    }
    return [...m]
      .map(([k, v]) => ({ key: k, label: k, value: v }))
      .sort((a, b) => b.value - a.value);
  }, [rows, keep]);

  /*
    Дуусах жилийн цуваа. Он БҮРИЙГ гаргана — байхгүй жилийг алгасвал
    "2033-аас 2035" хоёрын хооронд завсар байгаа нь харагдахгүй болно.
  */
  const byExpiry = React.useMemo<Datum[]>(() => {
    /* Диаграм ӨӨРИЙНХӨӨ шүүлтийг алгасна — эс тэгвээс нэг он сонгомогц
       бусад багана алга болж, харьцуулах юм үлдэхгүй */
    /* Тэнхлэг нь сонголтоос ҮЛ ХАМААРНА — ганц зөвшөөрөл сонгоход цуваа
       нэг цэг болж "Үзүүлэлт байхгүй" гэж гардаг байв */
    const axis = (rows ?? [])
      .filter((l) => keep(l, "expiry"))
      .map((l) => l.expires)
      .filter((y): y is number => y != null);
    if (!axis.length) return [];
    const lo = Math.min(...axis);
    const hi = Math.max(...axis);
    const c = new Map<number, number>();
    for (const l of rows ?? []) {
      if (l.expires == null || !keepSel(l, "expiry")) continue;
      c.set(l.expires, (c.get(l.expires) ?? 0) + 1);
    }
    const out: Datum[] = [];
    for (let y = lo; y <= hi; y++) {
      out.push({ key: String(y), label: String(y), value: c.get(y) ?? 0 });
    }
    return out;
  }, [rows, keep, keepSel]);

  const stats = React.useMemo(() => {
    const own = sel == null ? shown : shown.filter((l) => l.oid === sel);
    const ha = own.reduce((s, l) => s + l.ha, 0);
    const soon = own.filter((l) => termOf(l.expires, now) === "soon").length;
    return {
      n: own.length,
      ha,
      holders: new Set(own.map((l) => l.holder)).size,
      soon,
    };
  }, [shown, sel, now]);

  /* ---------------- Сонголтын хүрээ (zoom action) ----------------
     Сонгосон зөвшөөрөл рүү, эс бөгөөс шүүлтүүрт таарсан бүх талбай руу
     ойртоно. Шүүлтүүр цуцлагдвал `null` — зураг анхны байрлалдаа буцна. */
  const focus = React.useMemo<Extent | null>(() => {
    if (!data) return null;
    /* Хугацааны муж ч шүүлт — хумигдвал зураг дагаж ойртоно */
    if (sel == null && !term && wholeRange && !mineral && !district) return null;
    const on = sel != null ? new Set([sel]) : new Set(shown.map((l) => l.oid));
    const b = new Bounds();
    for (const f of data.shapes.features) {
      if (on.has(Number(f.id))) b.addGeometry(f.geometry);
    }
    return b.get(0.002);
  }, [data, shown, sel, term, wholeRange, mineral, district]);

  /** Хулгана дээр очсон зөвшөөрөл — газрын зурагнаас */
  const hovered = React.useMemo(
    () => (tip.oid == null ? null : (rows?.find((l) => l.oid === tip.oid) ?? null)),
    [rows, tip.oid],
  );

  /* Тогтмол самбар: товшсон, эсвэл ЖАГСААЛТЫН мөр дээр очсон зөвшөөрөл */
  const active = React.useMemo(() => {
    const id = hover ?? sel;
    return id == null ? null : (rows?.find((l) => l.oid === id) ?? null);
  }, [rows, hover, sel]);

  function clearRange() {
    setRange(span);
  }

  function reset() {
    setTerm(null);
    setRange(span);
    setMineral(null);
    setDistrict(null);
    setPicked(null);
    setQuery("");
  }

  if (error || !data) {
    return (
      <div className="flex h-full items-center justify-center rounded-xs border border-line bg-paper-2">
        {error ? (
          <div className="text-center">
            <p className="text-[14px] font-medium">Эх сурвалжийн мэдээллийг татаж чадсангүй</p>
            <p className="num mt-2 text-[12px] text-ink-3">{error}</p>
          </div>
        ) : (
          <span className="flex items-center gap-2 text-[13.5px] text-ink-3">
            <Loader2 size={14} className="animate-spin" />
            Тусгай зөвшөөрлийн жагсаалт татаж байна…
          </span>
        )}
      </div>
    );
  }

  const activeCount =
    (term ? 1 : 0) +
    (wholeRange ? 0 : 1) +
    (mineral ? 1 : 0) +
    (district ? 1 : 0) +
    (q ? 1 : 0) +
    (sel != null ? 1 : 0);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <FilterBar
        title="АШИГТ МАЛТМАЛЫН ТУСГАЙ ЗӨВШӨӨРӨЛ"
        activeCount={activeCount}
        onReset={reset}
      >
        {/*
          Хугацаа — хоёр үзүүрт муж, ДУУСАХ оноор. "Дуусах жилээр"
          диаграм дээр товшихад энэ муж [он, он] болж хумигдана.

          Доорх "Төлөв" нь өөр зүйл: муж нь ХЭЗЭЭ дуусахыг, төлөв нь
          ӨНӨӨДРИЙН байдлаар дууссан эсэхийг шүүнэ. Урьд нь хоёулаа
          "Хугацаа" гэж нэрлэгдэх байсан тул төлөвийг нэрлэж тодруулав.
        */}
        <FilterMenu
          label="Хугацаа"
          icon={CalendarRange}
          value={wholeRange || !range ? null : `${range[0]}–${range[1]}`}
          active={!wholeRange}
          onClear={clearRange}
          width={252}
        >
          {span && range ? (
            <YearRange min={span[0]} max={span[1]} value={range} onChange={setRange} />
          ) : null}
        </FilterMenu>

        <FilterMenu
          label="Төлөв"
          icon={CalendarClock}
          value={term ? TERMS.find((t) => t.id === term)?.label : null}
          active={Boolean(term)}
          onClear={() => setTerm(null)}
          width={220}
        >
          <PickList items={byTerm} selected={term} onPick={setTerm} />
        </FilterMenu>

        <FilterMenu
          label="Ашигт малтмал"
          icon={Mountain}
          value={mineral}
          active={Boolean(mineral)}
          onClear={() => setMineral(null)}
          width={230}
        >
          <PickList items={mineralMenu} selected={mineral} onPick={setMineral} />
        </FilterMenu>

        <FilterMenu
          label="Дүүрэг"
          icon={Building2}
          value={district}
          active={Boolean(district)}
          onClear={() => setDistrict(null)}
          width={220}
        >
          <PickList items={byDistrict} selected={district} onPick={setDistrict} />
        </FilterMenu>
      </FilterBar>

      {/*
        Индикаторын зурвас ба мөрийн тайлбар нь ДЭЛГЭЦИЙН БҮТЭН ӨРГӨНД,
        доторх бүх карт нэг мөрөнд эгнэнэ. Хоёр баганын сүлжээ байхаа
        больсон: диаграмууд индикаторын зэрэгцээ бус, газрын зурагтайгаа
        нэг өндөрт эхлэх ёстой.
      */}
      <div className="flex min-h-0 flex-1 flex-col gap-2.5">
        {/*
          Нэг МӨР, гурван хэсэг: зүүнд зөвшөөрлийн жагсаалт, дунд газрын
          зураг (уян), баруунд индикатор ба задаргаа. Жагсаалтын мөр бүр
          зурган дээрх талбайтайгаа hover/товшилтоор хосолдог тул хажууд
          нь байх нь ойлгомжтой. xl-ээс доош унавал мөр нь багана болно.
        */}
        <Columns layout="flex" id="licenses" left={300} right={360} className="min-h-0 flex-1">
          <Card className="min-h-[120px] flex-1 xl:w-(--col-l) xl:flex-none">
            {/* Хугацаагаар нь эрэмбэлсэн — эхэнд нь хамгийн түрүүнд дуусах нь */}
            <Head title="Зөвшөөрлийн жагсаалт">
              <span className="num text-[11.5px] text-ink-3">{num(listed.length)}</span>
            </Head>
            <div className="shrink-0 border-b border-line p-2">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Эзэмшигч, дугаар, ашигт малтмалаар хайх…"
                aria-label="Зөвшөөрлийн жагсаалтаас хайх"
                className="h-7 w-full rounded-xs border border-line bg-paper px-2 text-[12px] text-ink outline-none placeholder:text-ink-3 focus:border-line-2"
              />
            </div>
            <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
              {listed.map((l) => (
                <button
                  key={l.oid}
                  onClick={() => setPicked(sel === l.oid ? null : l.oid)}
                  onMouseEnter={() => setHover(l.oid)}
                  onMouseLeave={() => setHover(null)}
                  className={cn(
                    "block w-full px-3 py-2 text-left transition-colors hover:bg-paper-hi",
                    sel === l.oid && "bg-paper-hi",
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate text-[12px] text-ink">{l.holder}</span>
                    <span className="num shrink-0 text-[11.5px] text-ink-2">
                      {l.expires ?? "—"}
                    </span>
                  </div>
                  <div className="num mt-1 flex items-center gap-1.5 text-[10.5px] text-ink-3">
                    <span>{l.code}</span>
                    <span aria-hidden>·</span>
                    <span>{l.ha} га</span>
                    <span aria-hidden>·</span>
                    <span className="truncate">{l.mineral}</span>
                  </div>
                </button>
              ))}
              {shown.length === 0 ? (
                <div className="py-5 text-center text-[12px] text-ink-3">
                  Шүүлтүүрт тохирох тусгай зөвшөөрөл байхгүй байна
                </div>
              ) : null}
            </div>
          </Card>

          <div className="flex min-h-0 flex-1 flex-col gap-2.5">
            {/* Индикатор ЗӨВХӨН газрын зургийн дээр — хажуугийн баганад ч, бүтэн өргөнөөр ч биш (хэрэглэгчийн шийдвэр, 2026-09-17) */}
            <Card className="shrink-0">
              <div className="grid grid-cols-2 divide-x divide-y divide-line sm:grid-cols-[repeat(4,minmax(max-content,1fr))] sm:divide-y-0">
                <Stat icon={Pickaxe} label="Зөвшөөрөл" value={num(stats.n)} />
                <Stat icon={Building2} label="Эзэмшигч" value={num(stats.holders)} />
                <Stat
                  icon={Ruler}
                  label="Нийт талбай, га"
                  value={num(Math.round(stats.ha))}
                />
                {/* Удахгүй дуусах нь энэ бүртгэлийн үйлдэл шаардах цорын ганц тоо */}
                <Stat
                  icon={CalendarClock}
                  label={`${now}–${now + 5} онд дуусах`}
                  value={num(stats.soon)}
                />
              </div>
            </Card>

            <Card className="relative min-h-[280px] flex-1 overflow-hidden">
              <div className="relative h-full w-full">
                <PointMap
                  points={NO_POINTS}
                  visible={NO_INDEX}
                  shapes={{ data: shapes, selected: sel, labelZoom: 11, edge: "hair", styles: CMCS_STYLES }}
                  basemap={basemap}
                  onSelect={(oid) => setPicked(sel === oid ? null : oid)}
                  onHover={tip.onHover}
                  focus={focus}
                  cluster={false}
                />
                <BasemapGallery value={basemap} onChange={setBasemap} />
                {/* Зүүн доод буланд, масштабын дээр — зурагтай ижил CMCS-ийн тэмдэг */}
                <CmcsLegend codes={legendCodes} />
            
                {/*
                  ХӨВӨГЧ ТАЙЛБАР. Энэ самбарын гол асуулт нь "хаана" биш
                  ХЭЗЭЭ тул хугацаа нь тайлбарын дээд мөрөнд, кодын хажууд
                  гарна.
                */}
                {hovered ? (
                  <MapTip state={tip} width={238}>
                    <div className="flex items-baseline justify-between gap-2 px-2.5 pt-2 pb-1">
                      <span className="num text-[11px] leading-none font-medium text-data">
                        {hovered.code}
                      </span>
                      <span className="num text-[11px] leading-none text-ink-3">
                        {hovered.granted ?? "—"} → {hovered.expires ?? "—"}
                      </span>
                    </div>
                    <div className="px-2.5 pb-2 text-[12.5px] leading-snug font-medium text-ink">
                      {hovered.holder}
                    </div>
            
                    <div className="space-y-1.5 border-t border-line px-2.5 py-2">
                      <MapTipRow icon={Mountain} text={hovered.mineral} />
                      <MapTipRow icon={Ruler} num text={`${hovered.ha} га`} />
                      <MapTipRow
                        icon={MapPin}
                        text={`${hovered.district} ${hovered.khoroo}`}
                      />
                    </div>
            
                    <div className="flex items-center justify-end border-t border-line px-2.5 py-1.5">
                      <MousePointerClick size={11} className="shrink-0 text-ink-3" />
                    </div>
                  </MapTip>
                ) : null}
            
                {active ? (
                  <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 max-w-[270px] rounded-xs border border-line bg-paper/92 px-2.5 py-2 backdrop-blur-md">
                    <div className="eyebrow mb-1.5">{active.code}</div>
                    <div className="text-[12.5px] leading-snug text-ink">{active.holder}</div>
                    <div className="num mt-1 text-[11.5px] text-ink-2">
                      {active.ha} га · {active.mineral}
                    </div>
                    <div className="num mt-1 text-[10.5px] text-ink-3">
                      {active.granted ?? "—"} → {active.expires ?? "—"} ·{" "}
                      {active.district} {active.khoroo}
                    </div>
                  </div>
                ) : null}
              </div>
            </Card>
          </div>

          {/* ---- БАРУУН: индикатор + задаргаа ---- */}
          <div className="flex min-h-0 flex-col gap-2.5 xl:w-(--col-r) xl:shrink-0">

            {/* Энэ самбарын гол диаграм — хэзээ дуусах вэ */}
            <Card className="shrink-0">
              <Head title="Дуусах жилээр" />
              <div className="p-3">
                {/* Шошгыг таслахгүй: налуу байрлал нь бүтэн онд зай гаргана */}
                <AreaChart
                  data={byExpiry}
                  height={100}
                  unit="зөвшөөрөл"
                  /* Ганц он сонгогдсон үед л тэр цэг тодорно — өргөн муж
                     дээр аль нэгийг онцолвол худал дохио болно */
                  selected={range && range[0] === range[1] ? String(range[0]) : null}
                  /* Бичлэггүй он (цуваанд тэг утгаар харагддаг) дээр
                     товшвол сонголт болгохгүй, мужийг сэргээнэ */
                  onSelect={(k) => {
                    const y = Number(k);
                    if (k && byExpiry.some((d) => d.key === k && d.value > 0)) {
                      setRange([y, y]);
                    } else {
                      setRange(span);
                    }
                  }}
                />
              </div>
            </Card>

            {/* Мөрийн СҮҮЛД нь уян карт — дээрх нь тогтмол өндөртэй */}
            <Card className="min-h-0 flex-1">
              <Head title="Ашигт малтмалаар" />
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                <RowChart data={byMineral} selected={mineral} onSelect={setMineral} />
              </div>
            </Card>
          </div>
        </Columns>

        <p className="shrink-0 px-0.5 text-[10.5px] leading-none text-ink-3">
          Суурь зураг: Esri · Дата: ArcGIS · {num(data.rows.length)} зөвшөөрөл ·
          хугацааг {now} оноор тооцов
        </p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col rounded-xs border border-line bg-paper-2", className)}>
      {children}
    </div>
  );
}

function Head({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-3 py-2">
      <h2 className="display text-[13.5px] leading-none tracking-[0.06em] uppercase">
        {title}
      </h2>
      {children}
    </div>
  );
}

function Stat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: typeof Pickaxe;
}) {
  return (
    <div className="flex items-center justify-center gap-2 px-2.5 py-2">
      <Icon size={32} strokeWidth={1.3} className="shrink-0 text-(--tone)" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="eyebrow text-[11px] leading-[1.25] whitespace-nowrap">{label}</span>
        <span className="num truncate text-[18px] leading-none font-medium text-ink">
          {value}
        </span>
      </div>
    </div>
  );
}
