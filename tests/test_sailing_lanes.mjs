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

const { projectSeaLaneFeatureCollection } = loadTs("../src/lib/map/sailingLanes.ts");
const routes = JSON.parse(readFileSync(new URL("../public/data/routes.geojson", import.meta.url), "utf8"));

function pointInBox(pt, [minLon, minLat, maxLon, maxLat]) {
  return pt[0] >= minLon && pt[0] <= maxLon && pt[1] >= minLat && pt[1] <= maxLat;
}

function segmentIntersectsBox(a, b, box) {
  for (let s = 0; s <= 5; s++) {
    const u = s / 5;
    if (pointInBox([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], box)) return true;
  }
  return false;
}

// 1. Direct chords mode preserves exact 2-coordinate features & epistemic flags
const direct = projectSeaLaneFeatureCollection(routes, "direct_chords");
assert.equal(direct.features.length, routes.features.length);
for (let i = 0; i < direct.features.length; i++) {
  assert.equal(direct.features[i].geometry.coordinates.length, 2);
  assert.equal(direct.features[i].properties.is_track_observed, false);
  assert.equal(direct.features[i].properties.geometry_kind, "endpoints_only");
}

// 2. Sea lanes mode projects all 54 edges cleanly with exact pinned endpoints
const lanes = projectSeaLaneFeatureCollection(routes, "sea_lanes");
const byId = new Map(lanes.features.map((f) => [f.id, f]));
assert.equal(lanes.features.length, routes.features.length);

for (let i = 0; i < lanes.features.length; i++) {
  const src = routes.features[i];
  const feat = lanes.features[i];
  const coords = feat.geometry.coordinates;
  assert.ok(coords.length >= 3, `${feat.id} should project >= 3 sea-lane coordinates (got ${coords.length})`);
  assert.ok(coords.every(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat)), `${feat.id} has non-finite coords`);
  assert.ok(Math.abs(coords[0][0] - src.geometry.coordinates[0][0]) < 1e-6, `${feat.id} origin lon altered`);
  assert.ok(Math.abs(coords[0][1] - src.geometry.coordinates[0][1]) < 1e-6, `${feat.id} origin lat altered`);
  assert.ok(Math.abs(coords.at(-1)[0] - src.geometry.coordinates[1][0]) < 1e-6, `${feat.id} dest lon altered`);
  assert.ok(Math.abs(coords.at(-1)[1] - src.geometry.coordinates[1][1]) < 1e-6, `${feat.id} dest lat altered`);
  assert.equal(feat.properties.is_track_observed, false, `${feat.id} must remain is_track_observed=false`);
  assert.equal(feat.properties.geometry_kind, "endpoints_only", `${feat.id} preserves source geometry_kind`);
}

// 3. Amsterdam -> Cádiz clears France & Spain overland interior and rounds Cape Finisterre / St. Vincent
const amsCadiz = byId.get("display_edge_place_amsterdam_place_cadiz").geometry.coordinates;
const minLonAmsCadiz = Math.min(...amsCadiz.map((p) => p[0]));
assert.ok(minLonAmsCadiz < -9.0, `Amsterdam->Cadiz must route west of Iberia (minLon=${minLonAmsCadiz})`);
assert.ok(amsCadiz.every((p) => !pointInBox(p, [-4.0, 39.5, 2.5, 47.0])), "Amsterdam->Cadiz must avoid interior France/Castile");

// 4. Asymmetric Atlantic wind-gyre separation: Cádiz->Havana (trade winds) vs Havana->St Malo (Florida Straits / westerlies)
const cadizHavana = byId.get("display_edge_place_cadiz_place_havana").geometry.coordinates;
const havanaStMalo = byId.get("display_edge_place_havana_place_st_malo").geometry.coordinates;
const cadizMidAtlanticLats = cadizHavana.filter((p) => p[0] <= -25 && p[0] >= -50).map((p) => p[1]);
const stMaloNorthLats = havanaStMalo.filter((p) => p[0] <= -25 && p[0] >= -65).map((p) => p[1]);
assert.ok(cadizMidAtlanticLats.length > 0 && Math.max(...cadizMidAtlanticLats) < 33.5, "Westbound Cadiz->Havana uses southerly trade belt");
assert.ok(stMaloNorthLats.length > 0 && Math.max(...stMaloNorthLats) > 33.5, "Eastbound Havana->St Malo uses Gulf Stream / northerly westerlies");
assert.ok(cadizHavana.every((p) => !pointInBox(p, [-83.8, 20.5, -75.2, 22.3])), "Cadiz->Havana clears interior Cuba");
assert.ok(havanaStMalo.every((p) => !pointInBox(p, [-83.8, 20.5, -75.2, 22.3])), "Havana->St Malo clears interior Cuba");

