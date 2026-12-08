/**
 * Ашигт малтмалын тусгай зөвшөөрлийн ТЭМДЭГ — Ашигт малтмал, газрын тосны
 * газрын кадастрын системийн (CMCS, cmcs.mrpam.gov.mn) газрын зургийнхтай ЯГ ИЖИЛ
 * (хэрэглэгч 2026-12-08: "yg ter unguur system deer haruulah").
 *
 * Өнгийг CMCS-ийн легендийн зургийг (`CmcsMap/AimagLicenses`, `Licenses`)
 * пикселээр нь уншиж авсан — таамаглаагүй:
 * · аймаг, нийслэлийн хүчин төгөлдөр ашиглалтын зөвшөөрөл — дүүргэлт `#ffa900`,
 *   саарал `#a9a9a9` хүрээ дээр хар тасархай зураас;
 * · улсын хүчин төгөлдөр ашиглалтын зөвшөөрөл — дүүргэлт `#ffa900`, `#6c6c6c` бүтэн хүрээ;
 * · хайгуулын зөвшөөрөл ижил хүрээтэй, дүүргэлт нь `#ffecb0`.
 * Легендийн бүх 40 тэмдэг `D:\Environment\CMCS_tailbar\`-д PNG-ээр.
 *
 * Газрын зурагт `properties.c` нь hex биш энэ ТҮЛХҮҮР байна; `WellsMap`-ийн
 * `shapes.styles` түүнийг тэмдэг болгоно.
 */

/** Нийслэлийн (аймгийн) ба улсын, ашиглалтын ба хайгуулын зөвшөөрөл */
export const CMCS_LOCAL = "cmcs:aimag";
export const CMCS_NATIONAL = "cmcs:uls";
export const CMCS_LOCAL_X = "cmcs:aimag-x";
export const CMCS_NATIONAL_X = "cmcs:uls-x";

/** Хүчин төгөлдөр ашиглалтын зөвшөөрлийн дүүргэлт (хоёр түвшинд ижил) */
export const CMCS_FILL = "#ffa900";
/** Хүчин төгөлдөр хайгуулын зөвшөөрлийн дүүргэлт */
export const CMCS_FILL_X = "#ffecb0";

export type ShapeStyle = {
  fill: string;
  /** Дүүргэлтийн тунгалаг (анхдагч 0.8); 0 бол дүүргэлтгүй */
  fillAlpha?: number;
  /** Хүрээний өнгө */
  line: string;
  /** Хүрээн дээрх тасархай зураасны өнгө */
  dash?: string;
  /** Дотор нь ХЭВТЭЭ зураас (өргөдөл) — өнгө */
  hatch?: string;
  /**
   * ХОЛООС ХАРАГДАХ ТЭМДЭГ — 1:100 000-аас холдоход талбайн голд энэ өнгийн жижиг дөрвөлжин
   * (хэрэглэгч 2026-12-08: "1:380 000 sain haragdahgui bn doorh map ni satellite uchraas").
   */
  far?: string;
};

/**
 * Шинээр тусгай зөвшөөрөл хүссэн ӨРГӨДӨЛ — CMCS-ийн "Гүйлгээ, өргөдөл" давхаргын
 * "Шинээр хайгуулын ТЗ хүссэн өргөдөл": дүүргэлтгүй, `#6c6c6c` хүрээ, 4px тутамд
 * ногоон `#37a800` хэвтээ зураас (хэрэглэгч 2026-12-08: "data taarch bbal map deer
 * haruulj bga ungiig l awna" — манай 134 өргөдлийн 128 нь CMCS-ийн шийдвэрлэгдэж буй
 * өргөдлийн жагсаалтад компанийн нэр, талбайгаараа таарсан).
 */
export const CMCS_PETITION = "cmcs:petition";
/**
 * CMCS-ийн өргөдлийн зураас `#37a800` — хиймэл дагуулын бор газар дээр бараан тул ТОДРУУЛСАН
 * (хэрэглэгч 2026-12-08: "nariin zuraasnii ungiig todruulay"; голд дөрвөлжин тэмдэг тавьсныг буцаав).
 * Өнгөний өнцөг ижил, гэрэлтэлт, ханалт өндөр.
 */
export const CMCS_HATCH = "#5ee32a";

export const CMCS_STYLES: Record<string, ShapeStyle> = {
  [CMCS_LOCAL]: { fill: CMCS_FILL, line: "#a9a9a9", dash: "#000000" },
  [CMCS_NATIONAL]: { fill: CMCS_FILL, line: "#6c6c6c" },
  [CMCS_LOCAL_X]: { fill: CMCS_FILL_X, line: "#a9a9a9", dash: "#000000" },
  [CMCS_NATIONAL_X]: { fill: CMCS_FILL_X, line: "#6c6c6c" },
  [CMCS_PETITION]: { fill: "#ffffff", fillAlpha: 0.06, line: "#6c6c6c", hatch: CMCS_HATCH },
};

const clean = (code: string | null | undefined) => (code ?? "").trim().toUpperCase();

/** Хайгуулын зөвшөөрөл — дугаар нь X-ээр эхэлнэ ("XV-023005", "XR-11000441") */
const isExploration = (code: string | null | undefined) => /^X[A-Z]-/.test(clean(code));

/**
 * Тусгай дугаараас тэмдгийн түлхүүр: олгосон байгууллага — "MV-11000216" нь
 * нийслэлийн (CMCS-ийн нийслэлийн жагсаалтад 11000xxx дугаартай), бусад нь
 * улсын; төрөл — угтвар нь MV бол ашиглалтын, X* бол хайгуулын.
 */
export function cmcsKind(code: string | null | undefined): string {
  const local = /^[A-Z]{2}-11\d{6}/.test(clean(code));
  if (isExploration(code)) return local ? CMCS_LOCAL_X : CMCS_NATIONAL_X;
  return local ? CMCS_LOCAL : CMCS_NATIONAL;
}

/** Жагсаалт, диаграмын өнгөт тэмдэг — зурагтай ижил дүүргэлт */
export function cmcsFill(code: string | null | undefined): string {
  return isExploration(code) ? CMCS_FILL_X : CMCS_FILL;
}
