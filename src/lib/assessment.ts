/**
 * Байгаль орчны ЕРӨНХИЙ ҮНЭЛГЭЭ — нэгж талбарын түвшинд.
 *
 * 559 нэгж талбар: 2025 онд 305, 2026 онд 254 (2026-12-18). Хугацааны
 * тэнхлэг нь он+сар (`period`).
 *
 * Бүх талбар Улаанбаатарт: `soum` талбарт дүүргийн нэр **дагаваргүй**
 * бичигдсэн ("Сонгинохайрхан", "Хан-Уул") — эвдэрсэн газрын давхаргатай
 * ижил, хөрсний давхаргаас ялгаатай.
 *
 * Геометр нь UTM 48N-д ПРОЕКЦЛОГДСОН тул `outSR=4326` заавал. 254 олон
 * өнцөгт бүтэн нарийвчлалтай нь ердөө 125KB тул ЕРӨНХИЙЛҮҮЛЭХГҮЙ:
 * нэгж талбар нь хотын дотор жижиг (дунджаар 1.8 га, хамгийн бага нь
 * 56 м²) бөгөөд ерөнхийлөлт нь тэдгээрийн хэлбэрийг гажуудуулна.
 *
 * Хөтөч эх сурвалжаас ШУУД татна (`api/` зам биш): бичлэг цөөн бөгөөд
 * бүртгэл нь одоо ч үргэлжилж байгаа тул бүтээх мөчийн зургийг
 * хөлдөөх нь буруу.
 */

import { arcgisJson } from "@/lib/arcgis";
import { HOSTING } from "@/lib/portal";


/* --------------------------------------------------------------------------
   НЭГ ДАВХАРГА, ХОЁР ОН (2026-12-18-ноос)

   Хэлтэс жил тутам ТУСДАА давхарга үүсгэдэг байсан (2025 — `…_2025/22`,
   2026 — `…_2026/21`). Хэрэглэгчийн шийдвэрээр ("busadiig ni yg ene
   argachlalaar hii" — химийн агуулахын аргачлал) хоёуланг НЭГ давхаргад
   нийлүүлж, `он` (SmallInteger — бүртгэлийн он) талбар нэмэв:
   `B01_Yrunhii_unelgee` (item ddfb9204…, эзэмшигч `nbog_bouuaoh`).
   Хоёр эх давхаргын талбарын нийлбэр; 2026-ийн `нэгж_талбарын_дугаар`
   (Double) нь String. Хуучин хоёр давхарга НӨӨЦ болж үлдсэн — бүү засаарай.
   Самбар хоёр оныг ХАМТ харуулж, оноор бөгжөөс шүүнэ.
   -------------------------------------------------------------------------- */

export const ASSESSMENT_SERVICE = `${HOSTING}/Hosted/B01_Yrunhii_unelgee/FeatureServer/0`;
/** Бүртгэлийн он — эх давхаргын он (шийдвэрлэсэн онтой ихэнхдээ ижил) */
export const ASSESSMENT_YEAR_FIELD = "он";

export type Assessment = {
  oid: number;
  /** Хүсэгч — иргэн эсвэл аж ахуйн нэгж */
  applicant: string;
  /** Иргэний хүсэлт эсэх (`ААНБ_нэрс` нь "Иргэн …" гэж эхэлдэг) */
  citizen: boolean;
  /** Хүсэлтийн дугаар — "O77-2605-000345" */
  request: string;
  /** Үнэлгээний дугаар — "2026/218" */
  code: string;
  /** Шийдвэрлэсэн огноо, эх бичвэрээр — "2026.05.25" */
  decidedRaw: string;
  /** Бүртгэлийн он — нийлүүлсэн давхаргын `он` (2025 · 2026) */
  regYear: number | null;
  year: number | null;
  month: number | null;
  /** Үйл ажиллагааны чиглэл — ЭХ бичвэр, бүтнээрээ */
  activityRaw: string;
  /** Түлхүүр үгээр бүлэглэсэн чиглэл (`ACTIVITIES`-ийн `id`) */
  activity: string;
  /** Газрын зориулалт — эх сурвалжийн ангилал */
  landuse: string;
  /** Эзэмших / өмчлөх / ашиглах */
  right: string;
  district: string;
  /** Хорооны дугаар — `address_kh` */
  khoroo: string;
  /** Хаяг — гудамж, байршил */
  address: string;
  /** Нэгж талбарын дугаар */
  parcel: string;
  /** Талбай, м² (`Shape__Area`, UTM тул метр квадрат) */
  m2: number;
  /**
   * Хугацааны тэнхлэгийн түлхүүр — `"2026-05"`.
   *
   * Он, сар ХОЁУЛАНГ нь агуулна: хоёр жилийн цуваа нэг тэнхлэг дээр
   * суудаг тул зөвхөн сараар бүлэглэвэл 2025 оны тавдугаар сар 2026
   * оныхтой нийлнэ. Огноо задраагүй бол хоосон.
   */
  period: string;
};