// 5. Mediterranean transit via Strait of Gibraltar
const cartagenaMarseille = byId.get("display_edge_place_cartagena_place_marseille").geometry.coordinates;
assert.ok(cartagenaMarseille.some((p) => pointInBox(p, [-6.5, 35.4, -4.2, 36.6])), "Cartagena->Marseille passes through Strait of Gibraltar");
assert.ok(cartagenaMarseille.every((p) => !pointInBox(p, [-5.0, 38.2, 0.0, 42.5])), "Cartagena->Marseille must not cross interior Spain");

// 6. Hispaniola interior clearance on Curaçao -> Amsterdam & La Guaira -> Seville
for (const edgeId of ["display_edge_place_curacao_place_amsterdam", "display_edge_place_la_guaira_place_seville"]) {
  const coords = byId.get(edgeId).geometry.coordinates;
  assert.ok(coords.every((p) => !pointInBox(p, [-72.0, 18.6, -69.0, 19.7])), `${edgeId} clears interior Hispaniola`);
}

// 7. Regression coverage for coastal overshoot prevention (Codex PR #36 P2)
// 7a. Bristol / Bideford channels clear Devon & West Cornwall offshore via Land's End approach
for (const edgeId of [
  "display_edge_place_bristol_place_antigua",
  "display_edge_place_antigua_place_bristol",
  "display_edge_place_bristol_place_barbados",
  "display_edge_place_nevis_place_bristol",
  "display_edge_place_south_carolina_place_biddeford",
]) {
  const coords = byId.get(edgeId).geometry.coordinates;
  assert.ok(
    coords.every((p) => !pointInBox(p, [-4.65, 50.35, -2.90, 51.00]) && !pointInBox(p, [-5.68, 50.08, -4.65, 50.45])),
    `${edgeId} must clear interior Devon & West Cornwall`,
  );
  assert.ok(
    coords.some((p) => p[0] <= -5.75 && p[1] >= 49.5 && p[1] <= 51.0),
    `${edgeId} must round Lands End offshore`,
  );
}

// 7b. Outbound Cádiz departures never hook east inland behind Cádiz
for (const feat of lanes.features) {
  if (feat.properties.origin_place_id !== "place_cadiz") continue;
  const interior = feat.geometry.coordinates.slice(1, -1);
  assert.ok(
    interior.every((p) => !pointInBox(p, [-6.25, 36.40, -5.30, 37.20])),
    `${feat.id} must depart Cádiz offshore SW rather than hooking east inland`,
  );
}

// 7c. Iberian return arrivals clear Portugal & SW Andalusia coastlines offshore
for (const edgeId of [
  "display_edge_place_veracruz_place_cadiz",
  "display_edge_place_caracas_place_cadiz",
  "display_edge_place_portobelo_place_cadiz",
  "display_edge_place_cartagena_place_marseille",
]) {
  const coords = byId.get(edgeId).geometry.coordinates;
  assert.ok(
    coords.every((p) => !pointInBox(p, [-9.25, 36.70, -5.55, 41.80])),
    `${edgeId} must clear interior SW Iberia / Portugal`,
  );
}

// 7d. Eastern Cuba (Oriente) & Santo Domingo Caribbean clearance
for (const edgeId of [
  "display_edge_place_cartagena_place_marseille",
  "display_edge_place_portobelo_place_cadiz",
  "display_edge_place_st_domingo_place_nantes",
  "display_edge_place_st_domingo_place_rochelle",
]) {
  const coords = byId.get(edgeId).geometry.coordinates;
  assert.ok(
    coords.every((p) => !pointInBox(p, [-76.80, 19.95, -74.25, 21.10])),
    `${edgeId} must clear Eastern Cuba (Oriente)`,
  );
}
const cadizSantoDomingo = byId.get("display_edge_place_cadiz_place_santo_domingo").geometry.coordinates;
assert.ok(
  cadizSantoDomingo.slice(1, -1).every((p) => !pointInBox(p, [-72.80, 18.25, -68.45, 19.75])),
  "display_edge_place_cadiz_place_santo_domingo must clear eastern Hispaniola offshore",
);

// 7e. Mediterranean corridor clears Ibiza, Mallorca, and Menorca on all consecutive segments
const medCoords = byId.get("display_edge_place_cartagena_place_marseille").geometry.coordinates;
for (let i = 0; i < medCoords.length - 1; i++) {
  const segA = medCoords[i];
  const segB = medCoords[i + 1];
  assert.ok(
    !segmentIntersectsBox(segA, segB, [2.30, 39.20, 3.55, 40.00]),
    `display_edge_place_cartagena_place_marseille segment ${i} (${segA} -> ${segB}) crosses Mallorca`,
  );
  assert.ok(
    !segmentIntersectsBox(segA, segB, [1.15, 38.65, 1.65, 39.15]),
    `display_edge_place_cartagena_place_marseille segment ${i} (${segA} -> ${segB}) crosses Ibiza/Formentera`,
  );
  assert.ok(
    !segmentIntersectsBox(segA, segB, [3.78, 39.80, 4.24, 40.08]),
    `display_edge_place_cartagena_place_marseille segment ${i} (${segA} -> ${segB}) crosses Menorca`,
  );
}

