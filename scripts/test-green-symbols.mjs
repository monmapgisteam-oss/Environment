import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { GREEN } from "../src/lib/unelgee-layers.ts";

// Resolve the app's TypeScript paths when running directly under Node.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) specifier = new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href;
    if (specifier === "./vegetation-tile") specifier += ".ts";
    return next(specifier, context);
  },
});
const { greenColorFor, greenLegend, greenSymbol } = await import("../src/components/unelgee/green-symbols.ts");
hooks.deregister();

const info = {
  set: GREEN, id: "B11_nogoon_baiguulamj", geometry: "Polygon",
  fields: [
    { name: "niit_mod", alias: "Trees", type: "Integer" },
    { name: "lawn", alias: "Зүлэг, м²", type: "Double" },
    { name: "tsetseg", alias: "Flowers", type: "Double" },
  ],
};
const color = greenColorFor(info);
const park = greenColorFor({ ...info, id: "B11_tsetserlegt_hureelen", fields: [] });
const colors = Array.from({ length: 8 }, (_, mask) => color({
  niit_mod: mask & 1, lawn: mask & 2 ? 1.5 : 0, tsetseg: mask & 4 ? 0.25 : 0,
}));

test("GREEN stats identify all eight tree, lawn and flower combinations by name or alias", () => {
  assert.equal(new Set(colors).size, 8);
  assert.equal(color({ niit_mod: 12, lawn: 32, tsetseg: 4 }), colors[7]);
  assert.ok(!colors.includes(park()));
});

test("absent, zero, invalid and negative values do not imply vegetation", () => {
  assert.equal(color(), colors[0]);
  for (const value of [null, "", "unknown", -1, NaN, Infinity]) {
    assert.equal(color({ niit_mod: value, lawn: value, tsetseg: value }), colors[0]);
  }
  assert.equal(color({ niit_mod: -2, lawn: 3 }), colors[2]);
  const text = greenColorFor({ ...info, fields: [{ ...info.fields[0], type: "String" }] });
  assert.equal(text({ niit_mod: "12" }), colors[0]);
  assert.equal(greenColorFor({ ...info, id: "B13_bichilgarden" }), undefined);
  assert.equal(greenSymbol("polygon", "#123456", false), undefined);
  assert.equal(greenSymbol("polyline", colors[7], false), undefined);
  assert.equal(greenSymbol("point", colors[7], false), undefined);
});

test("mixed plots report only the present materials in the legend", () => {
  const features = [{ properties: { c: color({ niit_mod: 1, tsetseg: 4 }) } }];
  const items = greenLegend({ type: "FeatureCollection", features })[info.id];
  assert.deepEqual(items.map((i) => i.key).sort(), ["flower", "trees"]);
});

test("all green spaces and parks have selectable CIM symbols without a browser", () => {
  for (const c of [...colors, park()]) {
    const symbol = greenSymbol("polygon", c, false);
    assert.equal(symbol.type, "cim");
    assert.equal(symbol.data.symbol.type, "CIMPolygonSymbol");
    assert.notDeepEqual(greenSymbol("polygon", c, true), symbol);
  }
});