export type AssessmentData = {
  rows: Assessment[];
  /** Газрын зурагт — `id` нь `oid`-тай тэнцүү */
  shapes: GeoJSON.FeatureCollection;
};

/* --------------------------------------------------------------------------
   Үйл ажиллагааны чиглэл — ЧӨЛӨӨТ бичвэрийг бүлэглэх
   -------------------------------------------------------------------------- */

/**
 * 254 бичлэгт **160 өөр утга**. Ихэнх нь нэг л удаа тохиолдоно:
 * "Авто засварын газар", "Авто засварын төв", "Авто засвар",
 * "Автомашины засвар" — бүгд нэг зүйл. Бүлэглэхгүй бол диаграм нь
 * 160 мөр болж, аль нь ч нэгээс хоёроос хэтрэхгүй тул юу ч хэлэхгүй.
 *
 * Эх бичвэр `activityRaw`-д БҮТНЭЭРЭЭ үлдэж, сонгосон талбарын
 * дэлгэрэнгүйд харагдана — бүлэглэлт нь дата дарж бичихгүй.
 *
 * **ДАРААЛАЛ чухал.** Дүрмүүд эхнээсээ шалгагдана:
 *  · шатахуун нь агуулахаас түрүү — "Шатахуун түгээх станц, агуулах";
 *  · авто нь худалдаанаас түрүү — "Авто худалдаа, авто засвар, худалдаа";
 *  · үйлдвэр нь агуулахаас түрүү — "Махны үйлдвэр, агуулах".
 *
 * "Авто" гэсэн товч түлхүүр ХЭРЭГЛЭХГҮЙ: "Автохудаг усны төв" нь
 * тээврийн хэрэгсэлтэй огт хамаагүй. Тиймээс хоёр үгийн хослолоор л
 * таньна.
 */
export const ACTIVITIES = [
  { id: "fuel", label: "Шатахуун түгээх" },
  { id: "auto", label: "Авто засвар, үйлчилгээ" },
  { id: "factory", label: "Үйлдвэр, боловсруулалт" },
  { id: "store", label: "Агуулах" },
  { id: "housing", label: "Орон сууц" },
  { id: "trade", label: "Худалдаа, үйлчилгээ" },
  { id: "school", label: "Боловсрол" },
  { id: "health", label: "Эрүүл мэнд" },
  { id: "hotel", label: "Зочид буудал, амралт" },
  { id: "other", label: "Бусад" },
] as const;

const RULES: [string, RegExp][] = [
  /*
    Хийгээр цэнэглэх станц нь ШАТАХУУНД орно. "Автомашин болон ахуйн
    баллон хийгээр цэнэглэх станц" гэдэг нь "авто машин" гэсэн үгээрээ
    доорх `auto` дүрэмд унаж байсан ч тэр нь авто засварын газар БИШ —
    түлш түгээх цэг, тэр дундаа ахуйн баллон нь тээвэртэй огт
    хамаагүй.
  */
  ["fuel", /шатахуун|хийгээр цэнэглэх/],
  [
    /*
      "автобус" нь тусад нь: "Автобус бааз" гэдэг дээр "авто"-гийн
      дараа "бус" ирдэг тул доорх зайн загварт таарахгүй.

      "авто" ба дараагийн үг хоорондоо зайтай ч, зайгүй ч бичигдэнэ:
      "Автомашины засвар" ба "Авто машины засвар" хоёулаа бүртгэлд бий.
      Мөн "угаалг" гэж таслав — "угаалгын" нь "угаалга" гэсэн хэвд
      таарахгүй байлаа.
    */
    "auto",
    /автобус|авто\s*(машин|засвар|угаалг|сервис|худалда|зогсоол|гараж|бааз|сэлбэг|худаа)|кузов|агрегат засвар|тос тосолгоо/,
  ],
  ["factory", /үйлдвэр|цех|боловсруул|нядалгаа|савла/],
  ["store", /агуулах/],
  ["housing", /орон сууц|резиденс|хотхон/],
  ["school", /хичээл|сургууль|цэцэрлэг|оюутны|боловсрол/],
  ["health", /эмнэлэг|эрүүл мэнд|сувилахуй|түргэн тусламж|нярай|^эм /],
  ["hotel", /зочид буудал|хостел|амралт|зуслан/],
  [
    "trade",
    /худалда|үйлчилгээ|дэлгүүр|оффис|контор|зах|цайны газар|студи|төв|барилга|байр/,
  ],
];

export function classifyActivity(raw: string): string {
  const x = raw.toLowerCase().trim();
  if (!x) return "other";
  for (const [id, re] of RULES) if (re.test(x)) return id;
  return "other";
}