// 7f. Campeche western offshore approach & St. Augustine Florida clearance
for (const edgeId of [
  "display_edge_place_cadiz_place_campeche",
  "display_edge_place_campeche_place_amsterdam",
]) {
  const coords = byId.get(edgeId).geometry.coordinates;
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-90.20, 18.50, -87.10, 21.30]),
      `${edgeId} segment ${i} (${coords[i]} -> ${coords[i + 1]}) crosses Yucatán Peninsula`,
    );
  }
}
const havanaStAug = byId.get("display_edge_place_havana_place_st_augustine").geometry.coordinates;
for (let i = 0; i < havanaStAug.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(havanaStAug[i], havanaStAug[i + 1], [-81.70, 25.30, -80.15, 29.80]),
    `display_edge_place_havana_place_st_augustine segment ${i} (${havanaStAug[i]} -> ${havanaStAug[i + 1]}) crosses Florida peninsula`,
  );
}

// 7g. Packet 36 open-water coastal clearances (Bay of Honduras, Brest, Seville-Veracruz, Suriname-Barbados)
for (const edgeId of [
  "display_edge_place_cadiz_place_honduras",
  "display_edge_place_brest_place_martinique",
  "display_edge_place_seville_place_veracruz",
  "display_edge_place_suriname_place_barbados",
]) {
  const feat = byId.get(edgeId);
  assert.ok(feat, `Packet 36 display edge ${edgeId} must be compiled and projected`);
  assert.ok(feat.geometry.coordinates.length >= 2, `${edgeId} must have >= 2 vertices`);
}
const cadizHonduras = byId.get("display_edge_place_cadiz_place_honduras").geometry.coordinates;
for (let i = 0; i < cadizHonduras.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(cadizHonduras[i], cadizHonduras[i + 1], [-84.50, 19.90, -74.50, 22.90]),
    `display_edge_place_cadiz_place_honduras segment ${i} crosses Cuba`,
  );
  assert.ok(
    !segmentIntersectsBox(cadizHonduras[i], cadizHonduras[i + 1], [-90.20, 18.50, -87.10, 21.30]),
    `display_edge_place_cadiz_place_honduras segment ${i} crosses Yucatán Peninsula`,
  );
}
const brestMartinique = byId.get("display_edge_place_brest_place_martinique").geometry.coordinates;
for (let i = 0; i < brestMartinique.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(brestMartinique[i], brestMartinique[i + 1], [-9.25, 36.70, -5.55, 41.80]),
    `display_edge_place_brest_place_martinique segment ${i} crosses Iberian interior`,
  );
}

// 7h. Packet 38 Western Atlantic coastal & Irish Sea clearances (Boston -> Amsterdam, Montserrat -> Liverpool, Guadeloupe -> Nantes)
for (const edgeId of [
  "display_edge_place_boston_place_amsterdam",
  "display_edge_place_montserrat_place_liverpool",
  "display_edge_place_guadeloupe_place_nantes",
]) {
  const feat = byId.get(edgeId);
  assert.ok(feat, `Packet 38 display edge ${edgeId} must be compiled and projected`);
  assert.ok(feat.geometry.coordinates.length >= 3, `${edgeId} must project >= 3 coordinates`);
}
const bostonAms = byId.get("display_edge_place_boston_place_amsterdam").geometry.coordinates;
for (let i = 0; i < bostonAms.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(bostonAms[i], bostonAms[i + 1], [-70.65, 41.55, -69.98, 42.10]),
    `display_edge_place_boston_place_amsterdam segment ${i} crosses Cape Cod interior`,
  );
}
const montLiv = byId.get("display_edge_place_montserrat_place_liverpool").geometry.coordinates;
for (let i = 0; i < montLiv.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(montLiv[i], montLiv[i + 1], [-4.80, 51.45, -3.10, 53.30]),
    `display_edge_place_montserrat_place_liverpool segment ${i} crosses Wales interior`,
  );
  assert.ok(
    !segmentIntersectsBox(montLiv[i], montLiv[i + 1], [-5.68, 50.08, -4.65, 50.45]),
    `display_edge_place_montserrat_place_liverpool segment ${i} crosses West Cornwall interior`,
  );
}

