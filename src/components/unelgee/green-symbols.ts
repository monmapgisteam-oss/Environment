import { cim, type Family } from "@/components/wells/map-geometry";
import { statField } from "@/lib/layer-fields";
import type { LayerInfo, Row } from "@/lib/layer-types";
import { vegetationTile } from "./vegetation-tile";

const plots = "B11_nogoon_baiguulamj";
const parks = "B11_tsetserlegt_hureelen";
const parkColor = "#54cfa7";
// Each bit adds a material. The colour also serves as the map renderer's unique-value key.
const cover = [
  { bit: 4, icon: "flower", label: "Цэцэг" },
  { bit: 2, icon: "trees", label: "Мод" },
  { bit: 1, icon: "sprout", label: "Зүлэг" },
] as const;
const colors = [
  "#8db997", "#a6d753", "#50b968", "#79ca55",
  "#f7869c", "#f9ad7e", "#e58995", "#f89c86",
];

export function greenColorFor(info: LayerInfo) {
  if (info.geometry !== "Polygon") return;
  if (info.id === parks) return () => parkColor;
  if (info.id !== plots) return;
  const fields = cover.flatMap(({ bit, icon }) => {
    const pattern = info.set.stats?.find((s) => s.layer === plots && s.icon === icon)?.field;
    const field = pattern && statField(info, pattern);
    return field ? [{ bit, name: field.name }] : [];
  });
  return (row: Row | undefined) => {
    let mask = 0;
    for (const { bit, name } of fields) {
      const n = Number(row?.[name]);
      if (Number.isFinite(n) && n > 0) mask |= bit;
    }
    return colors[mask];
  };
}

type LegendItem = { key: string; label: string; color: string };

/** The legend describes the materials present after filtering, including mixed plots. */
export function greenLegend(shapes: GeoJSON.FeatureCollection): Record<string, LegendItem[]> {
  let present = 0;
  let plain = false;
  for (const feature of shapes.features) {
    const mask = colors.indexOf(feature.properties?.c);
    if (mask === 0) plain = true;
    if (mask > 0) present |= mask;
  }
  const items: LegendItem[] = [];
  for (const { bit, icon, label } of cover) {
    if (present & bit) items.push({ key: icon, label, color: colors[bit] });
  }
  if (plain) items.push({ key: plots, label: "Ногоон байгууламж", color: colors[0] });
  return { [plots]: items, [parks]: [{ key: parks, label: "Цэцэрлэгт хүрээлэн", color: parkColor }] };
}

export function greenSymbol(family: Family, color: string, lit: boolean) {
  const mask = colors.indexOf(color);
  const park = color === parkColor;
  if (family !== "polygon" || (mask < 0 && !park)) return;
  const layers: object[] = [];
  const overrides: object[] = [];
  function byScale(name: string, propertyName: "Height" | "Width", far: number, mid: number, near: number) {
    overrides.push({
      type: "CIMPrimitiveOverride", primitiveName: name, propertyName,
      valueExpressionInfo: {
        type: "CIMExpressionInfo", title: name, returnType: "Default",
        expression: `When($view.scale > 40000, ${far}, $view.scale > 12500, ${mid}, ${near})`,
      },
    });
  }
  function edge(name: string, paint: string, opacity: number, far: number, near: number) {
    layers.push({
      type: "CIMSolidStroke", primitiveName: name, enable: true, width: near,
      joinStyle: "Round", capStyle: "Round", color: cim(paint, opacity),
      ...(park && { effects: [{ type: "CIMGeometricEffectDashes", dashTemplate: [6, 3] }] }),
    });
    byScale(name, "Width", far, (near + far) / 2, near);
  }
  // CIM paints the first layer on top. Keep tiny strips visible at city scale.
  edge("rim", lit ? "#ffeb64" : color, 1, lit ? 1.9 : .85, lit ? 2.5 : 1.2);
  edge("shade", "#123b24", .72, lit ? 3.4 : 1.45, lit ? 4.3 : 2.4);
  // Hover/selection is a separate Graphic over the same plot. Reuse its existing texture.
  if (!lit && mask > 0) {
    for (const { bit, icon } of cover) {
      if (!(mask & bit)) continue;
      const url = vegetationTile(icon);
      if (!url) continue;
      layers.push({
        type: "CIMPictureFill", primitiveName: icon, enable: true, url, height: 52, scaleX: 1,
        tintColor: [255, 255, 255, 255],
      });
      byScale(icon, "Height", 22, 52, 87);
    }
  }
  const base = park || !mask ? color : mask & 1 ? "#86bc43" : "#469448";
  layers.push({
    type: "CIMSolidFill", enable: true,
    color: lit ? cim("#ffeb64", .12) : cim(base, park ? .1 : .43),
  });
  return {
    type: "cim",
    data: { type: "CIMSymbolReference", symbol: { type: "CIMPolygonSymbol", symbolLayers: layers }, primitiveOverrides: overrides },
  };
}
