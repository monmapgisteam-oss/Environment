import assert from "node:assert/strict";
import { test } from "node:test";
import { ecoMeasures, ecoTotal } from "../src/lib/eco-metrics.ts";

const feature = (id, type, coordinates) => ({ id, geometry: { type, coordinates } });
const line = [[106.9, 47.9], [106.91, 47.9]];
const ring = [...line, [106.91, 47.91], [106.9, 47.91], line[0]];
const hole = ring.map(([x, y]) => [(x + 106.905) / 2, (y + 47.905) / 2]);

test("ground km in Ulaanbaatar, no connecting segments between routes", () => {
  const measures = ecoMeasures([
    feature(1, "LineString", line),
    feature(2, "MultiLineString", [line, line.map(([x, y]) => [x + 0.5, y])]),
  ], "Polyline");
  assert.ok(Math.abs(measures.total - 3 * 0.747695) < 0.00001);
  assert.equal(ecoTotal(measures, 2, new Set([1])).value, measures.byId.get(1));
  assert.equal(ecoTotal(measures, 2, new Set()).value, 0);
});

test("m² exclude holes independently of ring direction and sum multipart areas", () => {
  const area = ecoMeasures([feature(1, "Polygon", [ring])], "Polygon").total;
  assert.ok(Math.abs(area - 831270) < 2);
  const result = ecoMeasures([
    feature(2, "Polygon", [ring, hole]),
    feature(3, "MultiPolygon", [[hole.toReversed()], [ring.toReversed()]]),
  ], "Polygon");
  assert.ok(Math.abs(result.total - 2 * area) < 0.001);
});

test("missing geometry does not become a zero measurement", () => {
  const measures = ecoMeasures([feature(1, "LineString", line), feature(2, "LineString", [])], "Polyline");
  assert.equal(ecoTotal(measures, 2).measured, 1);
  assert.equal(ecoTotal(measures, 2, new Set([2])).value, null);
  assert.equal(ecoMeasures([feature(3, "Point", line[0])], "Point").total, 1);
});