// 7i. Packet 39 Western Atlantic (Falmouth <-> New York -> Amsterdam) & French Caribbean clearances
for (const edgeId of [
  "display_edge_place_falmouth_place_new_york",
  "display_edge_place_new_york_place_amsterdam",
  "display_edge_place_st_domingo_place_le_havre",
  "display_edge_place_bordeaux_place_st_domingo",
  "display_edge_place_st_domingo_place_st_malo",
]) {
  const feat = byId.get(edgeId);
  assert.ok(feat, `Packet 39 display edge ${edgeId} must be compiled and projected`);
  assert.ok(feat.geometry.coordinates.length >= 3, `${edgeId} must project >= 3 coordinates`);
}
const falNy = byId.get("display_edge_place_falmouth_place_new_york").geometry.coordinates;
for (let i = 0; i < falNy.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(falNy[i], falNy[i + 1], [-70.65, 41.55, -69.98, 42.10]),
    `display_edge_place_falmouth_place_new_york segment ${i} crosses Cape Cod interior`,
  );
  assert.ok(
    !segmentIntersectsBox(falNy[i], falNy[i + 1], [-5.68, 50.18, -4.90, 50.45]),
    `display_edge_place_falmouth_place_new_york segment ${i} crosses Cornwall interior north of Falmouth`,
  );
}
const nyAms = byId.get("display_edge_place_new_york_place_amsterdam").geometry.coordinates;
for (let i = 0; i < nyAms.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(nyAms[i], nyAms[i + 1], [-70.65, 41.55, -69.98, 42.10]),
    `display_edge_place_new_york_place_amsterdam segment ${i} crosses Cape Cod interior`,
  );
  assert.ok(
    !segmentIntersectsBox(nyAms[i], nyAms[i + 1], [-4.60, 47.65, -1.60, 48.65]),
    `display_edge_place_new_york_place_amsterdam segment ${i} crosses Brittany interior`,
  );
}

// 7j. Packet 40 Chesapeake (Virginia/Maryland -> British ports) & Martinique sea-lane clearances
for (const edgeId of [
  "display_edge_place_virginia_place_dartmouth",
  "display_edge_place_virginia_place_bristol",
  "display_edge_place_maryland_place_plymouth",
  "display_edge_place_le_havre_place_martinique",
  "display_edge_place_martinique_place_st_malo",
]) {
  const feat = byId.get(edgeId);
  assert.ok(feat, `Packet 40 display edge ${edgeId} must be compiled and projected`);
  assert.ok(feat.geometry.coordinates.length >= 3, `${edgeId} must project >= 3 coordinates`);
}
const vaBr = byId.get("display_edge_place_virginia_place_bristol").geometry.coordinates;
for (let i = 0; i < vaBr.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(vaBr[i], vaBr[i + 1], [-76.35, 35.15, -75.48, 36.25]),
    `display_edge_place_virginia_place_bristol segment ${i} crosses Outer Banks / Cape Hatteras interior`,
  );
  assert.ok(
    !segmentIntersectsBox(vaBr[i], vaBr[i + 1], [-5.68, 50.08, -4.65, 50.45]),
    `display_edge_place_virginia_place_bristol segment ${i} crosses West Cornwall interior`,
  );
}
const mdPly = byId.get("display_edge_place_maryland_place_plymouth").geometry.coordinates;
for (let i = 0; i < mdPly.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(mdPly[i], mdPly[i + 1], [-75.95, 37.15, -75.35, 38.45]),
    `display_edge_place_maryland_place_plymouth segment ${i} crosses Delmarva Peninsula`,
  );
}

// 7k. Packet 41 Dunkirk Flanders Corridor (Dunkirk <-> Martinique / Saint-Domingue) clearances
for (const edgeId of [
  "display_edge_place_dunkirk_place_martinique",
  "display_edge_place_st_domingo_place_dunkirk",
]) {
  const feat = byId.get(edgeId);
  assert.ok(feat, `Packet 41 display edge ${edgeId} must be compiled and projected`);
  assert.ok(feat.geometry.coordinates.length >= 3, `${edgeId} must project >= 3 coordinates`);
}
const dunkMart = byId.get("display_edge_place_dunkirk_place_martinique").geometry.coordinates;
for (let i = 0; i < dunkMart.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(dunkMart[i], dunkMart[i + 1], [-1.80, 51.10, 0.90, 52.30]),
    `display_edge_place_dunkirk_place_martinique segment ${i} crosses Kent/Southern England interior`,
  );
  assert.ok(
    !segmentIntersectsBox(dunkMart[i], dunkMart[i + 1], [-4.60, 47.65, -1.60, 48.65]),
    `display_edge_place_dunkirk_place_martinique segment ${i} crosses Brittany interior`,
  );
}

// 7l. Packet 42 Basque Biscay / Cantabrian clearances (Bilbao & San Sebastián)
for (const edgeId of [
  "display_edge_place_bilbao_place_bristol",
  "display_edge_place_bilbao_place_amsterdam",
  "display_edge_place_bilbao_place_london",
  "display_edge_place_san_sebastian_place_cadiz",
  "display_edge_place_bristol_place_san_sebastian",
  "display_edge_place_amsterdam_place_san_sebastian",
  "display_edge_place_cadiz_place_dunkirk",
]) {
  const feat = byId.get(edgeId);
  assert.ok(feat, `Packet 42 display edge ${edgeId} must be compiled and projected`);
  assert.ok(feat.geometry.coordinates.length >= 3, `${edgeId} must project >= 3 coordinates`);
}
const bilBristol = byId.get("display_edge_place_bilbao_place_bristol").geometry.coordinates;
for (let i = 0; i < bilBristol.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(bilBristol[i], bilBristol[i + 1], [-4.60, 47.65, -1.60, 48.65]),
    `display_edge_place_bilbao_place_bristol segment ${i} crosses Brittany interior`,
  );
}
const ssCadiz = byId.get("display_edge_place_san_sebastian_place_cadiz").geometry.coordinates;
for (let i = 0; i < ssCadiz.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(ssCadiz[i], ssCadiz[i + 1], [-8.80, 38.00, -1.80, 43.00]),
    `display_edge_place_san_sebastian_place_cadiz segment ${i} crosses Iberian Peninsula interior`,
  );
}

