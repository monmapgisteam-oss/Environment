import type { Feature, Geometry, Position } from "geojson";

const rad = Math.PI / 180;
const a = 6378137;
const f = 1 / 298.257223563;
const e2 = f * (2 - f);

// Local east/north scales on WGS84 at the midpoint of each urban segment.
// Web Mercator's Shape__Length and Shape__Area are not ground measurements.
function measurePath(path: Position[], ring: boolean) {
  if (path.length < (ring ? 3 : 2)) return NaN;
  const origin = path[0][0];
  let sum = 0;
  let [x, y] = ring ? path[path.length - 1] : path[0];
  for (let i = ring ? 0 : 1; i < path.length; i++) {
    const [lon, lat] = path[i];
    const phi = (lat + y) * rad / 2;
    const d = 1 - e2 * Math.sin(phi) ** 2;
    const east = a * rad * Math.cos(phi) / Math.sqrt(d);
    const north = a * rad * (1 - e2) / (d * Math.sqrt(d));
    const dy = (lat - y) * north;
    // Signed trapezoids for area, Euclidean lengths in the local tangent plane.
    sum += ring
      ? ((lon - origin) + (x - origin)) * east * dy / 2
      : Math.hypot((lon - x) * east, dy);
    x = lon;
    y = lat;
  }
  return Math.abs(sum);
}

function polygon(rings: Position[][]) {
  if (!rings.length) return NaN;
  return rings.reduce((m2, ring, i) => m2 + (i === 0 ? 1 : -1) * measurePath(ring, true), 0);
}

function measure(geometry: Geometry, family: string) {
  if (family === "Polyline") {
    if (geometry.type === "LineString") return measurePath(geometry.coordinates, false) / 1000;
    if (geometry.type === "MultiLineString")
      return geometry.coordinates.reduce((m, line) => m + measurePath(line, false), 0) / 1000;
  }
  if (family === "Polygon") {
    if (geometry.type === "Polygon") return polygon(geometry.coordinates);
    if (geometry.type === "MultiPolygon")
      return geometry.coordinates.reduce((m2, part) => m2 + polygon(part), 0);
  }
  if (family === "Point" && geometry.type === "Point") return 1;
  return NaN;
}

/** Index once so a year filter or map click only sums the matching records. */
export function ecoMeasures(features: readonly Feature[], family: string) {
  const byId = new Map<number, number>();
  for (const feature of features) {
    const id = Number(feature.id);
    const value = measure(feature.geometry, family);
    if (Number.isFinite(id) && Number.isFinite(value) && value >= 0) byId.set(id, value);
  }
  let total = 0;
  for (const value of byId.values()) total += value;
  return { total, byId };
}

export function ecoTotal(measures: ReturnType<typeof ecoMeasures>, count: number, ids?: ReadonlySet<number>) {
  let value = measures.total;
  let measured = measures.byId.size;
  if (ids) {
    value = 0;
    measured = 0;
    for (const id of ids) {
      const n = measures.byId.get(id);
      if (n == null) continue;
      value += n;
      measured++;
    }
  }
  const expected = ids?.size ?? count;
  return { value: !measured && expected ? null : value, measured, expected };
}
