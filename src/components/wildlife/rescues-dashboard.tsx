"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  CalendarDays,
  CalendarRange,
  HeartPulse,
  Layers,
  Loader2,
  MousePointerClick,
  PawPrint,
  ShieldAlert,
  Sparkles,
  Sprout,
} from "lucide-react";
import { AreaChart, YearRange, type Datum } from "@/components/charts";
import { BasemapGallery } from "@/components/map/basemap-gallery";
import { MapTip, MapTipRow, useMapTip } from "@/components/map/hover-tip";
import { FilterBar, FilterMenu, PickList } from "@/components/wells/filter-bar";
import { defaultBasemap, type Basemap, type Extent } from "@/components/wells/map";
import { Columns } from "@/components/ui/resizable-columns";
import { MapPanel, useMapPanel } from "@/components/map/panel";
import { Bounds } from "@/lib/extent";
import { fetchRescues, type Rescue } from "@/lib/rescues";
import { speciesIconSvg } from "@/lib/species-icons";
import { speciesPhoto } from "@/lib/species-photos";
import { cn } from "@/lib/utils";
import { SheetBars, SheetSection, SheetStats, catMeta } from "./sheet";
import { ClassGroups, classOrder } from "./class-groups";
import { MapLegend } from "./map-legend";
import { FIREFLY } from "@/components/wells/colors";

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

type Skip = "group" | "klass" | "species" | "rarity" | "outcome" | "stage" | "year" | "month";

/**
 * Авран хамгаалсан амьтдын бүртгэл 2019–2026.
 *
 * Дуудлагын самбараас ЗОРИУДААР ӨӨР бүтэцтэй — хоёулаа нэг хэлтсийн, нэг
 * сэдвийн самбар тул ялгаагүй харагдвал хүн аль нь болохыг андуурна:
 *  · гурав биш ХОЁР багана;
 *  · жилийн цуваа (энэ бүртгэлийн гол шинж — 8 жилийн түүх);
 *  · ховордол, шийдвэрлэлтийн задаргаа — дуудлагын самбарт байхгүй хэмжүүр;
 *  · хугацааг хоёр үзүүрт мужаар шүүнэ.
 */