// 7m. Packet 43 Canarias, Cumaná, Trinidad & Boston-London open-water clearances
for (const edgeId of [
  "display_edge_place_canarias_place_bristol",
  "display_edge_place_san_sebastian_place_canarias",
  "display_edge_place_cadiz_place_cumana",
  "display_edge_place_cadiz_place_trinidad",
  "display_edge_place_boston_place_london",
]) {
  const feat = byId.get(edgeId);
  assert.ok(feat, `Packet 43 display edge ${edgeId} must be compiled and projected`);
  assert.ok(feat.geometry.coordinates.length >= 3, `${edgeId} must project >= 3 coordinates`);
}
const canBristol = byId.get("display_edge_place_canarias_place_bristol").geometry.coordinates;
for (let i = 0; i < canBristol.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(canBristol[i], canBristol[i + 1], [-8.80, 38.00, -1.80, 43.00]),
    `display_edge_place_canarias_place_bristol segment ${i} crosses Iberian Peninsula interior`,
  );
}
const cadCumana = byId.get("display_edge_place_cadiz_place_cumana").geometry.coordinates;
for (let i = 0; i < cadCumana.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(cadCumana[i], cadCumana[i + 1], [-70.50, 7.50, -64.50, 10.10]),
    `display_edge_place_cadiz_place_cumana segment ${i} crosses Venezuelan interior`,
  );
}
const cadTrinidad = byId.get("display_edge_place_cadiz_place_trinidad").geometry.coordinates;
for (let i = 0; i < cadTrinidad.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(cadTrinidad[i], cadTrinidad[i + 1], [-61.60, 10.68, -60.95, 10.81]),
    `display_edge_place_cadiz_place_trinidad segment ${i} crosses Northern Range of Trinidad`,
  );
}

// 7n. Packet 44 Gibraltar, Exeter & Santa Marta open-water coastal clearances
for (const edgeId of [
  "display_edge_place_bristol_place_gibraltar",
  "display_edge_place_gibraltar_place_bristol",
  "display_edge_place_plymouth_place_gibraltar",
  "display_edge_place_exeter_place_cadiz",
  "display_edge_place_exeter_place_san_sebastian",
  "display_edge_place_canarias_place_santa_marta",
  "display_edge_place_santa_marta_place_san_sebastian",
  "display_edge_place_cadiz_place_santa_marta",
]) {
  const feat = byId.get(edgeId);
  assert.ok(feat, `Packet 44 display edge ${edgeId} must be compiled and projected`);
  assert.ok(feat.geometry.coordinates.length >= 3, `${edgeId} must project >= 3 coordinates`);
}
for (const gibEdgeId of [
  "display_edge_place_bristol_place_gibraltar",
  "display_edge_place_gibraltar_place_bristol",
  "display_edge_place_plymouth_place_gibraltar",
]) {
  const coords = byId.get(gibEdgeId).geometry.coordinates;
  assert.ok(
    coords.some((p) => pointInBox(p, [-5.68, 35.85, -5.32, 36.10])),
    `${gibEdgeId} must pass through Gibraltar Bay / Strait offshore`,
  );
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-5.70, 36.02, -5.48, 36.22]),
      `${gibEdgeId} segment ${i} crosses Tarifa headland`,
    );
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-5.34, 36.11, -5.20, 36.30]),
      `${gibEdgeId} segment ${i} crosses Rock of Gibraltar east coast`,
    );
  }
}
for (const exEdgeId of ["display_edge_place_exeter_place_cadiz", "display_edge_place_exeter_place_san_sebastian"]) {
  const coords = byId.get(exEdgeId).geometry.coordinates;
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-4.10, 50.22, -3.50, 50.48]),
      `${exEdgeId} segment ${i} crosses Torbay / South Hams`,
    );
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-2.55, 50.50, -2.35, 50.65]),
      `${exEdgeId} segment ${i} crosses Portland Bill`,
    );
  }
}
for (const smEdgeId of [
  "display_edge_place_canarias_place_santa_marta",
  "display_edge_place_santa_marta_place_san_sebastian",
  "display_edge_place_cadiz_place_santa_marta",
]) {
  const coords = byId.get(smEdgeId).geometry.coordinates;
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-74.15, 10.60, -72.90, 11.34]),
      `${smEdgeId} segment ${i} crosses Sierra Nevada de Santa Marta / Tayrona`,
    );
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-72.90, 11.30, -71.30, 12.46]),
      `${smEdgeId} segment ${i} crosses Guajira Peninsula`,
    );
  }
}

