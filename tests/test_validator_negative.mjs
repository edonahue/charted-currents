#!/usr/bin/env node
/**
 * tests/test_validator_negative.mjs
 *
 * Negative tests proving that validatePublishedData detects and rejects
 * invalid schemas, missing files, broken referential links, and unauthorized rights states.
 *
 * Usage: node tests/test_validator_negative.mjs
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { validatePublishedData } from "../scripts/validate-published-data.mjs";

console.log("=== Running Publication Validator Negative Tests ===");

const sourceDataDir = path.resolve(process.cwd(), "public", "data");
let passedTests = 0;
let failedTests = 0;

function assert(condition, testName) {
  if (condition) {
    console.log(`[PASS] ${testName}`);
    passedTests++;
  } else {
    console.error(`[FAIL] ${testName}`);
    failedTests++;
  }
}

function createTempDataCopy() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cc-val-neg-"));
  for (const file of fs.readdirSync(sourceDataDir)) {
    fs.copyFileSync(path.join(sourceDataDir, file), path.join(tmpDir, file));
  }
  return tmpDir;
}

// Test 1: Missing manifest.json fails
{
  const tmpDir = createTempDataCopy();
  fs.unlinkSync(path.join(tmpDir, "manifest.json"));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails on missing required file (manifest.json)");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 2: Source record referencing nonexistent source_id fails
{
  const tmpDir = createTempDataCopy();
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  sources.source_records[0].source_id = "src_nonexistent_fake_source";
  fs.writeFileSync(path.join(tmpDir, "sources.json"), JSON.stringify(sources));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when source_record references nonexistent source_id");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 3: Assertion referencing nonexistent source_record_id fails
{
  const tmpDir = createTempDataCopy();
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  sources.assertions[0].source_record_id = "sr_nonexistent_record";
  fs.writeFileSync(path.join(tmpDir, "sources.json"), JSON.stringify(sources));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when assertion references nonexistent source_record_id");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 4: Ship occurrence referencing nonexistent assertion ID fails
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  entities.ship_occurrences[0].assertion_ids.push("ast_fake_nonexistent");
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when ship occurrence references nonexistent assertion ID");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 5: Source with unknown_review_required rights posture fails
{
  const tmpDir = createTempDataCopy();
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  sources.sources[0].rights_posture = "unknown_review_required";
  fs.writeFileSync(path.join(tmpDir, "sources.json"), JSON.stringify(sources));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when a source has 'unknown_review_required' rights posture");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 6: Route claiming is_track_observed: true fails
{
  const tmpDir = createTempDataCopy();
  const routes = JSON.parse(fs.readFileSync(path.join(tmpDir, "routes.geojson"), "utf8"));
  routes.features[0].properties.is_track_observed = true;
  fs.writeFileSync(path.join(tmpDir, "routes.geojson"), JSON.stringify(routes));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when route feature claims is_track_observed === true");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 7: Invalid inspection_state on source record fails
{
  const tmpDir = createTempDataCopy();
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  sources.source_records[0].inspection_state = "unverified_speculation";
  fs.writeFileSync(path.join(tmpDir, "sources.json"), JSON.stringify(sources));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when source record has invalid inspection_state");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 8: Nonexistent upstream_archive_source_id fails
{
  const tmpDir = createTempDataCopy();
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  sources.source_records[0].upstream_archive_source_id = "src_fake_archive";
  fs.writeFileSync(path.join(tmpDir, "sources.json"), JSON.stringify(sources));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when upstream_archive_source_id does not exist");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 9: Attestation referencing nonexistent source_record_id fails
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  entities.places[0].attestations = [
    {
      raw_name: "Fake Name",
      evidence_layer: "scholarly_dataset_value",
      language: "es",
      attestation_relationship: "source_transcription",
      source_record_id: "sr_fake_nonexistent_record"
    }
  ];
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when attestation references nonexistent source_record_id");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 10: Invalid evidence_layer on attestation fails
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  entities.places[0].attestations = [
    {
      raw_name: "Fake Name",
      evidence_layer: "synthetic_conjecture",
      language: "es",
      attestation_relationship: "source_transcription",
      source_record_id: entities.ship_occurrences[0].source_record_id
    }
  ];
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when attestation has invalid evidence_layer");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 11: Person occurrence referencing nonexistent source_record_id fails
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  entities.person_occurrences[0].source_record_id = "sr_nonexistent_person_record";
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when person occurrence references nonexistent source_record_id");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 12: Fleet convoy referencing nonexistent source_record_id fails
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  const crespoOcc = entities.ship_occurrences.find(o => o.fleet_convoy);
  crespoOcc.fleet_convoy.source_record_id = "sr_nonexistent_fleet_record";
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when fleet_convoy references nonexistent source_record_id");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 13: Person resolution edge referencing nonexistent person fails
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  const pEdge = entities.entity_resolution_edges.find(e => e.target_entity_id.startsWith("person_"));
  pEdge.target_entity_id = "person_nonexistent_target";
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when person resolution edge references nonexistent person target");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 14: Ship occurrence containing synthetic raw_construction_place Unknown fails
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  entities.ship_occurrences[0].raw_construction_place = "Unknown";
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when ship occurrence contains synthetic 'Unknown' construction place");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 15: Person referencing nonexistent occurrence ID fails
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  entities.persons[0].occurrence_ids.push("occ_person_fake_nonexistent");
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when person references nonexistent occurrence ID");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 16: Invalid attestation_relationship on attestation fails
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  entities.places[0].attestations = [
    {
      raw_name: "Fake Name",
      evidence_layer: "scholarly_dataset_value",
      language: "es",
      attestation_relationship: "fabricated_relationship",
      source_record_id: entities.ship_occurrences[0].source_record_id
    }
  ];
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when attestation has invalid attestation_relationship");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 17: Derived assertion missing source_assertion_id fails
{
  const tmpDir = createTempDataCopy();
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  const derivedAst = sources.assertions.find(a => a.derived_value !== undefined);
  delete derivedAst.source_assertion_id;
  fs.writeFileSync(path.join(tmpDir, "sources.json"), JSON.stringify(sources));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when derived assertion lacks source_assertion_id");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 18: Derived assertion containing raw_value fails
{
  const tmpDir = createTempDataCopy();
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  const derivedAst = sources.assertions.find(a => a.derived_value !== undefined);
  derivedAst.raw_value = "Masquerading raw value";
  fs.writeFileSync(path.join(tmpDir, "sources.json"), JSON.stringify(sources));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when derived assertion contains raw_value");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 19: Goods occurrence referencing nonexistent ship_occurrence_id fails
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  entities.goods_occurrences[0].ship_occurrence_id = "occ_ship_fake_nonexistent";
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when goods occurrence references nonexistent ship_occurrence_id");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 20: Ethical boundary: representation of enslaved persons as commercial goods fails validator
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  entities.goods_occurrences[0].commodity_ref_key = 11;
  entities.goods_occurrences[0].recorded_commodity_label = "Esclavo";
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails on ethical boundary violation when goods represent enslaved persons");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 21: Missing dataset_context.json fails
{
  const tmpDir = createTempDataCopy();
  fs.unlinkSync(path.join(tmpDir, "dataset_context.json"));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails on missing required file (dataset_context.json)");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 22: Dataset context containing forbidden semantic phrase (e.g. 'ships sailed') fails validator
{
  const tmpDir = createTempDataCopy();
  const dsContext = JSON.parse(fs.readFileSync(path.join(tmpDir, "dataset_context.json"), "utf8"));
  dsContext.places["place_havana"].coverage_caveat = "28 ships sailed through Havana in 1650-1730";
  fs.writeFileSync(path.join(tmpDir, "dataset_context.json"), JSON.stringify(dsContext));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when dataset context contains forbidden phrase ('ships sailed')");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 23: Dataset context referencing nonexistent canonical place fails validator
{
  const tmpDir = createTempDataCopy();
  const dsContext = JSON.parse(fs.readFileSync(path.join(tmpDir, "dataset_context.json"), "utf8"));
  dsContext.places["place_nonexistent_fake"] = { ...dsContext.places["place_havana"] };
  fs.writeFileSync(path.join(tmpDir, "dataset_context.json"), JSON.stringify(dsContext));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when dataset context references nonexistent canonical place");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 24: Dataset context place with invalid status ('unrecorded') fails validator
{
  const tmpDir = createTempDataCopy();
  const dsContext = JSON.parse(fs.readFileSync(path.join(tmpDir, "dataset_context.json"), "utf8"));
  dsContext.places["place_port_royal"].status = "unrecorded";
  fs.writeFileSync(path.join(tmpDir, "dataset_context.json"), JSON.stringify(dsContext));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when dataset context place has obsolete status ('unrecorded')");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 25: Unmapped place with non-null periods fails validator
{
  const tmpDir = createTempDataCopy();
  const dsContext = JSON.parse(fs.readFileSync(path.join(tmpDir, "dataset_context.json"), "utf8"));
  dsContext.places["place_port_royal"].periods = { ...dsContext.places["place_havana"].periods };
  fs.writeFileSync(path.join(tmpDir, "dataset_context.json"), JSON.stringify(dsContext));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when unmapped place has non-null periods object");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 26: Mapped place with union arithmetic mismatch fails validator
{
  const tmpDir = createTempDataCopy();
  const dsContext = JSON.parse(fs.readFileSync(path.join(tmpDir, "dataset_context.json"), "utf8"));
  // Break arithmetic: total = 29 instead of 28
  dsContext.places["place_havana"].periods["all"].total_records = 29;
  fs.writeFileSync(path.join(tmpDir, "dataset_context.json"), JSON.stringify(dsContext));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when mapped place violates union arithmetic");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 27: Mapped place with counterpart self-reference fails validator
{
  const tmpDir = createTempDataCopy();
  const dsContext = JSON.parse(fs.readFileSync(path.join(tmpDir, "dataset_context.json"), "utf8"));
  dsContext.places["place_havana"].periods["all"].top_counterparts.push({
    crespo_lugar_id: 498,
    source_label: "La Habana",
    total_records: 1,
    recorded_as_destination: 1,
    recorded_as_origin: 0,
  });
  fs.writeFileSync(path.join(tmpDir, "dataset_context.json"), JSON.stringify(dsContext));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when counterpart references the place itself");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 28: Prohibited phrase ('same_port_return') fails validator
{
  const tmpDir = createTempDataCopy();
  const dsContext = JSON.parse(fs.readFileSync(path.join(tmpDir, "dataset_context.json"), "utf8"));
  dsContext.places["place_havana"].coverage_caveat = "Same_port_return observed.";
  fs.writeFileSync(path.join(tmpDir, "dataset_context.json"), JSON.stringify(dsContext));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when prohibited phrase ('same_port_return') is present");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 29: Nonexistent recorded_origin_place_id fails validator
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  const occ = entities.ship_occurrences.find((o) => o.id === "occ_ship_nostra_seniora_380");
  occ.recorded_origin_place_id = "place_nonexistent_xyz";
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when recorded_origin_place_id does not exist");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 30: Both recorded_origin_place_id and recorded_voyage_origin on ship occurrence fails validator
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  const occ = entities.ship_occurrences.find((o) => o.id === "occ_ship_nostra_seniora_380");
  occ.recorded_voyage_origin = "Cádiz";
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when both recorded_origin_place_id and recorded_voyage_origin are populated");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 31: Non-commercial component claiming host_public_domain fails validator
{
  const tmpDir = createTempDataCopy();
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  const naSrc = sources.sources.find((s) => s.id === "src_na_2_22_24_sailing_letters");
  naSrc.component_rights = [
    {
      component: "digitized_scans",
      rights_state: "non_commercial_link_only",
      hosting_policy: "host_public_domain",
    },
  ];
  fs.writeFileSync(path.join(tmpDir, "sources.json"), JSON.stringify(sources));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when non_commercial_link_only component claims host_public_domain");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 32: Invalid component_rights component enum fails validator
{
  const tmpDir = createTempDataCopy();
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  const naSrc = sources.sources.find((s) => s.id === "src_na_2_22_24_sailing_letters");
  naSrc.component_rights = [
    {
      component: "unreviewed_blob",
      rights_state: "public_domain",
      hosting_policy: "publish_derived",
    },
  ];
  fs.writeFileSync(path.join(tmpDir, "sources.json"), JSON.stringify(sources));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when component_rights has invalid component enum");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 33: Person occurrence dropping year_end_as_recorded for a YYYY-YYYY year assertion fails validator
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  const po = entities.person_occurrences.find((p) => p.id === "occ_person_crespo_6087_master");
  delete po.year_end_as_recorded;
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when person_occurrence truncates YYYY-YYYY recorded year range");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 34: Invalid commodity_facet on routes.geojson display edge fails validator
{
  const tmpDir = createTempDataCopy();
  const routes = JSON.parse(fs.readFileSync(path.join(tmpDir, "routes.geojson"), "utf8"));
  routes.features[0].properties.commodity_facets = ["fictitious_spice"];
  fs.writeFileSync(path.join(tmpDir, "routes.geojson"), JSON.stringify(routes));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when route display edge has invalid commodity_facet enum");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 35: Route commodity_facets out of sync with constituent vessel goods_occurrences fails validator
{
  const tmpDir = createTempDataCopy();
  const routes = JSON.parse(fs.readFileSync(path.join(tmpDir, "routes.geojson"), "utf8"));
  const target = routes.features.find((f) => Array.isArray(f.properties.commodity_facets) && f.properties.commodity_facets.length === 0);
  target.properties.commodity_facets = ["cacao"];
  fs.writeFileSync(path.join(tmpDir, "routes.geojson"), JSON.stringify(routes));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when route commodity_facets claim cargo not in constituent vessels");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 36: Cross-voyage fabricated commodity_year_tokens (e.g. indigo:1706 on Curaçao -> Amsterdam) fails validator
{
  const tmpDir = createTempDataCopy();
  const routes = JSON.parse(fs.readFileSync(path.join(tmpDir, "routes.geojson"), "utf8"));
  const curAms = routes.features.find((f) => f.id === "display_edge_place_curacao_place_amsterdam");
  curAms.properties.commodity_year_tokens = [...(curAms.properties.commodity_year_tokens || []), "indigo:1706"];
  fs.writeFileSync(path.join(tmpDir, "routes.geojson"), JSON.stringify(routes));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when commodity_year_tokens conflate period and cargo from different constituent voyages");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 37: Coercing carrier_classification (FLOTA 189 Barco Holandés) with synthetic commander_display or into entities.convoys fails validator
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  const occ = entities.ship_occurrences.find((o) => o.id === "occ_ship_crespo_4493");
  occ.fleet_convoy.commander_display = "Dutch Carrier Context";
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when carrier_classification coerces synthetic commander_display");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 38: Convoy referencing nonexistent vessel_id or dataset_linked_navio_row_count < vessel_ids.length fails validator
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  entities.convoys[0].vessel_ids.push("ship_nonexistent_ghost");
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when convoy references nonexistent constituent vessel_id");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 39: Display edge referencing nonexistent person_id in constituent_person_ids fails validator
{
  const tmpDir = createTempDataCopy();
  const routes = JSON.parse(fs.readFileSync(path.join(tmpDir, "routes.geojson"), "utf8"));
  routes.features[0].properties.constituent_person_ids = ["person_nonexistent_ghost"];
  fs.writeFileSync(path.join(tmpDir, "routes.geojson"), JSON.stringify(routes));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when route display edge references nonexistent person_id");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 40: Missing or malformed corrections.json entry fails validator
{
  const tmpDir = createTempDataCopy();
  const corr = JSON.parse(fs.readFileSync(path.join(tmpDir, "corrections.json"), "utf8"));
  corr.corrections[0].summary = "";
  fs.writeFileSync(path.join(tmpDir, "corrections.json"), JSON.stringify(corr));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when corrections.json entry has empty summary");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 41: Ethical boundary rejects TIPOMERCANCIA key 146 (Esclavo) even without literal "esclavo" text
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  entities.goods_occurrences[0].commodity_ref_key = 146;
  entities.goods_occurrences[0].recorded_commodity_label = "Persona";
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails on TIPOMERCANCIA key 146 ethical violation");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 42: wreck_site with named_area_only or withheld_sensitive cannot publish non-null coordinates
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  const srId = sources.source_records[0].id;
  const astId = sources.assertions[0].id;
  entities.wreck_sites = [
    {
      id: "wreck_site_test_sensitive",
      site_name: "Sensitive Site Test",
      publication_precision: "named_area_only",
      publication_geometry: [-80.3, 27.4],
      public_location_summary: "Offshore Florida",
      location_policy: "Area only",
      managing_authority: "State of Florida",
      source_record_id: srId,
      assertion_ids: [astId],
    },
  ];
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when named_area_only wreck_site includes publication_geometry");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 43: wreck_site cannot contain forbidden private coordinate fields
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  entities.wreck_sites = [
    {
      id: "wreck_site_test_private",
      site_name: "Private Coords Leak Test",
      publication_precision: "withheld_sensitive",
      publication_geometry: null,
      observed_geometry_private_or_source: [-80.3, 27.4],
      public_location_summary: "Withheld",
      location_policy: "Withheld",
      managing_authority: "State of Florida",
      source_record_id: sources.source_records[0].id,
      assertion_ids: [sources.assertions[0].id],
    },
  ];
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when wreck_site exposes observed_geometry_private_or_source");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 44: ship_loss_event referencing nonexistent ship_id fails validator
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  entities.ship_loss_events = [
    {
      id: "loss_test_bad_ship",
      ship_id: "ship_nonexistent_ghost",
      loss_kind: "shipwreck",
      evidence_state: "documented",
      recorded_date_display: "1715",
      reported_region_label: "Florida coast",
      raw_incidence_text: "Wrecked",
      source_record_id: sources.source_records[0].id,
      assertion_ids: [sources.assertions[0].id],
    },
  ];
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when ship_loss_event references nonexistent ship_id");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 45: ship_wreck_resolution with invalid resolution_state fails validator
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  entities.wreck_sites = [
    {
      id: "wreck_site_test_ok",
      site_name: "Test Preserve",
      publication_precision: "named_area_only",
      publication_geometry: null,
      public_location_summary: "Offshore Florida",
      location_policy: "Area only",
      managing_authority: "State of Florida",
      source_record_id: sources.source_records[0].id,
      assertion_ids: [sources.assertions[0].id],
    },
  ];
  entities.ship_wreck_resolutions = [
    {
      id: "res_test_bad_state",
      wreck_site_id: "wreck_site_test_ok",
      ship_id: entities.ships[0].id,
      resolution_state: "certain_guess",
      evidence_basis: "Name match",
      resolver: "test",
      reviewed_at: "2026-12-14",
      source_record_id: sources.source_records[0].id,
      assertion_ids: [sources.assertions[0].id],
    },
  ];
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when ship_wreck_resolution has invalid resolution_state");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 46: museum_object with prohibited commercial valuation fields fails validator
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  entities.museum_objects = [
    {
      id: "obj_test_treasure_price",
      holding_institution: "Public Museum",
      custody_note: "State repository loan",
      accession_or_catalog_id: "ACC-1",
      title: "Copper Kettle Fragment",
      estimated_value: "$50,000",
      source_record_id: sources.source_records[0].id,
      assertion_ids: [sources.assertions[0].id],
    },
  ];
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when museum_object contains estimated_value");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 47: object_relation referencing nonexistent target_id fails validator
{
  const tmpDir = createTempDataCopy();
  const entities = JSON.parse(fs.readFileSync(path.join(tmpDir, "entities.json"), "utf8"));
  const sources = JSON.parse(fs.readFileSync(path.join(tmpDir, "sources.json"), "utf8"));
  entities.museum_objects = [
    {
      id: "obj_test_valid",
      holding_institution: "Public Museum",
      custody_note: "State repository loan",
      accession_or_catalog_id: "ACC-2",
      title: "Ship Bell Fragment",
      source_record_id: sources.source_records[0].id,
      assertion_ids: [sources.assertions[0].id],
    },
  ];
  entities.object_relations = [
    {
      id: "rel_test_dangling_target",
      object_id: "obj_test_valid",
      relation_kind: "recovered_from_wreck_site",
      target_id: "wreck_site_nonexistent",
      evidence_state: "documented",
      source_record_id: sources.source_records[0].id,
      assertion_ids: [sources.assertions[0].id],
    },
  ];
  fs.writeFileSync(path.join(tmpDir, "entities.json"), JSON.stringify(entities));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when object_relation references nonexistent target_id");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// Test 48: Cross-occurrence cargo attribution on multi-leg vessel route (tobacco on Happy Return Falmouth -> New York) fails validator
{
  const tmpDir = createTempDataCopy();
  const routes = JSON.parse(fs.readFileSync(path.join(tmpDir, "routes.geojson"), "utf8"));
  const falNy = routes.features.find((f) => f.id === "display_edge_place_falmouth_place_new_york");
  falNy.properties.commodity_facets = ["tobacco"];
  falNy.properties.commodity_year_tokens = ["tobacco:1687"];
  fs.writeFileSync(path.join(tmpDir, "routes.geojson"), JSON.stringify(routes));
  const result = validatePublishedData(tmpDir, true);
  assert(result.valid === false && result.errorCount > 0, "Validator fails when route borrows commodity facet from a sibling voyage occurrence");
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`\nNegative Test Summary: ${passedTests} passed, ${failedTests} failed.`);
process.exit(failedTests > 0 ? 1 : 0);