export function RescuesDashboard() {
  const [rows, setRows] = React.useState<Rescue[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  /** Анги — Хөхтөн · Жигүүртэн · Мөлхөгчид · Шавж (зүйлийн жагсаалтын бүлэг) */
  const [klass, setKlass] = React.useState<string | null>(null);
  const [species, setSpecies] = React.useState<string | null>(null);
  const [rarity, setRarity] = React.useState<string | null>(null);
  const [outcome, setOutcome] = React.useState<string | null>(null);
  /*
    Урьд нь энэ нь "Сум, дүүрэг" байв. Порталын шинэ давхаргад засаг
    захиргааны нэр БАЙХГҮЙ тул суудлыг эх сурвалжийн өөрийн `нас___төлөв`
    багана эзэлнэ — байхгүй зүйлийг координатаас таамаглан нөхөхийн
    оронд байгааг нь харуулах нь зөв.
  */
  const [stage, setStage] = React.useState<string | null>(null);
  const [month, setMonth] = React.useState<string | null>(null);
  /*
    Хугацаа нь МУЖ хэлбэрээр. "Он" шүүлтүүр нь тусдаа төлөв БИШ — тэр нь
    мужийг [он, он] болгож хумидаг товчлол. Хоёр тусдаа оны шүүлтүүр байвал
    хоорондоо зөрчилдөж, аль нь давамгайлахыг хэрэглэгч таахад хүрнэ.
  */
  const [range, setRange] = React.useState<[number, number] | null>(null);

  /** Хугацааны хэсэг: жилээр эсвэл сараар (NBAHH-ын хугацааны карт шиг) */
  const [timeView, setTimeView] = React.useState<"year" | "month">("year");
  const [basemap, setBasemap] = React.useState<Basemap>(() => defaultBasemap());
  const [extentOn, setExtentOn] = React.useState(false);
  const [extent, setExtent] = React.useState<Extent | null>(null);
  const [selected, setSelected] = React.useState<number | null>(null);
  /** Дэлгэрэнгүй цонхны хэмжээ — хэрэглэгч чирж өөрчилнө */

  React.useEffect(() => {
    const ac = new AbortController();
    fetchRescues(ac.signal)
      .then((list) => {
        setRows(list);
        const years = list.map((r) => r.year).filter(Boolean);
        if (years.length) setRange([Math.min(...years), Math.max(...years)]);
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setError(e.message);
      });
    return () => ac.abort();
  }, []);

  /*
    oid → газрын зургийн тэмдэглэгээ. Эхний сонголт нь ХЭЛТСЭЭС ирсэн
    зүйлийн гэрэл зураг; тэр олдоогүй зүйлд зурсан тэмдэг рүү шилжинэ.

    Зүйл давтагддаг (720 бичлэгт ~100 зүйл) тул нэрээр нь кэшлэнэ.
  */
  const markByOid = React.useMemo(() => {
    const cache = new Map<string, string>();
    const out: Record<number, string> = {};
    for (const r of rows ?? []) {
      const key = `${r.species}|${r.latin}`;
      let mark = cache.get(key);
      if (!mark) {
        mark = speciesPhoto(r.species, r.latin) ?? speciesIconSvg(r.species, r.klass);
        cache.set(key, mark);
      }
      out[r.oid] = mark;
    }
    return out;
  }, [rows]);

  /** Датаны хамрах хугацаа — шүүлтүүрийн хязгаар, "бүх хугацаа" гэдгийн жишиг */
  const span = React.useMemo<[number, number] | null>(() => {
    if (!rows) return null;
    const years = rows.map((r) => r.year).filter(Boolean);
    if (!years.length) return null;
    return [Math.min(...years), Math.max(...years)];
  }, [rows]);

  const selectBase = React.useCallback(
    (skip?: Skip) => {
      if (!rows) return new Uint32Array(0);
      const out = new Uint32Array(rows.length);
      let k = 0;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        /* "group" — зүйлийн бүлэглэсэн жагсаалт: анги, зүйл хоёуланг алгасна */
        const free = (k: Skip) => skip === k || (skip === "group" && (k === "klass" || k === "species"));
        if (!free("klass") && klass && r.klass !== klass) continue;
        if (!free("species") && species && r.species !== species) continue;
        if (skip !== "rarity" && rarity && r.rarity !== rarity) continue;
        if (skip !== "outcome" && outcome && r.outcome !== outcome) continue;
        if (skip !== "stage" && stage && r.stage !== stage) continue;
        if (skip !== "year" && range && (r.year < range[0] || r.year > range[1])) continue;
        if (skip !== "month" && month && String(r.month) !== month) continue;
        out[k++] = i;
      }
      return out.subarray(0, k);
    },
    [rows, klass, species, rarity, outcome, stage, range, month],
  );

  /*
    Зураг дээр сонгосон бүртгэл нь ШҮҮЛТ — диаграм, үзүүлэлт түүгээр
    хумигдана; зураг өөрөө хумигдахгүй (өөр цэг сонгох зам). Шүүлтэд
    үлдээгүй сонголт хүчингүй — дам гарна.
  */
  const sel = React.useMemo(() => {
    if (selected == null || !rows) return null;
    const idx = selectBase();
    for (let k = 0; k < idx.length; k++) {
      if (rows[idx[k]].oid === selected) return selected;
    }
    return null;
  }, [rows, selectBase, selected]);

  const select = React.useCallback(
    (skip?: Skip, withSel = true) => {
      const idx = selectBase(skip);
      const one = withSel ? sel : null;
      if ((!extent && one == null) || !rows) return idx;
      const [w, s, e, n] = extent ?? [-180, -90, 180, 90];
      const wide = e - w >= 360;
      const out = new Uint32Array(idx.length);
      let k = 0;
      for (let j = 0; j < idx.length; j++) {
        const r = rows[idx[j]];
        if (one != null && r.oid !== one) continue;
        if (!extent) {
          out[k++] = idx[j];
          continue;
        }
        /* Байршилгүй бичлэг ямар ч хүрээнд багтахгүй */
        if (r.lon == null || r.lat == null) continue;
        if (r.lat < s || r.lat > n) continue;
        if (!wide && (w <= e ? r.lon < w || r.lon > e : r.lon < w && r.lon > e)) continue;
        out[k++] = idx[j];
      }
      return out.subarray(0, k);
    },
    [selectBase, extent, rows, sel],
  );

  /*
    ⚠⚠ ЗУРАГТ ЗӨВХӨН БАЙРШИЛТАЙ бичлэг орно.

    720 бүртгэлийн 23-д эх сурвалж дээр координат нь `null`. Тэдгээр нь
    жинхэнэ аврагдсан амьтад тул `rows`-д үлдэж, ҮЗҮҮЛЭЛТ, ЗАДАРГАА,
    ЖИЛИЙН ЦУВААД бүрэн тоологдоно — зөвхөн зурагт гарахгүй.

    Урьд нь `Number(null) → 0` тул тэд (0, 0) буюу Гвинейн буланд
    бөөгнөрч, Улаанбаатараас 9,000 км зайд "23" гэсэн бөөгнөрөл болж
    харагдаж байв (2026-09-17).
  */
  const mapIdx = React.useMemo(() => {
    const idx = selectBase();
    if (!rows) return idx;
    const out = new Uint32Array(idx.length);
    let k = 0;
    for (let j = 0; j < idx.length; j++) {
      const r = rows[idx[j]];
      if (r.lon != null && r.lat != null) out[k++] = idx[j];
    }
    return out.subarray(0, k);
  }, [rows, selectBase]);
  const shown = React.useMemo(() => select(), [select]);

  const points = React.useMemo(() => {
    const src = rows ?? [];
    return {
      oid: src.map((r) => r.oid),
      /* Байршилгүй мөрийн нүд `mapIdx`-д ОРОХГҮЙ тул хэзээ ч
         уншигдахгүй; индексийн эгнээ `rows`-тай таарах ёстой учраас
         суудлыг нь үлдээнэ */
      lon: src.map((r) => r.lon ?? NaN),
      lat: src.map((r) => r.lat ?? NaN),
    };
  }, [rows]);

  /*
    Цэгийн шошго — зүйлийн монгол нэр.

    Цэг нь зурсан тэмдэг эсвэл зурагтай (`marks`, `photos`) боловч
    тэдгээрээс аль зүйл болохыг таахад хэцүү — нэр нь баталгаа болно.
    Бөөгнөрөл задарсан үед (z10) гарна.
  */
  const labels = React.useMemo(() => {
    if (!rows) return undefined;
    return { text: rows.map((r) => r.species), minzoom: 10 };
  }, [rows]);

  const tally = React.useCallback(
    (of: (r: Rescue) => string | null, skip: Skip, withSel = true): Datum[] => {
      if (!rows) return [];
      const idx = select(skip, withSel);
      const counts = new Map<string, number>();
      for (let k = 0; k < idx.length; k++) {
        const key = of(rows[idx[k]]);
        if (key == null) continue;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      return [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([key, value]) => ({ key, label: key, value }));
    },
    [rows, select],
  );

  const speciesData = React.useMemo(() => tally((r) => r.species, "species"), [tally]);
  /* Бүлэглэсэн жагсаалт — зүйл, анги сонгоход бусад нь алга болохгүй */
  const groupSpecies = React.useMemo(() => tally((r) => r.species, "group"), [tally]);
  /* Ангийн цэс — дараалал тогтмол (Хөхтөн → … → Бусад), тоогоор биш */
  const menuClass = React.useMemo(
    () => classOrder(tally((r) => r.klass, "klass", false)),
    [tally],
  );
  /** Зүйл → анги (жагсаалтыг бүлэглэхэд) */
  const classOf = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const r of rows ?? []) if (!m.has(r.species)) m.set(r.species, r.klass);
    return m;
  }, [rows]);
  const rarityData = React.useMemo(() => tally((r) => r.rarity, "rarity"), [tally]);
  const outcomeData = React.useMemo(() => tally((r) => r.outcome, "outcome"), [tally]);
  /* Цэс сонголтоор хумигдахгүй — өөр утга руу шилжих зам */
  const stageData = React.useMemo(() => tally((r) => r.stage, "stage", false), [tally]);
  const menuSpecies = React.useMemo(() => tally((r) => r.species, "species", false), [tally]);
  const menuRarity = React.useMemo(() => tally((r) => r.rarity, "rarity", false), [tally]);
  const menuOutcome = React.useMemo(() => tally((r) => r.outcome, "outcome", false), [tally]);

  /** Оны зурвас — цоорхой жилийг ч харуулна (тэг утга нь ч мэдээлэл) */
  const yearOf = React.useCallback(
    (withSel: boolean): Datum[] => {
      if (!rows || !span) return [];
      const idx = select("year", withSel);
      const counts = new Map<number, number>();
      for (let k = 0; k < idx.length; k++) {
        const y = rows[idx[k]].year;
        if (y) counts.set(y, (counts.get(y) ?? 0) + 1);
      }
      const out: Datum[] = [];
      for (let y = span[0]; y <= span[1]; y++) {
        out.push({ key: String(y), label: String(y), value: counts.get(y) ?? 0 });
      }
      return out;
    },
    [rows, span, select],
  );
  const yearData = React.useMemo(() => yearOf(true), [yearOf]);
  const menuYear = React.useMemo(() => yearOf(false), [yearOf]);

  const monthData = React.useMemo<Datum[]>(() => {
    if (!rows) return [];
    const idx = select("month", false);
    const counts = new Array(12).fill(0);
    for (let k = 0; k < idx.length; k++) {
      const m = rows[idx[k]].month;
      if (m >= 1 && m <= 12) counts[m - 1]++;
    }
    return counts.map((v, i) => ({ key: String(i + 1), label: `${i + 1}-р сар`, value: v }));
  }, [rows, select]);

  const stats = React.useMemo(() => {
    if (!rows) return null;
    const kinds = new Set<string>();
    let rare = 0;
    let released = 0;
    let died = 0;
    for (let k = 0; k < shown.length; k++) {
      const r = rows[shown[k]];
      kinds.add(r.species);
      if (r.rarity === "Ховор") rare++;
      if (r.outcome === "Байгальд тавьсан") released++;
      if (r.outcome === "Хорогдсон") died++;
    }
    return { total: shown.length, kinds: kinds.size, rare, released, died };
  }, [rows, shown]);

  const focus = React.useMemo<Extent | null>(() => {
    /* ЯМАР Ч шүүлтүүр тавихад тэр сонголт руугаа ойртоно */
    const ranged =
      span != null && range != null && (range[0] !== span[0] || range[1] !== span[1]);
    if (!rows || (!stage && !klass && !species && !rarity && !outcome && !month && !ranged))
      return null;
    const idx = selectBase();
    if (idx.length === 0) return null;
    /* `Bounds` нь бөглөгдөөгүй, хүрээнээс гадуурх координатыг өөрөө
       алгасна — ганц эвдэрсэн утга ойртолтыг сүйтгэх ёсгүй */
    const b = new Bounds();
    for (let k = 0; k < idx.length; k++) {
      const r = rows[idx[k]];
      if (r.lon != null && r.lat != null) b.add(r.lon, r.lat);
    }
    return b.get();
  }, [rows, selectBase, stage, klass, species, rarity, outcome, month, range, span]);

  /** Хулгана дагасан хөвөгч тайлбар — байрлалыг өөрөө удирдана */
  const tip = useMapTip();
  const panel = useMapPanel("left");

  /*
    Хулгана дээр очсон бүртгэл. Зурган тэмдэглэгээ дээр очиход байрлалыг
    ТЭМДГИЙН БАЙРШЛААС тооцдог тул тайлбар нь тэмдгийнхээ хажууд тогтоно.

    Дэлгэрэнгүй бичилт (баруун доор, товшилтоор) нь зурагтай, чирж
    томруулдаг цонх — энэ нь зөвхөн таних гурван мөр.
  */
  const hovered = React.useMemo(
    () => (tip.oid == null ? null : (rows?.find((x) => x.oid === tip.oid) ?? null)),
    [rows, tip.oid],
  );

  /** Тодруулах цэгийн байрлал — зураг дээрх цагираг */
  const detail = React.useMemo(() => {
    if (sel == null) return null;
    const r = rows?.find((x) => x.oid === sel);
    if (!r) return null;
    return { ...r, photo: speciesPhoto(r.species, r.latin, "lg") };
  }, [rows, sel]);

  /* Хулганы доорх, эс бөгөөс сонгосон бүртгэл тодорно */
  const highlight = React.useMemo<[number, number] | null>(() => {
    const r = hovered ?? detail;
    return r && r.lon != null && r.lat != null ? [r.lon, r.lat] : null;
  }, [hovered, detail]);

  /** Муж нь бүтэн хамрах хугацаагаа эзэлж байвал шүүлтүүр тавиагүйтэй адил */
  const wholeRange =
    !span || !range || (range[0] === span[0] && range[1] === span[1]);
  /** Муж нэг жил дээр хумигдсан бол тэр он — "Он" шүүлтүүрийн утга */
  const singleYear = range && range[0] === range[1] ? String(range[0]) : null;

  const activeCount =
    (klass ? 1 : 0) +
    (species ? 1 : 0) +
    (rarity ? 1 : 0) +
    (outcome ? 1 : 0) +
    (stage ? 1 : 0) +
    (wholeRange ? 0 : 1) +
    (month ? 1 : 0) +
    (extentOn ? 1 : 0) +
    (sel != null ? 1 : 0);

  /** Анги сонгоход өөр ангийн зүйлийн сонголт цуцлагдана */
  function pickClass(k: string | null) {
    setKlass(k);
    if (k && species && classOf.get(species) !== k) setSpecies(null);
  }

  function clearRange() {
    setRange(span);
  }

  function reset() {
    setKlass(null);
    setSpecies(null);
    setRarity(null);
    setOutcome(null);
    setStage(null);
    setRange(span);
    setMonth(null);
    setExtentOn(false);
    setExtent(null);
    setSelected(null);
  }

  if (error || !rows || !stats || !span || !range) {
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
            Авран хамгаалсан амьтдын бүртгэл татаж байна…
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <FilterBar
        title="Авран хамгаалсан амьтдын бүртгэл"
        activeCount={activeCount}
        onReset={reset}
      >
        {/*
          Хугацаа — хоёр үзүүрт муж. Доорх "Он" нь үүний товчлол: нэг жил
          сонгоход мужийг [он, он] болгож хумина.
        */}
        <FilterMenu
          label="Хугацаа"
          icon={CalendarRange}
          value={wholeRange ? null : `${range[0]}–${range[1]}`}
          active={!wholeRange}
          onClear={clearRange}
          width={252}
        >
          <YearRange
            min={span[0]}
            max={span[1]}
            value={range}
            onChange={setRange}
          />
        </FilterMenu>

        <FilterMenu
          label="Анги"
          icon={Layers}
          value={klass}
          active={Boolean(klass)}
          onClear={() => setKlass(null)}
          width={200}
        >
          <PickList items={menuClass} selected={klass} onPick={pickClass} />
        </FilterMenu>

        <FilterMenu
          label="Зүйл"
          icon={PawPrint}
          value={species}
          active={Boolean(species)}
          onClear={() => setSpecies(null)}
          width={300}
        >
          <PickList items={menuSpecies} selected={species} onPick={setSpecies} searchable />
        </FilterMenu>

        <FilterMenu
          label="Ховордол"
          icon={ShieldAlert}
          value={rarity}
          active={Boolean(rarity)}
          onClear={() => setRarity(null)}
          width={190}
        >
          <PickList items={menuRarity} selected={rarity} onPick={setRarity} />
        </FilterMenu>

        <FilterMenu
          label="Шийдвэрлэлт"
          icon={Sparkles}
          value={outcome}
          active={Boolean(outcome)}
          onClear={() => setOutcome(null)}
          width={260}
        >
          <PickList items={menuOutcome} selected={outcome} onPick={setOutcome} />
        </FilterMenu>

        <FilterMenu
          label="Нас, төлөв"
          icon={HeartPulse}
          value={stage}
          active={Boolean(stage)}
          onClear={() => setStage(null)}
        >
          <PickList items={stageData} selected={stage} onPick={setStage} searchable />
        </FilterMenu>

        <FilterMenu
          label="Он"
          icon={CalendarRange}
          value={singleYear}
          active={Boolean(singleYear)}
          onClear={clearRange}
          width={170}
        >
          <PickList
            items={menuYear}
            selected={singleYear}
            onPick={(k) => setRange(k ? [Number(k), Number(k)] : span)}
          />
        </FilterMenu>

        <FilterMenu
          label="Сар"
          icon={CalendarDays}
          value={month ? `${month}-р сар` : null}
          active={Boolean(month)}
          onClear={() => setMonth(null)}
          width={200}
        >
          <PickList items={monthData} selected={month} onPick={setMonth} />
        </FilterMenu>
      </FilterBar>

      {/* ХОЁР багана — дуудлагын самбарын гурваас ялгарна */}
      <Columns id="rescues" right={360} className="min-h-0 flex-1">
        {/* ---- ЗҮҮН: тоо → зураг → хүснэгт ---- */}
        <div className="flex min-h-0 flex-col gap-2.5">
          {/*
            Нэг МӨР: зүүнд зүйлийн жагсаалт БҮТЭН ӨНДРӨӨР, баруунд
            индикатор ба газрын зураг. Жагсаалт нь индикаторын ДООР биш
            ХАЖУУД нь эхэлнэ — 120 мөртэй жагсаалтад өндөр хэрэгтэй
            бөгөөд индикаторын зурвас түүнээс 60px хулгайлах учиргүй.
            Зүйл сонгоход зураг тэр зүйлийн цэгүүд рүү шүүгддэг тул
            хоёулаа зэрэгцэж байх нь ойлгомжтой. xl-ээс доош унавал
            мөр нь багана болно.
          */}
          <Columns layout="flex" id="rescues-list" left={300} className="min-h-0 flex-1">
            <SheetSection
              title="Зүйлээр"
              meta={catMeta(speciesData.length)}
              className="min-h-[130px] flex-1 xl:w-(--col-l) xl:flex-none"
              bodyClassName="min-h-0 flex-1 overflow-y-auto"
            >
              <ClassGroups
                species={groupSpecies}
                classOf={classOf}
                klass={klass}
                selected={species}
                onSpecies={setSpecies}
              />
            </SheetSection>

            <div className="flex min-h-0 flex-1 flex-col gap-2.5">
              {/*
                Индикатор. Өргөн баганад орсон тул нүднүүд нь хажуу
                хажуугаа эгнэнэ — босоо жагсаалт энд хагас хоосон
                зурвас болно.
              */}

              <Card className="relative min-h-[240px] flex-1 overflow-hidden">
                <div className="relative h-full w-full">
                  {/*
                    Бөөгнөрөл ХЭРЭГТЭЙ — 720 цэгийн дийлэнх нь Улаанбаатарт өтгөрсөн.
                    Гэхдээ тоо нь дугуйн дотор БИШ, баруун дээд буланд тэмдэг
                    болж суух тул дугуйн дотор чөлөөтэй үлдэж, доорх суурь зураг
                    харагдана. Худгийн самбарынхаас ингэж ялгарна.
                  */}
                  <PointMap
                    points={points}
                    labels={labels}
                    visible={mapIdx}
                    basemap={basemap}
                    onSelect={(oid) => setSelected(sel === oid ? null : oid)}
                    onHover={tip.onHover}
                    highlight={highlight}
                    extent={extentOn}
                    onExtent={setExtent}
                    focus={focus}
                    clusterLabel="badge"
                    marks={markByOid}
                  />
                  <BasemapGallery
                    value={basemap}
                    onChange={setBasemap}
                    extent={extentOn}
                    onExtentChange={setExtentOn}
                    unit="бүртгэл"
                  />
                  <MapLegend
                    groups={[
                      {
                        key: "rescue",
                        items: [
                          /* Бөөгнөрөл, задарсан цэг хоёулаа зургийн анхдагч cyan;
                             задарсан бүртгэл нь зүйлийн зурагтай тэмдэг */
                          { key: "pt", label: "Авран хамгаалсан амьтан", color: FIREFLY.glow },
                        ],
                      },
                    ]}
                  />
                  {extentOn ? (
                    <div className="pointer-events-none absolute inset-0 z-10 border border-data/45" />
                  ) : null}

                  {/*
                    ХӨВӨГЧ ТАЙЛБАР — тэмдэглэгээний хажууд. Ховордлын
                    зэрэг нь энэ самбарын гол ангилал тул зүйлийн нэрийн
                    хажууд шууд гарна.
                  */}
                  {hovered ? (
                    <MapTip state={tip} width={230}>
                      <div className="flex items-baseline justify-between gap-2 px-2.5 pt-2 pb-1.5">
                        <span className="min-w-0 flex-1 text-[12.5px] leading-snug font-medium text-ink">
                          {hovered.species}
                        </span>
                        <span className="shrink-0 text-[10px] leading-none text-ink-3">
                          {hovered.rarity}
                        </span>
                      </div>

                      <div className="space-y-1.5 border-t border-line px-2.5 py-2">
                        <MapTipRow
                          icon={CalendarDays}
                          num
                          text={`${hovered.year}.${String(hovered.month).padStart(2, "0")}`}
                        />
                        <MapTipRow
                          icon={HeartPulse}
                          text={[hovered.stage, hovered.count].filter(Boolean).join(" · ")}
                        />
                        <MapTipRow icon={Sprout} text={hovered.outcome} />
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-line px-2.5 py-1.5">
                        <span className="min-w-0 flex-1 truncate text-[10px] leading-none text-ink-3 italic">
                          {hovered.latin}
                        </span>
                        <MousePointerClick size={11} className="shrink-0 text-ink-3" />
                      </div>
                    </MapTip>
                  ) : null}

                  {detail ? (
                    /*
                      Хэмжээ нь чирэгддэг: булангийн бариулаас барьж томруулна.
                      Өндөр нь агуулгадаа таарч авто сунах бөгөөд зөвхөн заасан
                      дээд хэмжээнээс хэтрэхэд л гүйлт асна — богино бичилт дээр
                      хагас хоосон цонх, урт бичилт дээр таслагдсан бичвэр
                      хоёуланг нь зайлсхийнэ.
                    */
                    <MapPanel
                      state={panel}
                      title="Бүртгэлийн бичилт"
                      onClose={() => setSelected(null)}
                      className="right-2.5 bottom-8 w-[300px] max-h-[70%]"
                    >
                      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
                        {/*
                          Зүйлийн зураг — хэлтсийн жагсаалтаас. Бичлэгийн өөрийн
                          гэрчилгээ БИШ тул "зүйлийн зураг" гэж тэмдэглэв.

                          ТОМ хувилбарыг дуудна: газрын зургийн 128px тэмдэг энд
                          сунаж бүдэрнэ. Энэ зураг зөвхөн цонх нээгдэхэд татагдана.
                        */}
                        {detail.photo ? (
                          <figure className="mb-2.5">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={detail.photo}
                              alt={detail.species}
                              /* Өргөнөө дагаж өндөр нь 2:3 харьцаагаар өснө */
                              className="block aspect-[3/2] w-full rounded-xs border border-line object-cover"
                            />
                            <figcaption className="mt-1 text-[10px] text-ink-3">
                              Зүйлийн зураг
                            </figcaption>
                          </figure>
                        ) : null}

                        <dl className="space-y-1.5">
                          <Field k="Амьтны зүйл" v={detail.species} />
                          {detail.latin ? (
                            <Field k="Латин нэр" v={<i className="text-ink-2">{detail.latin}</i>} />
                          ) : null}
                          <Field k="Ховордлын зэрэг" v={detail.rarity} />
                          <Field k="Огноо" v={<span className="num">{dayLabel(detail)}</span>} />
                          <Field k="Нас, төлөв" v={detail.stage} />
                          {detail.count ? <Field k="Тоо" v={detail.count} /> : null}
                          {detail.situation ? (
                            <Field k="Нөхцөл байдал" v={detail.situation} />
                          ) : null}
                          {detail.treatment ? (
                            <Field k="Эмчилж, асран хамгаалсан" v={detail.treatment} />
                          ) : null}
                          {/*
                            Бүлэглэсэн ангилал БА эх бичвэр хоёулаа. Ангилал нь
                            зөвхөн харуулах давхарга — бүртгэсэн үгийг нуухгүй.
                          */}
                          <Field k="Шийдвэрлэлт" v={detail.outcome} />
                          {detail.outcomeRaw && detail.outcomeRaw !== detail.outcome ? (
                            <Field
                              k="Бүртгэсэн"
                              v={<span className="text-ink-2">{detail.outcomeRaw}</span>}
                            />
                          ) : null}
                          {detail.reporter ? (
                            <Field k="Бөглөсөн албан хаагч" v={detail.reporter} />
                          ) : null}
                        </dl>
                      </div>
                    </MapPanel>
                  ) : null}
                </div>
              </Card>
            </div>
          </Columns>

          <p className="shrink-0 px-0.5 text-[10.5px] leading-none text-ink-3">
            Суурь зураг: Esri · Дата: ArcGIS FeatureServer
          </p>
        </div>

        {/*
          ---- БАРУУН: NBAHH-ЫН ХУУДАС (хэрэглэгч 2026-10-23, ногоон бүсийн
          зургаар) — Тойм → хугацаа → ховордол → шийдвэрлэлт. Үзүүлэлтийн
          зурвас зургийн дээрээс энд шилжив. ----
        */}
        <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
          <SheetStats
            stats={[
              { label: "Нийт бүртгэл", value: stats.total },
              { label: "Амьтны зүйл", value: stats.kinds },
              { label: "Ховор зүйл", value: stats.rare },
              { label: "Байгальд тавьсан", value: stats.released },
              { label: "Хорогдсон", value: stats.died },
              {
                label: "Хугацаа",
                value: yearData.length ? `${yearData[0].key}–${yearData.at(-1)!.key}` : "—",
              },
            ]}
          />
          <SheetSection title="Огноо" meta={null}>
            <div className="mb-1.5 flex gap-1">
              {(["year", "month"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setTimeView(v)}
                  aria-pressed={timeView === v}
                  className={cn(
                    "rounded-xs border px-2 py-0.5 text-[10.5px] transition-colors",
                    timeView === v ? "border-data text-ink" : "border-line text-ink-3 hover:text-ink",
                  )}
                >
                  {v === "year" ? "Жилээр" : "Сараар"}
                </button>
              ))}
            </div>
            {timeView === "year" ? (
              <AreaChart
                data={yearData}
                height={94}
                selected={singleYear}
                onSelect={(k) => setRange(k ? [Number(k), Number(k)] : span)}
                unit="бүртгэл"
                labels
              />
            ) : (
              <AreaChart
                data={monthData}
                height={94}
                selected={month}
                onSelect={setMonth}
                unit="бүртгэл"
                labels
                formatTick={(d) => d.key}
              />
            )}
          </SheetSection>
          <SheetSection title="Ховордлын зэргээр" meta={catMeta(rarityData.length)}>
            <SheetBars
              data={rarityData}
              measure="Бүртгэлийн тоо"
              selected={rarity}
              onSelect={setRarity}
            />
          </SheetSection>
          <SheetSection title="Шийдвэрлэлтээр" meta={catMeta(outcomeData.length)}>
            <SheetBars
              data={outcomeData}
              measure="Бүртгэлийн тоо"
              selected={outcome}
              onSelect={setOutcome}
            />
          </SheetSection>
        </div>
      </Columns>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/* --------------------------------------------------------------------------
   Дэлгэрэнгүй цонхны хэмжээ чирэх бариул.

   Цонх нь баруун доод буланд НААЛДСАН тул бариул нь ЗҮҮН ДЭЭД буланд байна:
   тийш чирэхэд цонх ургана. Баруун доод булангаас чирвэл цонх газрын
   зургаас гарах байсан.
   -------------------------------------------------------------------------- */

function dayLabel(r: Rescue) {
  if (r.date) {
    const d = new Date(r.date);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(
      d.getDate(),
    ).padStart(2, "0")}`;
  }
  if (!r.year) return "—";
  return `${r.year}.${String(r.month || 0).padStart(2, "0")}`;
}

function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col rounded-xs border border-line bg-paper-2", className)}>
      {children}
    </div>
  );
}

function Field({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="w-[92px] shrink-0 text-[10.5px] tracking-[0.08em] text-ink-3 uppercase">
        {k}
      </dt>
      <dd className="min-w-0 flex-1 text-[12px] leading-snug text-ink">{v}</dd>
    </div>
  );
}