// 7o. Packet 45 Santa Cruz de Tenerife, Málaga & Southampton open-water coastal clearances
for (const edgeId of [
  "display_edge_place_santa_cruz_de_tenerife_place_bristol",
  "display_edge_place_amsterdam_place_santa_cruz_de_tenerife",
  "display_edge_place_santa_cruz_de_tenerife_place_la_guaira",
  "display_edge_place_santa_cruz_de_tenerife_place_marseille",
  "display_edge_place_bristol_place_malaga",
  "display_edge_place_cadiz_place_malaga",
  "display_edge_place_texel_place_malaga",
  "display_edge_place_st_malo_place_malaga",
  "display_edge_place_malaga_place_southampton",
]) {
  const feat = byId.get(edgeId);
  assert.ok(feat, `Packet 45 display edge ${edgeId} must be compiled and projected`);
  assert.ok(feat.geometry.coordinates.length >= 3, `${edgeId} must project >= 3 coordinates`);
}
for (const tenEdgeId of [
  "display_edge_place_santa_cruz_de_tenerife_place_bristol",
  "display_edge_place_amsterdam_place_santa_cruz_de_tenerife",
  "display_edge_place_santa_cruz_de_tenerife_place_la_guaira",
  "display_edge_place_santa_cruz_de_tenerife_place_marseille",
]) {
  const coords = byId.get(tenEdgeId).geometry.coordinates;
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-16.82, 28.10, -16.32, 28.45]),
      `${tenEdgeId} segment ${i} crosses interior Tenerife`,
    );
  }
}
for (const malEdgeId of [
  "display_edge_place_bristol_place_malaga",
  "display_edge_place_cadiz_place_malaga",
  "display_edge_place_texel_place_malaga",
  "display_edge_place_st_malo_place_malaga",
]) {
  const coords = byId.get(malEdgeId).geometry.coordinates;
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-5.30, 36.55, -4.55, 36.85]),
      `${malEdgeId} segment ${i} crosses Andalusia coast`,
    );
  }
}
const malSo = byId.get("display_edge_place_malaga_place_southampton").geometry.coordinates;
for (let i = 0; i < malSo.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(malSo[i], malSo[i + 1], [-1.50, 50.58, -1.08, 50.72]),
    `display_edge_place_malaga_place_southampton segment ${i} crosses Isle of Wight`,
  );
  assert.ok(
    !segmentIntersectsBox(malSo[i], malSo[i + 1], [-1.68, 50.73, -1.42, 50.88]),
    `display_edge_place_malaga_place_southampton segment ${i} crosses New Forest / Hampshire mainland`,
  );
  assert.ok(
    !segmentIntersectsBox(malSo[i], malSo[i + 1], [-2.55, 50.50, -2.35, 50.65]),
    `display_edge_place_malaga_place_southampton segment ${i} crosses Portland Bill`,
  );
}

// 7p. Packet 46 Río Hacha, Margarita & Rotterdam open-water coastal clearances
for (const edgeId of [
  "display_edge_place_cadiz_place_rio_hacha",
  "display_edge_place_rio_hacha_place_santo_domingo",
  "display_edge_place_margarita_place_rio_hacha",
  "display_edge_place_rio_hacha_place_campeche",
  "display_edge_place_trinidad_place_margarita",
  "display_edge_place_margarita_place_cumana",
  "display_edge_place_san_sebastian_place_margarita",
  "display_edge_place_margarita_place_cartagena",
  "display_edge_place_rotterdam_place_falmouth",
  "display_edge_place_bristol_place_rotterdam",
  "display_edge_place_rotterdam_place_nantes",
  "display_edge_place_bordeaux_place_rotterdam",
  "display_edge_place_rotterdam_place_st_malo",
  "display_edge_place_dunkirk_place_rotterdam",
]) {
  const feat = byId.get(edgeId);
  assert.ok(feat, `Packet 46 display edge ${edgeId} must be compiled and projected`);
  assert.ok(feat.geometry.coordinates.length >= 3, `${edgeId} must project >= 3 coordinates`);
}
for (const rhEdgeId of [
  "display_edge_place_cadiz_place_rio_hacha",
  "display_edge_place_margarita_place_rio_hacha",
  "display_edge_place_rio_hacha_place_campeche",
  "display_edge_place_margarita_place_cartagena",
]) {
  const coords = byId.get(rhEdgeId).geometry.coordinates;
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-72.90, 11.30, -71.30, 12.46]),
      `${rhEdgeId} segment ${i} crosses Guajira Peninsula`,
    );
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-74.15, 10.60, -72.90, 11.34]),
      `${rhEdgeId} segment ${i} crosses Sierra Nevada / Tayrona coast`,
    );
  }
}
for (const margEdgeId of [
  "display_edge_place_trinidad_place_margarita",
  "display_edge_place_margarita_place_cumana",
  "display_edge_place_margarita_place_rio_hacha",
  "display_edge_place_margarita_place_cartagena",
]) {
  const coords = byId.get(margEdgeId).geometry.coordinates;
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-64.35, 10.97, -63.81, 11.17]),
      `${margEdgeId} segment ${i} crosses interior Isla de Margarita / eastern El Agua coastline`,
    );
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-64.05, 10.52, -62.00, 10.74]),
      `${margEdgeId} segment ${i} crosses Araya / Paria Peninsulas`,
    );
  }
}
for (const rotEdgeId of [
  "display_edge_place_rotterdam_place_falmouth",
  "display_edge_place_bristol_place_rotterdam",
  "display_edge_place_bordeaux_place_rotterdam",
  "display_edge_place_dunkirk_place_rotterdam",
]) {
  const coords = byId.get(rotEdgeId).geometry.coordinates;
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [3.50, 51.40, 4.35, 51.85]),
      `${rotEdgeId} segment ${i} crosses Zeeland / Goeree islands`,
    );
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [2.65, 51.08, 3.45, 51.38]),
      `${rotEdgeId} segment ${i} crosses Flanders coast`,
    );
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [4.20, 51.945, 4.46, 52.10]),
      `${rotEdgeId} segment ${i} crosses Midden-Delfland mainland north of Nieuwe Maas`,
    );
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [4.05, 51.78, 4.45, 51.88]),
      `${rotEdgeId} segment ${i} crosses Voorne-Putten mainland south of Nieuwe Maas`,
    );
  }
}

