import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function loadTs(relativePath) {
  const source = readFileSync(new URL(relativePath, import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const mod = { exports: {} };
  new Function("require", "module", "exports", compiled.outputText)(() => ({}), mod, mod.exports);
  return mod.exports;
}

const { buildRouteFocusConditions, buildRoutePaintStyle } = loadTs("../src/lib/map/routeStyle.ts");

// 1. Default unfiltered focus
const allFocus = buildRouteFocusConditions({ id: "all", startYear: 1650, endYear: 1730 }, { id: "all" });
assert.equal(allFocus.filterActive, false);
assert.equal(allFocus.commodityActive, false);
assert.equal(allFocus.inFocusCondition, true);
const defaultStyle = buildRoutePaintStyle({ selection: null, ...allFocus });
assert.equal(defaultStyle.lineColor, "#694d38");
assert.deepEqual(defaultStyle.lineOpacity, ["case", true, 0.34, 0.04]);
assert.equal(defaultStyle.directionOpacity, 0, "default map at rest hides route direction chevrons");

// 2. Combined period + commodity filter uses constituent tokens (no cross-voyage false match)
const combined = buildRouteFocusConditions({ id: "1702-1712", startYear: 1702, endYear: 1712 }, { id: "indigo" });
assert.equal(combined.filterActive, true);
assert.equal(combined.commodityActive, true);
assert.equal(combined.inFocusCondition[0], "any");
assert.ok(JSON.stringify(combined.inFocusCondition).includes("indigo:1702"));
assert.ok(JSON.stringify(combined.inFocusCondition).includes("indigo:1712"));
assert.ok(!JSON.stringify(combined.inFocusCondition).includes("member_years"), "combined filter must not OR separate period and cargo");

// 3. Port and Event -> Port highlight origin/destination endpoints
const portStyle = buildRoutePaintStyle({ selection: { kind: "port", id: "place_havana" }, ...allFocus });
assert.ok(JSON.stringify(portStyle.lineOpacity).includes("place_havana"));
assert.ok(JSON.stringify(portStyle.directionOpacity).includes("0.85"));
const eventStyle = buildRoutePaintStyle({
  selection: { kind: "event", id: "ev_1692" },
  eventPlaceId: "place_port_royal",
  ...allFocus,
});
assert.ok(JSON.stringify(eventStyle.lineOpacity).includes("place_port_royal"));

// 4. Ship, Person, Convoy, and Voyage highlights
for (const [kind, id, field] of [
  ["ship", "ship_crespo_5888", "constituent_vessel_ids"],
  ["person", "person_jose_castano_1676", "constituent_person_ids"],
  ["convoy", "convoy_crespo_flota_141", "constituent_convoy_ids"],
  ["voyage", "route_group_place_la_guaira_place_seville", "route_group_id"],
]) {
  const st = buildRoutePaintStyle({ selection: { kind, id }, ...allFocus });
  const serialized = JSON.stringify(st);
  assert.ok(serialized.includes(id), `${kind} highlight should include ${id}`);
  assert.ok(serialized.includes(field), `${kind} highlight should target ${field}`);
  assert.ok(serialized.includes("#c85a32"), `${kind} highlight should accent #c85a32`);
  assert.ok(JSON.stringify(st.directionOpacity).includes("0.88"), `${kind} highlight reveals midpoint chevrons`);
}

console.log("Route paint policy: focus conditions, port/event endpoints, and vessel/person/convoy/voyage highlights passed.");
