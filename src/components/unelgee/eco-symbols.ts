import { cim, type Family } from "@/components/wells/map-geometry";

const garden = "#80ce52";
const cycle = "#e85c42";
const walk = "#f7da9e";
const cemetery = "#bcabeb";
const military = "#b8ca68";

export const ecoColors: Readonly<Record<string, string>> = {
  B13_bichilgarden: garden,
  B13_Duguin_Zam_line: cycle,
  B13_Yavgan_Zam_line: walk,
  B13_Orshuulga_polygon: cemetery,
  B13_Orshuulga_point: cemetery,
  B13_Tsergiin_angi_polygon: military,
  B13_Tsergiin_angi_point: military,
};

function fill(color: string, opacity = 1) {
  return { type: "CIMSolidFill", enable: true, color: cim(color, opacity) };
}

function stroke(color: string, width: number, opacity = 1) {
  return {
    type: "CIMSolidStroke", enable: true, color: cim(color, opacity), width,
    capStyle: "Round", joinStyle: "Round",
  };
}

function graphic(ring: number[][], color: string, border?: string, opacity = 1) {
  return {
    type: "CIMMarkerGraphic",
    geometry: { rings: [[...ring, ring[0]]] },
    symbol: {
      type: "CIMPolygonSymbol",
      symbolLayers: [...(border ? [stroke(border, 1.2)] : []), fill(color, opacity)],
    },
  };
}

function oval(x: number, y: number, rx: number, ry: number) {
  return Array.from({ length: 24 }, (_, i) => {
    const a = -i * Math.PI / 12;
    return [x + rx * Math.cos(a), y + ry * Math.sin(a)];
  });
}

// A single tree symbol identifies each garden, not a surveyed tree count or footprint.
function tree() {
  return [
    graphic(oval(-1.8, 6.4, 3.8, 2.8), "#c9ed7d"),
    graphic(oval(-4, 3, 5.6, 4.2), "#8ed647"),
    graphic(oval(3.7, 3.8, 5.2, 4.8), "#56b641"),
    graphic(oval(0, 5.9, 6.2, 5.2), "#70c646"),
    graphic([[-10, 0], [-10, 5], [-6, 8], [-4, 11], [1, 12], [6, 10], [7, 7],
      [10, 5], [10, 0], [6, -3], [2, -3], [2, -8], [-2, -8], [-2, -3], [-6, -3]], "#205835", "#f4ffe2"),
    graphic(oval(0, -8, 8, 2.4), "#1b3721", undefined, .56),
  ];
}

function site(color: string) {
  if (color === military) {
    const star = Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 ? 2.7 : 6.3;
      return [r * Math.sin(i * Math.PI / 5), 1 + r * Math.cos(i * Math.PI / 5)];
    });
    return [
      graphic(star, "#fffbd2"),
      graphic([[-8, 6], [0, 9], [8, 6], [7, -2], [0, -9], [-7, -2]], "#46552a"),
      graphic([[-10, 7], [0, 11], [10, 7], [9, -3], [6, -7], [0, -11], [-6, -7], [-9, -3]], color, "#ffffff"),
    ];
  }
  return [
    graphic([[-4, 0], [-4, 1.5], [4, 1.5], [4, 0]], "#61527c"),
    graphic([[-3, 3], [-3, 4.5], [3, 4.5], [3, 3]], "#61527c"),
    graphic([[-6, -5], [-6, 5], [-4, 8], [0, 9], [4, 8], [6, 5], [6, -5]], "#eae6fa"),
    graphic([[-8, -8], [-8, -5], [8, -5], [8, -8]], color),
    graphic(oval(0, 0, 11.5, 11.5), "#544270", "#ffffff"),
  ];
}

function marker(color: string, size: number) {
  return {
    type: "CIMVectorMarker", enable: true, size, anchorPointUnits: "Relative",
    frame: { xmin: -12, ymin: -12, xmax: 12, ymax: 12 },
    // Unlike symbolLayers, graphics within a marker are painted back to front.
    markerGraphics: (color === garden ? tree() : site(color)).reverse(),
    scaleSymbolsProportionally: true, respectFrame: true,
  };
}

// CIM draws topmost layers first. All widths are cartographic points, not ground metres.
function symbol(type: string, symbolLayers: object[], primitiveOverrides: object[] = []) {
  return { type: "cim", data: { type: "CIMSymbolReference", symbol: { type, symbolLayers }, primitiveOverrides } };
}

function route(color: string, lit: boolean) {
  const park = color === garden;
  const bike = color === cycle;
  const layers: object[] = [];
  const overrides: object[] = [];
  const edge = park ? "#174322" : bike ? "#7e291f" : "#634832";
  function band(name: string, widths: number[], paint: string, dash?: number[]) {
    const [far, mid, near] = widths.map((n) => +(n * (lit ? 1.3 : 1)).toFixed(2));
    layers.push({
      ...stroke(paint, mid), primitiveName: name,
      ...(dash && { capStyle: "Butt", effects: [{ type: "CIMGeometricEffectDashes", dashTemplate: dash, lineDashEnding: "NoConstraint" }] }),
    });
    overrides.push({
      type: "CIMPrimitiveOverride", primitiveName: name, propertyName: "Width",
      valueExpressionInfo: {
        type: "CIMExpressionInfo", title: name, returnType: "Default",
        expression: `When($view.scale > 35000, ${far}, $view.scale > 6500, ${mid}, ${near})`,
      },
    });
  }
  if (park) {
    layers.push({
      ...marker(color, lit ? 21 : 16),
      rotation: 180,
      markerPlacement: { type: "CIMMarkerPlacementAtRatioPositions", positionArray: [0.5], angleToLine: false },
    });
  }
  if (bike) band("stripe", [0, .65, 1], "#fff9eb", [5, 4]);
  if (park) band("foliage", [1, 2, 4], "#b9e86b", [2.5, 2]);
  if (!park && !bike) band("joints", [0, 0, 3.5], "#c6a979", [.55, 3.5]);
  band("surface", park ? [3, 5, 9] : bike ? [1.8, 3.6, 6.5] : [1, 1.8, 4], color);
  band("edge", park ? [4.6, 7, 11] : bike ? [3, 5, 8] : [1.6, 2.8, 5.2], edge);
  if (lit) layers.push(stroke("#ffe15c", park ? 17 : bike ? 13 : 10));
  return symbol("CIMLineSymbol", layers, overrides);
}

export function ecoSymbol(family: Family, color: string, lit: boolean) {
  if (family === "polyline" && [garden, cycle, walk].includes(color)) return route(color, lit);
  if (color !== military && color !== cemetery) return;
  if (family === "point") return symbol("CIMPointSymbol", [marker(color, 18)]);
  if (family !== "polygon") return;
  const edge = color === military ? "#45542c" : "#4d3a68";
  return symbol("CIMPolygonSymbol", [
    {
      ...marker(color, lit ? 20 : 15),
      markerPlacement: { type: "CIMMarkerPlacementPolygonCenter", method: "OnPolygon", clipAtBoundary: false },
    },
    stroke(lit ? "#ffea61" : color, lit ? 2.4 : 1.45),
    stroke(edge, lit ? 4 : 2.9),
    {
      type: "CIMHatchFill", enable: true, separation: 7, rotation: color === military ? 45 : -45,
      lineSymbol: { type: "CIMLineSymbol", symbolLayers: [stroke(color, .65, .55)] },
    },
    fill(color, lit ? .46 : .26),
  ]);
}