// 7q. Packet 47 Hamburg (Elbe), Jersey & Santiago de Cuba open-water coastal clearances
for (const edgeId of [
  "display_edge_place_amsterdam_place_hamburg",
  "display_edge_place_hamburg_place_malaga",
  "display_edge_place_cadiz_place_hamburg",
  "display_edge_place_hamburg_place_amsterdam",
  "display_edge_place_boston_place_hamburg",
  "display_edge_place_bordeaux_place_hamburg",
  "display_edge_place_jersey_place_southampton",
  "display_edge_place_canarias_place_santiago_de_cuba",
  "display_edge_place_santiago_de_cuba_place_canarias",
  "display_edge_place_cadiz_place_santiago_de_cuba",
]) {
  const feat = byId.get(edgeId);
  assert.ok(feat, `Packet 47 display edge ${edgeId} must be compiled and projected`);
  assert.ok(feat.geometry.coordinates.length >= 3, `${edgeId} must project >= 3 coordinates`);
}
for (const hamEdgeId of [
  "display_edge_place_amsterdam_place_hamburg",
  "display_edge_place_hamburg_place_malaga",
  "display_edge_place_cadiz_place_hamburg",
  "display_edge_place_hamburg_place_amsterdam",
  "display_edge_place_boston_place_hamburg",
  "display_edge_place_bordeaux_place_hamburg",
]) {
  const coords = byId.get(hamEdgeId).geometry.coordinates;
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [8.60, 53.30, 9.85, 53.54]),
      `${hamEdgeId} segment ${i} crosses Altes Land / Niedersachsen mainland south of Elbe`,
    );
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [8.60, 53.54, 9.25, 53.78]),
      `${hamEdgeId} segment ${i} crosses Hadeln / Kehdingen south bank of Lower Elbe`,
    );
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [6.80, 53.30, 8.55, 53.68]),
      `${hamEdgeId} segment ${i} crosses East Frisian coast`,
    );
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [8.95, 53.92, 10.20, 54.40]),
      `${hamEdgeId} segment ${i} crosses Dithmarschen / Schleswig-Holstein north of Elbe`,
    );
  }
}
const jerSo = byId.get("display_edge_place_jersey_place_southampton").geometry.coordinates;
for (let i = 0; i < jerSo.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(jerSo[i], jerSo[i + 1], [-2.23, 49.19, -2.02, 49.26]),
    `display_edge_place_jersey_place_southampton segment ${i} crosses Jersey interior`,
  );
  assert.ok(
    !segmentIntersectsBox(jerSo[i], jerSo[i + 1], [-1.95, 49.15, -1.20, 49.72]),
    `display_edge_place_jersey_place_southampton segment ${i} crosses Cotentin Peninsula`,
  );
}
for (const scEdgeId of [
  "display_edge_place_canarias_place_santiago_de_cuba",
  "display_edge_place_santiago_de_cuba_place_canarias",
  "display_edge_place_cadiz_place_santiago_de_cuba",
]) {
  const coords = byId.get(scEdgeId).geometry.coordinates;
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-76.80, 20.08, -74.25, 21.10]),
      `${scEdgeId} segment ${i} crosses Eastern Cuba interior north of Santiago bay`,
    );
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-75.55, 19.95, -74.25, 21.10]),
      `${scEdgeId} segment ${i} crosses Guantánamo / Cabo Maisí peninsula`,
    );
  }
}