/* --------------------------------------------------------------------------
   Талбайн хэмжээний ангилал
   -------------------------------------------------------------------------- */

/**
 * Эдгээр нь эх сурвалжаас ирсэн ангилал БИШ, бидний зурсан хуваарь —
 * тиймээс "жижиг / том" гэж нэрлэхгүй, зөвхөн тоон мужаар нь бичнэ.
 *
 * Хэмжээ нь эрс хазайсан: хамгийн бага нь 56 м², хамгийн их нь 130 га.
 * Логарифм алхамтай хуваарь л энэ тархалтыг уншуулна.
 */
export const SIZE_CLASSES = [
  { id: "0", label: "500 м²-ээс бага", max: 500 },
  { id: "1", label: "500 – 2,000 м²", max: 2000 },
  { id: "2", label: "0.2 – 1 га", max: 10000 },
  { id: "3", label: "1 – 10 га", max: 100000 },
  { id: "4", label: "10 га-аас их", max: Infinity },
] as const;

export function sizeClass(m2: number): number {
  for (let i = 0; i < SIZE_CLASSES.length; i++) {
    if (m2 < SIZE_CLASSES[i].max) return i;
  }
  return SIZE_CLASSES.length - 1;
}

/* -------------------------------------------------------------------------- */

type Props = Record<string, string | number | null>;

const str = (v: unknown) => (v == null ? "" : String(v).trim());
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const int = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Бүх оны бүртгэлийг татна */
export async function fetchAssessments(signal?: AbortSignal): Promise<AssessmentData> {
  const { rows, features } = await fetchLayer(ASSESSMENT_SERVICE, signal);
  return { rows, shapes: { type: "FeatureCollection", features } };
}

async function fetchLayer(service: string, signal?: AbortSignal) {
  const url =
    `${service}/query?` +
    new URLSearchParams({
      where: "1=1",
      outFields: [
        "objectid",
        ASSESSMENT_YEAR_FIELD,
        "аанб_нэрс",
        "хүсэлтийн_дугаар",
        "үнэлгээний_дугаар",
        "шийдвэрлэсэн_он_сар_өдөр",
        "шийдвэрлэсэн_он",
        "шийдвэрлэсэн_сар",
        "үйл_ажиллагааны_чиглэл",
        "landuse_de",
        "rigth_type",
        "soum",
        "address_kh",
        "address_ne",
        "parcel_id",
        "SHAPE__Area",
      ].join(","),
      outSR: "4326",
      orderByFields: "objectid",
      resultRecordCount: "2000",
      f: "geojson",
    });

  const json = await arcgisJson<{
    features?: { properties: Props; geometry: GeoJSON.Geometry | null }[];
  }>(url, "Ерөнхий үнэлгээ", signal ? { signal } : undefined);

  const rows: Assessment[] = [];
  const shapes: GeoJSON.Feature[] = [];

  for (const f of json.features ?? []) {
    const p = f.properties;
    const oid = Number(p.objectid);
    const year = int(p["шийдвэрлэсэн_он"]);
    const month = int(p["шийдвэрлэсэн_сар"]);
    const applicant = str(p["аанб_нэрс"]);
    const activityRaw = str(p["үйл_ажиллагааны_чиглэл"]);

    rows.push({
      oid,
      applicant: applicant || "Тодорхойгүй",
      /* Эх сурвалж иргэнийг "Иргэн Ц.Энхтүвшин" гэж бүртгэдэг */
      citizen: /^иргэн/i.test(applicant),
      request: str(p["хүсэлтийн_дугаар"]),
      code: str(p["үнэлгээний_дугаар"]),
      decidedRaw: str(p["шийдвэрлэсэн_он_сар_өдөр"]),
      regYear: int(p[ASSESSMENT_YEAR_FIELD]),
      year,
      month,
      period:
        year && month ? `${year}-${String(month).padStart(2, "0")}` : "",
      activityRaw,
      activity: classifyActivity(activityRaw),
      landuse: str(p.landuse_de) || "Тодорхойгүй",
      /* Эх сурвалж "эзэмших" гэж жижгээр бичдэг — дэлгэц дээр албан
         бичгийн хэлбэрээр эхний үсэг том */
      right: cap(str(p.rigth_type)) || "Тодорхойгүй",
      district: str(p.soum) || "Тодорхойгүй",
      khoroo: str(p.address_kh),
      address: str(p.address_ne),
      parcel: str(p.parcel_id),
      m2: Number(p.SHAPE__Area) || 0,
    });

    if (!f.geometry) continue;
    shapes.push({
      type: "Feature",
      /* `feature-state`-д тоон `id` шаардлагатай — сонгосон талбайг
         тодруулахад хэрэглэнэ */
      id: oid,
      properties: { oid },
      geometry: f.geometry,
    });
  }

  return { rows, features: shapes };
}