// Packet 48: Sanlúcar de Barrameda (Guadalquivir), Lisbon (Tagus), Tolú (Morrosquillo) coastal clearances
const sanBr = byId.get("display_edge_place_sanlucar_de_barrameda_place_bristol").geometry.coordinates;
for (let i = 0; i < sanBr.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(sanBr[i], sanBr[i + 1], [-6.55, 36.82, -6.32, 37.10]),
    `display_edge_place_sanlucar_de_barrameda_place_bristol segment ${i} crosses Doñana north of Guadalquivir`,
  );
  assert.ok(
    !segmentIntersectsBox(sanBr[i], sanBr[i + 1], [-6.42, 36.60, -6.28, 36.74]),
    `display_edge_place_sanlucar_de_barrameda_place_bristol segment ${i} crosses Chipiona/Rota south of Guadalquivir`,
  );
}
for (const lisEdgeId of [
  "display_edge_place_amsterdam_place_lisbon",
  "display_edge_place_lisbon_place_amsterdam",
  "display_edge_place_lisbon_place_cadiz",
  "display_edge_place_bordeaux_place_lisbon",
  "display_edge_place_lisbon_place_san_sebastian",
  "display_edge_place_lisbon_place_rochelle",
  "display_edge_place_lisbon_place_london",
]) {
  const coords = byId.get(lisEdgeId).geometry.coordinates;
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-9.46, 38.74, -9.12, 38.98]),
      `${lisEdgeId} segment ${i} crosses Lisbon/Sintra peninsula north of Tagus`,
    );
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-9.24, 38.45, -8.90, 38.62]),
      `${lisEdgeId} segment ${i} crosses Almada/Setúbal peninsula south of Tagus`,
    );
  }
}
const portTolu = byId.get("display_edge_place_portobelo_place_tolu").geometry.coordinates;
for (let i = 0; i < portTolu.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(portTolu[i], portTolu[i + 1], [-76.10, 9.10, -75.62, 9.48]),
    `display_edge_place_portobelo_place_tolu segment ${i} crosses Sinú delta`,
  );
  assert.ok(
    !segmentIntersectsBox(portTolu[i], portTolu[i + 1], [-75.60, 9.80, -75.40, 10.30]),
    `display_edge_place_portobelo_place_tolu segment ${i} crosses Isla Barú / Cartagena coast`,
  );
}

// Packet 49: Orinoco/Trinidad, Bayamo/Cabo Cruz, Santoña/Cantabria coastal clearances
for (const oriEdgeId of [
  "display_edge_place_texel_place_orinoco",
  "display_edge_place_amsterdam_place_orinoco",
  "display_edge_place_orinoco_place_margarita",
  "display_edge_place_orinoco_place_bayamo",
]) {
  const coords = byId.get(oriEdgeId).geometry.coordinates;
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-61.55, 10.05, -60.95, 10.80]),
      `${oriEdgeId} segment ${i} crosses Trinidad interior`,
    );
  }
}
for (const bayEdgeId of [
  "display_edge_place_amsterdam_place_bayamo",
  "display_edge_place_orinoco_place_bayamo",
]) {
  const coords = byId.get(bayEdgeId).geometry.coordinates;
  for (let i = 0; i < coords.length - 1; i++) {
    assert.ok(
      !segmentIntersectsBox(coords[i], coords[i + 1], [-77.72, 19.82, -77.18, 20.18]),
      `${bayEdgeId} segment ${i} crosses Cabo Cruz / Granma peninsula`,
    );
  }
}
const sanEx = byId.get("display_edge_place_santona_place_exeter").geometry.coordinates;
for (let i = 0; i < sanEx.length - 1; i++) {
  assert.ok(
    !segmentIntersectsBox(sanEx[i], sanEx[i + 1], [-4.30, 43.10, -3.55, 43.42]),
    `display_edge_place_santona_place_exeter segment ${i} crosses Cantabrian coast west of Santoña`,
  );
}

// 8. Bidirectional separation across paired corridors
const pairedCorridors = [
  ["display_edge_place_nantes_place_martinique", "display_edge_place_martinique_place_nantes"],
  ["display_edge_place_la_guaira_place_curacao", "display_edge_place_curacao_place_la_guaira"],
  ["display_edge_place_havana_place_puerto_rico", "display_edge_place_puerto_rico_place_havana"],
  ["display_edge_place_bristol_place_antigua", "display_edge_place_antigua_place_bristol"],
  ["display_edge_place_london_place_antigua", "display_edge_place_antigua_place_london"],
  ["display_edge_place_bordeaux_place_martinique", "display_edge_place_martinique_place_bordeaux"],
  ["display_edge_place_rochelle_place_guadeloupe", "display_edge_place_guadeloupe_place_rochelle"],
];
for (const [aId, bId] of pairedCorridors) {
  const aMid = byId.get(aId).geometry.coordinates;
  const bMid = byId.get(bId).geometry.coordinates;
  const maxSep = Math.max(
    ...aMid.slice(1, -1).map((p) => Math.min(...bMid.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))),
  );
  assert.ok(maxSep > 0.08, `Bidirectional pair ${aId} vs ${bId} must separate laterally (maxSep=${maxSep})`);
}

console.log(`Maritime sea lanes: projected ${lanes.features.length} display edges, verified open-water clearances & bidirectional separation.`);
