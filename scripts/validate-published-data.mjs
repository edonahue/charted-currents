#!/usr/bin/env node
/**
 * scripts/validate-published-data.mjs
 *
 * Deterministic relational schema and referential integrity validator for Charted Currents.
 * Runs in CI and local verification to enforce publication contracts.
 *
 * Usage: node scripts/validate-published-data.mjs [customDataDir]
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const targetDir = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(process.cwd(), "public", "data");

const REQUIRED_FILES = [
  "manifest.json",
  "ports.geojson",
  "routes.geojson",
  "entities.json",
  "events.json",
  "sources.json",
  "coverage.json",
  "corrections.json",
  "dataset_context.json",
];

const VALID_INSPECTION_STATES = new Set([
  "dataset_record_inspected",
  "digital_content_inspected",
  "metadata_only",
  "upstream_cited_only",
]);

const VALID_EVIDENCE_LAYERS = new Set([
  "historical_document_text",
  "archival_catalogue_metadata",
  "scholarly_dataset_value",
  "historical_map_label",
  "modern_authority_label",
  "project_editorial_label",
]);

const VALID_ATTESTATION_LANGUAGES = new Set([
  "en",
  "es",
  "fr",
  "nl",
  "la",
  "mul",
  "und",
]);

const VALID_ATTESTATION_RELATIONSHIPS = new Set([
  "source_transcription",
  "editorial_normalization",
  "modern_preferred_label",
  "historical_variant",
  "catalogue_title_variant",
]);

const VALID_RIGHTS_COMPONENTS = new Set([
  "finding_aid_metadata",
  "dataset_factual_rows",
  "digitized_scans",
  "cartographic_raster",
  "archival_manuscript",
  "published_transcription",
  "institutional_heritage_record",
]);

const VALID_LOSS_KINDS = new Set([
  "shipwreck",
  "grounding",
  "hurricane_loss",
  "fire",
  "sunk",
  "missing",
  "abandoned",
  "destroyed",
]);

const VALID_PUBLICATION_PRECISIONS = new Set([
  "exact_public",
  "generalized_public",
  "named_area_only",
  "withheld_sensitive",
]);

const VALID_WRECK_RESOLUTION_STATES = new Set([
  "documented_identity",
  "probable_match",
  "unresolved",
  "rejected_match",
]);

const VALID_OBJECT_RELATION_KINDS = new Set([
  "recovered_from_wreck_site",
  "associated_with_ship",
  "depicts_ship",
  "commemorates_ship",
  "document_from_or_about_ship",
]);

const FORBIDDEN_WRECK_PRIVATE_KEYS = [
  "observed_geometry_private_or_source",
  "private_coordinates",
  "master_site_file_coords",
  "exact_coordinates",
];

const FORBIDDEN_VALUATION_KEYS = [
  "estimated_value",
  "treasure_value",
  "auction_value",
  "market_value",
];

const VALID_COMPONENT_RIGHTS_STATES = new Set([
  "cc0_public_domain",
  "public_domain",
  "open_data_commons_dbcl",
  "open_access_research",
  "non_commercial_link_only",
  "restricted_upstream",
]);

const VALID_HOSTING_POLICIES = new Set([
  "publish_derived",
  "host_public_domain",
  "link_only_do_not_host",
  "upstream_reference_only",
]);

export function validatePublishedData(dataDir = targetDir, isSilent = false) {
  let errorCount = 0;

  function log(msg) {
    if (!isSilent) console.log(msg);
  }

  function assert(condition, message) {
    if (!condition) {
      if (!isSilent) console.error(`[ERROR] ${message}`);
      errorCount++;
    }
  }

  log(`=== Validating Published Historical Data (${dataDir}) ===`);

  // Check file existence
  for (const file of REQUIRED_FILES) {
    const filePath = path.join(dataDir, file);
    assert(fs.existsSync(filePath), `Required published artifact missing: ${file}`);
  }

  if (errorCount > 0) {
    return { valid: false, errorCount };
  }

  // 1. Sources JSON
  const sourcesData = JSON.parse(fs.readFileSync(path.join(dataDir, "sources.json"), "utf8"));
  assert(Array.isArray(sourcesData.sources) && sourcesData.sources.length > 0, "sources.json missing sources array");
  assert(Array.isArray(sourcesData.source_records) && sourcesData.source_records.length > 0, "sources.json missing source_records array");
  assert(Array.isArray(sourcesData.assertions) && sourcesData.assertions.length > 0, "sources.json missing assertions array");

  const sourceIds = new Set();
  for (const src of sourcesData.sources || []) {
    assert(typeof src.id === "string", "Source missing id");
    assert(!sourceIds.has(src.id), `Duplicate source ID: ${src.id}`);
    sourceIds.add(src.id);
    assert(typeof src.title === "string", `Source ${src.id} missing title`);
    assert(typeof src.holding_institution === "string", `Source ${src.id} missing holding_institution`);
    assert(typeof src.rights_posture === "string", `Source ${src.id} missing rights_posture`);
    assert(src.rights_posture !== "unknown_review_required", `Source ${src.id} cannot be unknown_review_required`);
    if (src.component_rights !== undefined) {
      assert(Array.isArray(src.component_rights) && src.component_rights.length > 0, `Source ${src.id} component_rights must be a non-empty array`);
      for (const cr of src.component_rights || []) {
        assert(VALID_RIGHTS_COMPONENTS.has(cr.component), `Source ${src.id} has invalid component_rights component: ${cr.component}`);
        assert(VALID_COMPONENT_RIGHTS_STATES.has(cr.rights_state), `Source ${src.id} has invalid component_rights rights_state: ${cr.rights_state}`);
        assert(VALID_HOSTING_POLICIES.has(cr.hosting_policy), `Source ${src.id} has invalid component_rights hosting_policy: ${cr.hosting_policy}`);
        if (cr.rights_state === "non_commercial_link_only" || cr.rights_state === "restricted_upstream") {
          assert(
            cr.hosting_policy === "link_only_do_not_host" || cr.hosting_policy === "upstream_reference_only",
            `Source ${src.id} component '${cr.component}' with rights_state '${cr.rights_state}' cannot use hosting_policy '${cr.hosting_policy}'`
          );
        }
      }
    }
  }

  const sourceRecordIds = new Set();
  for (const sr of sourcesData.source_records || []) {
    assert(typeof sr.id === "string", "Source record missing id");
    assert(!sourceRecordIds.has(sr.id), `Duplicate source record ID: ${sr.id}`);
    sourceRecordIds.add(sr.id);
    assert(sourceIds.has(sr.source_id), `Source record ${sr.id} references nonexistent source_id ${sr.source_id}`);
    assert(typeof sr.record_type === "string", `Source record ${sr.id} missing record_type`);
    assert(typeof sr.native_identifier === "string", `Source record ${sr.id} missing native_identifier`);
    assert(VALID_INSPECTION_STATES.has(sr.inspection_state), `Source record ${sr.id} has invalid inspection_state: ${sr.inspection_state}`);

    if (sr.upstream_archive_source_id) {
      assert(sourceIds.has(sr.upstream_archive_source_id), `Source record ${sr.id} references nonexistent upstream_archive_source_id ${sr.upstream_archive_source_id}`);
    }
  }

  for (const sr of sourcesData.source_records || []) {
    if (sr.parent_ship_record_id) {
      assert(sourceRecordIds.has(sr.parent_ship_record_id), `Source record ${sr.id} references nonexistent parent_ship_record_id ${sr.parent_ship_record_id}`);
    }
  }

  const assertionIds = new Set();
  for (const ast of sourcesData.assertions || []) {
    assert(typeof ast.id === "string", "Assertion missing id");
    assert(!assertionIds.has(ast.id), `Duplicate assertion ID: ${ast.id}`);
    assertionIds.add(ast.id);
    assert(sourceRecordIds.has(ast.source_record_id), `Assertion ${ast.id} references nonexistent source_record_id ${ast.source_record_id}`);
    assert(typeof ast.field === "string", `Assertion ${ast.id} missing field`);
  }

  for (const ast of sourcesData.assertions || []) {
    if (ast.derived_value !== undefined) {
      assert(typeof ast.derived_value === "string", `Derived assertion ${ast.id} derived_value must be string`);
      assert(ast.raw_value === undefined, `Derived assertion ${ast.id} cannot contain raw_value (cannot masquerade as raw transcription)`);
      assert(typeof ast.derivation_method === "string" && ast.derivation_method.length > 0, `Derived assertion ${ast.id} missing derivation_method`);
      assert(typeof ast.source_assertion_id === "string" && ast.source_assertion_id.length > 0, `Derived assertion ${ast.id} missing source_assertion_id`);
      assert(assertionIds.has(ast.source_assertion_id), `Derived assertion ${ast.id} references nonexistent source_assertion_id: ${ast.source_assertion_id}`);
    }
  }

  // 2. Entities JSON
  const entities = JSON.parse(fs.readFileSync(path.join(dataDir, "entities.json"), "utf8"));
  assert(Array.isArray(entities.ship_occurrences) && entities.ship_occurrences.length > 0, "entities.json missing ship_occurrences");
  assert(Array.isArray(entities.crew_occurrences) && entities.crew_occurrences.length > 0, "entities.json missing crew_occurrences");
  assert(Array.isArray(entities.ships) && entities.ships.length > 0, "entities.json missing ships array");
  assert(Array.isArray(entities.entity_resolution_edges) && entities.entity_resolution_edges.length > 0, "entities.json missing entity_resolution_edges");
  assert(Array.isArray(entities.places) && entities.places.length > 0, "entities.json missing places array");

  function validateAttestations(parentType, parentId, attestations) {
    if (!attestations) return;
    assert(Array.isArray(attestations), `${parentType} ${parentId} attestations must be an array`);
    for (const att of attestations) {
      assert(typeof att.raw_name === "string" && att.raw_name.trim().length > 0, `${parentType} ${parentId} attestation missing raw_name`);
      assert(VALID_EVIDENCE_LAYERS.has(att.evidence_layer), `${parentType} ${parentId} attestation has invalid evidence_layer: ${att.evidence_layer}`);
      assert(VALID_ATTESTATION_LANGUAGES.has(att.language), `${parentType} ${parentId} attestation has invalid language: ${att.language}`);
      assert(VALID_ATTESTATION_RELATIONSHIPS.has(att.attestation_relationship), `${parentType} ${parentId} attestation has invalid relationship: ${att.attestation_relationship}`);
      assert(sourceRecordIds.has(att.source_record_id), `${parentType} ${parentId} attestation references nonexistent source_record_id ${att.source_record_id}`);
    }
  }

  const placeIds = new Set();
  for (const p of entities.places || []) {
    assert(typeof p.id === "string", "Place missing id");
    assert(!placeIds.has(p.id), `Duplicate place ID: ${p.id}`);
    placeIds.add(p.id);
    assert(typeof p.canonical_name === "string", `Place ${p.id} missing canonical_name`);
    assert(Array.isArray(p.coordinates) && p.coordinates.length === 2, `Place ${p.id} invalid coordinates`);
    validateAttestations("Place", p.id, p.attestations);
    for (const astId of p.source_assertion_ids || []) {
      assert(assertionIds.has(astId), `Place ${p.id} references nonexistent assertion ${astId}`);
    }
  }

  const shipOccIds = new Set();
  for (const occ of entities.ship_occurrences || []) {
    assert(typeof occ.id === "string", "Ship occurrence missing id");
    assert(!shipOccIds.has(occ.id), `Duplicate ship occurrence ID: ${occ.id}`);
    shipOccIds.add(occ.id);
    assert(sourceRecordIds.has(occ.source_record_id), `Ship occurrence ${occ.id} references nonexistent source_record_id ${occ.source_record_id}`);
    assert(occ.raw_construction_place !== "Unknown", `Ship occurrence ${occ.id} contains synthetic sentinel 'Unknown' for raw_construction_place`);
    assert(Array.isArray(occ.assertion_ids) && occ.assertion_ids.length > 0, `Ship occurrence ${occ.id} missing assertion_ids`);
    validateAttestations("ShipOccurrence", occ.id, occ.attestations);
    for (const astId of occ.assertion_ids || []) {
      assert(assertionIds.has(astId), `Ship occurrence ${occ.id} references nonexistent assertion ${astId}`);
    }

    if (occ.recorded_origin_place_id) {
      assert(placeIds.has(occ.recorded_origin_place_id), `Ship occurrence ${occ.id} references nonexistent recorded_origin_place_id ${occ.recorded_origin_place_id}`);
      assert(
        !occ.recorded_voyage_origin,
        `Ship occurrence ${occ.id} has recorded_origin_place_id but also specifies recorded_voyage_origin; recorded origins must not be treated as voyage departures`
      );
    }

    // Validate structured fleet convoy context if present
    if (occ.fleet_convoy) {
      const fc = occ.fleet_convoy;
      const cKind = fc.convoy_kind || "historical_convoy";
      assert(
        cKind === "historical_convoy" || cKind === "carrier_classification",
        `Ship occurrence ${occ.id} fleet_convoy has invalid convoy_kind: ${fc.convoy_kind}`
      );
      assert(typeof fc.native_fleet_id === "number", `Ship occurrence ${occ.id} fleet_convoy missing native_fleet_id`);
      assert(sourceRecordIds.has(fc.source_record_id), `Ship occurrence ${occ.id} fleet_convoy references nonexistent source_record_id ${fc.source_record_id}`);
      assert(Array.isArray(fc.assertion_ids) && fc.assertion_ids.length > 0, `Ship occurrence ${occ.id} fleet_convoy missing assertion_ids`);
      for (const astId of fc.assertion_ids || []) {
        assert(assertionIds.has(astId), `Ship occurrence ${occ.id} fleet_convoy references nonexistent assertion ${astId}`);
      }
      assert(typeof fc.fleet_title === "string" && fc.fleet_title.length > 0, `Ship occurrence ${occ.id} fleet_convoy missing fleet_title`);
      if (cKind === "historical_convoy") {
        assert(typeof fc.convoy_id === "string" && fc.convoy_id.length > 0, `Ship occurrence ${occ.id} historical_convoy missing convoy_id`);
        assert(typeof fc.commander_display === "string" && fc.commander_display.length > 0, `Ship occurrence ${occ.id} fleet_convoy missing commander_display`);
        assert(typeof fc.fleet_origin === "string" && fc.fleet_origin.length > 0, `Ship occurrence ${occ.id} fleet_convoy missing fleet_origin`);
        assert(typeof fc.fleet_destination === "string" && fc.fleet_destination.length > 0, `Ship occurrence ${occ.id} fleet_convoy missing fleet_destination`);
        assert(typeof fc.year === "number", `Ship occurrence ${occ.id} fleet_convoy missing year`);
      } else {
        assert(!fc.convoy_id, `Ship occurrence ${occ.id} carrier_classification must not reference historical convoy_id`);
        assert(!fc.commander_display, `Ship occurrence ${occ.id} carrier_classification must not coerce synthetic commander_display`);
        assert(!fc.fleet_origin && !fc.fleet_destination, `Ship occurrence ${occ.id} carrier_classification must not coerce fleet_origin/fleet_destination`);
      }
    }
  }

  const crewOccIds = new Set();
  for (const occ of entities.crew_occurrences || []) {
    assert(typeof occ.id === "string", "Crew occurrence missing id");
    assert(!crewOccIds.has(occ.id), `Duplicate crew occurrence ID: ${occ.id}`);
    crewOccIds.add(occ.id);
    assert(sourceRecordIds.has(occ.source_record_id), `Crew occurrence ${occ.id} references nonexistent source_record_id ${occ.source_record_id}`);
    assert(shipOccIds.has(occ.ship_occurrence_id), `Crew occurrence ${occ.id} references nonexistent ship_occurrence_id ${occ.ship_occurrence_id}`);
    for (const astId of occ.assertion_ids || []) {
      assert(assertionIds.has(astId), `Crew occurrence ${occ.id} references nonexistent assertion ${astId}`);
    }
  }

  const personOccIds = new Set();
  for (const occ of entities.person_occurrences || []) {
    assert(typeof occ.id === "string", "Person occurrence missing id");
    assert(!personOccIds.has(occ.id), `Duplicate person occurrence ID: ${occ.id}`);
    personOccIds.add(occ.id);
    assert(sourceRecordIds.has(occ.source_record_id), `Person occurrence ${occ.id} references nonexistent source_record_id ${occ.source_record_id}`);
    if (occ.ship_occurrence_id) {
      assert(shipOccIds.has(occ.ship_occurrence_id), `Person occurrence ${occ.id} references nonexistent ship_occurrence_id ${occ.ship_occurrence_id}`);
    }
    assert(Array.isArray(occ.assertion_ids) && occ.assertion_ids.length > 0, `Person occurrence ${occ.id} missing assertion_ids`);
    if (occ.year_end_as_recorded !== undefined) {
      assert(typeof occ.year_end_as_recorded === "number" && typeof occ.year_as_recorded === "number", `Person occurrence ${occ.id} year_end_as_recorded requires numeric year_as_recorded`);
      assert(occ.year_end_as_recorded >= occ.year_as_recorded, `Person occurrence ${occ.id} year_end_as_recorded (${occ.year_end_as_recorded}) < year_as_recorded (${occ.year_as_recorded})`);
    }
    for (const astId of occ.assertion_ids || []) {
      assert(assertionIds.has(astId), `Person occurrence ${occ.id} references nonexistent assertion ${astId}`);
      const ast = (sourcesData.assertions || []).find((a) => a.id === astId);
      if (ast && ast.field === "year" && typeof ast.raw_value === "string") {
        const rangeMatch = ast.raw_value.trim().match(/^(\d{4})\s*[-–]\s*(\d{4})$/);
        if (rangeMatch) {
          const expectedStart = Number(rangeMatch[1]);
          const expectedEnd = Number(rangeMatch[2]);
          assert(
            occ.year_as_recorded === expectedStart && occ.year_end_as_recorded === expectedEnd,
            `Person occurrence ${occ.id} must preserve recorded year range ${expectedStart}-${expectedEnd} from ${astId}`
          );
        }
      }
    }
  }

  const VALID_COMMODITY_FACETS = new Set([
    "cacao", "indigo", "tobacco", "sugar", "cotton", "copper", "tortoiseshell", "specie"
  ]);

  const goodsOccIds = new Set();
  for (const occ of entities.goods_occurrences || []) {
    assert(typeof occ.id === "string", "Goods occurrence missing id");
    assert(!goodsOccIds.has(occ.id), `Duplicate goods occurrence ID: ${occ.id}`);
    goodsOccIds.add(occ.id);
    assert(sourceRecordIds.has(occ.source_record_id), `Goods occurrence ${occ.id} references nonexistent source_record_id ${occ.source_record_id}`);
    assert(shipOccIds.has(occ.ship_occurrence_id), `Goods occurrence ${occ.id} references nonexistent ship_occurrence_id ${occ.ship_occurrence_id}`);
    assert(typeof occ.commodity_ref_key === "number", `Goods occurrence ${occ.id} missing commodity_ref_key`);
    assert(typeof occ.recorded_commodity_label === "string" && occ.recorded_commodity_label.length > 0, `Goods occurrence ${occ.id} missing recorded_commodity_label`);
    assert(typeof occ.raw_quantity === "number", `Goods occurrence ${occ.id} missing raw_quantity`);
    assert(occ.parsed_quantity === null || typeof occ.parsed_quantity === "number", `Goods occurrence ${occ.id} invalid parsed_quantity`);
    assert(typeof occ.measure_ref_key === "number", `Goods occurrence ${occ.id} missing measure_ref_key`);
    assert(occ.recorded_measure_label === null || typeof occ.recorded_measure_label === "string", `Goods occurrence ${occ.id} invalid recorded_measure_label`);
    if (occ.commodity_facet) {
      assert(VALID_COMMODITY_FACETS.has(occ.commodity_facet), `Goods occurrence ${occ.id} has invalid commodity_facet: ${occ.commodity_facet}`);
    }
    // Ethical boundary: no commercial commodity record may represent enslaved human beings
    assert(
      occ.commodity_ref_key !== 11 &&
      occ.commodity_ref_key !== 146 &&
      !occ.recorded_commodity_label.toLowerCase().includes("esclav"),
      `Ethical violation: enslaved person represented as commercial goods occurrence in ${occ.id}`
    );
    assert(Array.isArray(occ.assertion_ids) && occ.assertion_ids.length > 0, `Goods occurrence ${occ.id} missing assertion_ids`);
    for (const astId of occ.assertion_ids || []) {
      assert(assertionIds.has(astId), `Goods occurrence ${occ.id} references nonexistent assertion ${astId}`);
    }
  }

  const shipIds = new Set();
  for (const s of entities.ships || []) {
    assert(typeof s.id === "string", "Ship missing id");
    assert(!shipIds.has(s.id), `Duplicate ship ID: ${s.id}`);
    shipIds.add(s.id);
    assert(typeof s.canonical_name === "string", `Ship ${s.id} missing canonical_name`);
    assert(["documented", "probable_match"].includes(s.evidence_state), `Ship ${s.id} invalid evidence_state: ${s.evidence_state}`);
    assert(s.construction_display !== "Unknown", `Ship ${s.id} contains synthetic sentinel 'Unknown' for construction_display`);
    assert(Array.isArray(s.occurrence_ids) && s.occurrence_ids.length > 0, `Ship ${s.id} missing occurrence_ids`);
    validateAttestations("Ship", s.id, s.attestations);
    for (const occId of s.occurrence_ids || []) {
      assert(shipOccIds.has(occId), `Ship ${s.id} references nonexistent occurrence_id ${occId}`);
    }
  }

  const personIds = new Set();
  for (const p of entities.persons || []) {
    assert(typeof p.id === "string", "Person missing id");
    assert(!personIds.has(p.id), `Duplicate person ID: ${p.id}`);
    personIds.add(p.id);
    assert(typeof p.canonical_name === "string", `Person ${p.id} missing canonical_name`);
    assert(typeof p.evidence_state === "string", `Person ${p.id} missing evidence_state`);
    assert(Array.isArray(p.occurrence_ids) && p.occurrence_ids.length > 0, `Person ${p.id} missing occurrence_ids`);
    for (const occId of p.occurrence_ids || []) {
      assert(personOccIds.has(occId), `Person ${p.id} references nonexistent occurrence_id ${occId}`);
    }
    for (const srId of p.source_record_ids || []) {
      assert(sourceRecordIds.has(srId), `Person ${p.id} references nonexistent source_record_id ${srId}`);
    }
    validateAttestations("Person", p.id, p.attestations);
  }

  const convoyIds = new Set();
  for (const c of entities.convoys || []) {
    assert(typeof c.id === "string" && c.id.length > 0, "Convoy missing id");
    assert(!convoyIds.has(c.id), `Duplicate convoy ID: ${c.id}`);
    convoyIds.add(c.id);
    assert(typeof c.native_fleet_id === "number" && c.native_fleet_id !== 189, `Convoy ${c.id} invalid or carrier-classification native_fleet_id: ${c.native_fleet_id}`);
    assert(typeof c.canonical_title === "string" && c.canonical_title.length > 0, `Convoy ${c.id} missing canonical_title`);
    assert(!c.canonical_title.toLowerCase().includes("barco holand") && !c.canonical_title.toLowerCase().includes("registro suelto"), `Convoy ${c.id} conflates carrier/dispatch bucket with historical convoy`);
    assert(typeof c.raw_compound_description === "string" && c.raw_compound_description.length > 0, `Convoy ${c.id} missing raw_compound_description`);
    assert(typeof c.commander_display === "string" && c.commander_display.length > 0, `Convoy ${c.id} missing commander_display`);
    assert(typeof c.fleet_origin === "string" && c.fleet_origin.length > 0, `Convoy ${c.id} missing fleet_origin`);
    assert(typeof c.fleet_destination === "string" && c.fleet_destination.length > 0, `Convoy ${c.id} missing fleet_destination`);
    if (c.origin_place_id != null) {
      assert(placeIds.has(c.origin_place_id), `Convoy ${c.id} references nonexistent origin_place_id ${c.origin_place_id}`);
    }
    if (c.destination_place_id != null) {
      assert(placeIds.has(c.destination_place_id), `Convoy ${c.id} references nonexistent destination_place_id ${c.destination_place_id}`);
    }
    assert(typeof c.year === "number" && c.year >= 1650 && c.year <= 1730, `Convoy ${c.id} year out of scope: ${c.year}`);
    assert(typeof c.start_year === "number" && typeof c.end_year === "number" && c.end_year >= c.start_year, `Convoy ${c.id} invalid start_year/end_year`);
    assert(c.evidence_state === "documented", `Convoy ${c.id} invalid evidence_state: ${c.evidence_state}`);
    assert(sourceIds.has(c.source_id), `Convoy ${c.id} references nonexistent source_id ${c.source_id}`);
    assert(sourceRecordIds.has(c.source_record_id), `Convoy ${c.id} references nonexistent source_record_id ${c.source_record_id}`);
    assert(Array.isArray(c.assertion_ids) && c.assertion_ids.length > 0, `Convoy ${c.id} missing assertion_ids`);
    for (const astId of c.assertion_ids || []) {
      assert(assertionIds.has(astId), `Convoy ${c.id} references nonexistent assertion ${astId}`);
    }
    assert(Array.isArray(c.ship_occurrence_ids) && c.ship_occurrence_ids.length > 0, `Convoy ${c.id} must link at least one ship_occurrence`);
    for (const oid of c.ship_occurrence_ids || []) {
      assert(shipOccIds.has(oid), `Convoy ${c.id} references nonexistent ship_occurrence_id ${oid}`);
    }
    assert(Array.isArray(c.vessel_ids) && c.vessel_ids.length > 0, `Convoy ${c.id} must link at least one canonical vessel`);
    for (const vid of c.vessel_ids || []) {
      assert(shipIds.has(vid), `Convoy ${c.id} references nonexistent vessel_id ${vid}`);
    }
    assert(
      typeof c.dataset_linked_navio_row_count === "number" && c.dataset_linked_navio_row_count >= c.vessel_ids.length,
      `Convoy ${c.id} dataset_linked_navio_row_count (${c.dataset_linked_navio_row_count}) < published vessel_ids (${c.vessel_ids.length})`
    );
    for (const fct of c.commodity_facets || []) {
      assert(VALID_COMMODITY_FACETS.has(fct), `Convoy ${c.id} has invalid commodity_facet: ${fct}`);
    }
  }
  for (const occ of entities.ship_occurrences || []) {
    const fc = occ.fleet_convoy;
    if (fc && (fc.convoy_kind || "historical_convoy") === "historical_convoy") {
      assert(convoyIds.has(fc.convoy_id), `Ship occurrence ${occ.id} references nonexistent convoy_id ${fc.convoy_id}`);
    }
  }

  // Ship-loss events, wreck sites, resolutions, investigations, museum objects & object relations
  const lossEventIds = new Set();
  for (const ev of entities.ship_loss_events || []) {
    assert(typeof ev.id === "string" && ev.id.length > 0, "ship_loss_event missing id");
    assert(!lossEventIds.has(ev.id), `Duplicate ship_loss_event ID: ${ev.id}`);
    lossEventIds.add(ev.id);
    assert(shipIds.has(ev.ship_id), `ship_loss_event ${ev.id} references nonexistent ship_id ${ev.ship_id}`);
    if (ev.convoy_id != null) {
      assert(convoyIds.has(ev.convoy_id), `ship_loss_event ${ev.id} references nonexistent convoy_id ${ev.convoy_id}`);
    }
    if (ev.reported_place_id != null) {
      assert(placeIds.has(ev.reported_place_id), `ship_loss_event ${ev.id} references nonexistent reported_place_id ${ev.reported_place_id}`);
    }
    assert(VALID_LOSS_KINDS.has(ev.loss_kind), `ship_loss_event ${ev.id} has invalid loss_kind: ${ev.loss_kind}`);
    assert(["documented", "probable_match", "reconstructed", "contextual"].includes(ev.evidence_state), `ship_loss_event ${ev.id} has invalid evidence_state: ${ev.evidence_state}`);
    assert(typeof ev.recorded_date_display === "string" && ev.recorded_date_display.length > 0, `ship_loss_event ${ev.id} missing recorded_date_display`);
    assert(typeof ev.reported_region_label === "string" && ev.reported_region_label.length > 0, `ship_loss_event ${ev.id} missing reported_region_label`);
    assert(typeof ev.raw_incidence_text === "string" && ev.raw_incidence_text.length > 0, `ship_loss_event ${ev.id} missing raw_incidence_text`);
    assert(sourceRecordIds.has(ev.source_record_id), `ship_loss_event ${ev.id} references nonexistent source_record_id ${ev.source_record_id}`);
    assert(Array.isArray(ev.assertion_ids) && ev.assertion_ids.length > 0, `ship_loss_event ${ev.id} missing assertion_ids`);
    for (const astId of ev.assertion_ids || []) {
      assert(assertionIds.has(astId), `ship_loss_event ${ev.id} references nonexistent assertion ${astId}`);
    }
  }

  const wreckSiteIds = new Set();
  for (const ws of entities.wreck_sites || []) {
    assert(typeof ws.id === "string" && ws.id.length > 0, "wreck_site missing id");
    assert(!wreckSiteIds.has(ws.id), `Duplicate wreck_site ID: ${ws.id}`);
    wreckSiteIds.add(ws.id);
    assert(typeof ws.site_name === "string" && ws.site_name.length > 0, `wreck_site ${ws.id} missing site_name`);
    assert(typeof ws.managing_authority === "string" && ws.managing_authority.length > 0, `wreck_site ${ws.id} missing managing_authority`);
    assert(typeof ws.location_policy === "string" && ws.location_policy.length > 0, `wreck_site ${ws.id} missing location_policy`);
    assert(typeof ws.public_location_summary === "string" && ws.public_location_summary.length > 0, `wreck_site ${ws.id} missing public_location_summary`);
    assert(VALID_PUBLICATION_PRECISIONS.has(ws.publication_precision), `wreck_site ${ws.id} invalid publication_precision: ${ws.publication_precision}`);
    if (ws.publication_precision === "named_area_only" || ws.publication_precision === "withheld_sensitive") {
      assert(ws.publication_geometry === null, `wreck_site ${ws.id} with publication_precision '${ws.publication_precision}' must publish null publication_geometry`);
    }
    for (const fk of FORBIDDEN_WRECK_PRIVATE_KEYS) {
      assert(!(fk in ws), `wreck_site ${ws.id} contains prohibited private geometry field '${fk}'`);
    }
    for (const vk of FORBIDDEN_VALUATION_KEYS) {
      assert(!(vk in ws), `wreck_site ${ws.id} contains prohibited valuation field '${vk}'`);
    }
    assert(sourceRecordIds.has(ws.source_record_id), `wreck_site ${ws.id} references nonexistent source_record_id ${ws.source_record_id}`);
    assert(Array.isArray(ws.assertion_ids) && ws.assertion_ids.length > 0, `wreck_site ${ws.id} missing assertion_ids`);
    for (const astId of ws.assertion_ids || []) {
      assert(assertionIds.has(astId), `wreck_site ${ws.id} references nonexistent assertion ${astId}`);
    }
  }

  const wreckResIds = new Set();
  for (const res of entities.ship_wreck_resolutions || []) {
    assert(typeof res.id === "string" && res.id.length > 0, "ship_wreck_resolution missing id");
    assert(!wreckResIds.has(res.id), `Duplicate ship_wreck_resolution ID: ${res.id}`);
    wreckResIds.add(res.id);
    assert(wreckSiteIds.has(res.wreck_site_id), `ship_wreck_resolution ${res.id} references nonexistent wreck_site_id ${res.wreck_site_id}`);
    assert(shipIds.has(res.ship_id), `ship_wreck_resolution ${res.id} references nonexistent ship_id ${res.ship_id}`);
    assert(VALID_WRECK_RESOLUTION_STATES.has(res.resolution_state), `ship_wreck_resolution ${res.id} invalid resolution_state: ${res.resolution_state}`);
    assert(typeof res.evidence_basis === "string" && res.evidence_basis.length > 0, `ship_wreck_resolution ${res.id} missing evidence_basis`);
    assert(typeof res.resolver === "string" && res.resolver.length > 0, `ship_wreck_resolution ${res.id} missing resolver`);
    assert(typeof res.reviewed_at === "string" && res.reviewed_at.length > 0, `ship_wreck_resolution ${res.id} missing reviewed_at`);
    assert(sourceRecordIds.has(res.source_record_id), `ship_wreck_resolution ${res.id} references nonexistent source_record_id ${res.source_record_id}`);
    assert(Array.isArray(res.assertion_ids) && res.assertion_ids.length > 0, `ship_wreck_resolution ${res.id} missing assertion_ids`);
    for (const astId of res.assertion_ids || []) {
      assert(assertionIds.has(astId), `ship_wreck_resolution ${res.id} references nonexistent assertion ${astId}`);
    }
  }

  const invIds = new Set();
  for (const inv of entities.archaeological_investigations || []) {
    assert(typeof inv.id === "string" && inv.id.length > 0, "archaeological_investigation missing id");
    assert(!invIds.has(inv.id), `Duplicate archaeological_investigation ID: ${inv.id}`);
    invIds.add(inv.id);
    assert(wreckSiteIds.has(inv.wreck_site_id), `archaeological_investigation ${inv.id} references nonexistent wreck_site_id ${inv.wreck_site_id}`);
    assert(typeof inv.investigation_kind === "string" && inv.investigation_kind.length > 0, `archaeological_investigation ${inv.id} missing investigation_kind`);
    assert(typeof inv.date_range === "string" && inv.date_range.length > 0, `archaeological_investigation ${inv.id} missing date_range`);
    assert(typeof inv.institution_or_team === "string" && inv.institution_or_team.length > 0, `archaeological_investigation ${inv.id} missing institution_or_team`);
    assert(sourceRecordIds.has(inv.source_record_id), `archaeological_investigation ${inv.id} references nonexistent source_record_id ${inv.source_record_id}`);
    assert(Array.isArray(inv.assertion_ids) && inv.assertion_ids.length > 0, `archaeological_investigation ${inv.id} missing assertion_ids`);
    for (const astId of inv.assertion_ids || []) {
      assert(assertionIds.has(astId), `archaeological_investigation ${inv.id} references nonexistent assertion ${astId}`);
    }
  }

  const museumObjIds = new Set();
  for (const obj of entities.museum_objects || []) {
    assert(typeof obj.id === "string" && obj.id.length > 0, "museum_object missing id");
    assert(!museumObjIds.has(obj.id), `Duplicate museum_object ID: ${obj.id}`);
    museumObjIds.add(obj.id);
    assert(typeof obj.holding_institution === "string" && obj.holding_institution.length > 0, `museum_object ${obj.id} missing holding_institution`);
    assert(typeof obj.custody_note === "string" && obj.custody_note.length > 0, `museum_object ${obj.id} missing custody_note`);
    assert(typeof obj.accession_or_catalog_id === "string" && obj.accession_or_catalog_id.length > 0, `museum_object ${obj.id} missing accession_or_catalog_id`);
    assert(typeof obj.title === "string" && obj.title.length > 0, `museum_object ${obj.id} missing title`);
    for (const vk of FORBIDDEN_VALUATION_KEYS) {
      assert(!(vk in obj), `museum_object ${obj.id} contains prohibited valuation field '${vk}'`);
    }
    assert(sourceRecordIds.has(obj.source_record_id), `museum_object ${obj.id} references nonexistent source_record_id ${obj.source_record_id}`);
    assert(Array.isArray(obj.assertion_ids) && obj.assertion_ids.length > 0, `museum_object ${obj.id} missing assertion_ids`);
    for (const astId of obj.assertion_ids || []) {
      assert(assertionIds.has(astId), `museum_object ${obj.id} references nonexistent assertion ${astId}`);
    }
  }

  const objRelIds = new Set();
  for (const rel of entities.object_relations || []) {
    assert(typeof rel.id === "string" && rel.id.length > 0, "object_relation missing id");
    assert(!objRelIds.has(rel.id), `Duplicate object_relation ID: ${rel.id}`);
    objRelIds.add(rel.id);
    assert(museumObjIds.has(rel.object_id), `object_relation ${rel.id} references nonexistent object_id ${rel.object_id}`);
    assert(VALID_OBJECT_RELATION_KINDS.has(rel.relation_kind), `object_relation ${rel.id} invalid relation_kind: ${rel.relation_kind}`);
    assert(
      wreckSiteIds.has(rel.target_id) || shipIds.has(rel.target_id) || convoyIds.has(rel.target_id),
      `object_relation ${rel.id} references nonexistent target_id ${rel.target_id}`
    );
    assert(sourceRecordIds.has(rel.source_record_id), `object_relation ${rel.id} references nonexistent source_record_id ${rel.source_record_id}`);
    assert(Array.isArray(rel.assertion_ids) && rel.assertion_ids.length > 0, `object_relation ${rel.id} missing assertion_ids`);
    for (const astId of rel.assertion_ids || []) {
      assert(assertionIds.has(astId), `object_relation ${rel.id} references nonexistent assertion ${astId}`);
    }
  }

  for (const edge of entities.entity_resolution_edges || []) {
    const isShipEdge = shipOccIds.has(edge.occurrence_id);
    const isPersonEdge = personOccIds.has(edge.occurrence_id);
    assert(isShipEdge || isPersonEdge, `Resolution edge references nonexistent occurrence_id ${edge.occurrence_id}`);
    if (isShipEdge) {
      assert(shipIds.has(edge.target_entity_id), `Resolution edge references nonexistent target ship ${edge.target_entity_id}`);
    } else if (isPersonEdge) {
      assert(personIds.has(edge.target_entity_id), `Resolution edge references nonexistent target person ${edge.target_entity_id}`);
    }
    assert(typeof edge.resolution_state === "string", `Resolution edge missing resolution_state`);
    for (const astId of edge.evidence_assertions || []) {
      assert(assertionIds.has(astId), `Resolution edge references nonexistent assertion ${astId}`);
    }
  }

  for (const vis of entities.visuals || []) {
    assert(typeof vis.id === "string", "Visual missing id");
    assert(sourceIds.has(vis.source_id), `Visual ${vis.id} references nonexistent source_id ${vis.source_id}`);
    assert(vis.rights_state !== "unknown_review_required", `Visual ${vis.id} rights cannot be unknown_review_required`);
    for (const astId of vis.assertion_ids || []) {
      assert(assertionIds.has(astId), `Visual ${vis.id} references nonexistent assertion ${astId}`);
    }

    if (vis.asset_path) {
      const fullPath = path.resolve(process.cwd(), "public", vis.asset_path);
      assert(fs.existsSync(fullPath), `Visual asset file missing on disk: ${vis.asset_path}`);
    }

    if (vis.georeference) {
      const geo = vis.georeference;
      assert(Array.isArray(geo.coordinates) && geo.coordinates.length === 4, `Visual ${vis.id} georeference must have 4 corner coordinates`);
      for (const pt of geo.coordinates) {
        assert(Array.isArray(pt) && pt.length === 2, `Visual ${vis.id} coordinate must be [lng, lat]`);
        assert(pt[0] >= -180 && pt[0] <= 180, `Visual ${vis.id} lng out of bounds: ${pt[0]}`);
        assert(pt[1] >= -90 && pt[1] <= 90, `Visual ${vis.id} lat out of bounds: ${pt[1]}`);
      }
      assert(typeof geo.projection === "string" && geo.projection.length > 0, `Visual ${vis.id} georeference missing projection`);
      assert(typeof geo.epistemic_disclaimer === "string" && geo.epistemic_disclaimer.length > 10, `Visual ${vis.id} georeference missing epistemic_disclaimer`);
      if (vis.rectified_asset_path) {
        const fullRectPath = path.resolve(process.cwd(), "public", vis.rectified_asset_path);
        assert(fs.existsSync(fullRectPath), `Visual rectified asset missing on disk: ${vis.rectified_asset_path}`);
      }
    }
  }

  // Build ship_occurrence -> expected commodity_facets and route -> occurrence -> expected commodity_facets lookups
  const astToSr = new Map((sourcesData.assertions || []).map((a) => [a.id, a.source_record_id]));
  const srToShipOccIds = new Map();
  for (const occ of entities.ship_occurrences || []) {
    if (occ.source_record_id) {
      if (!srToShipOccIds.has(occ.source_record_id)) srToShipOccIds.set(occ.source_record_id, []);
      srToShipOccIds.get(occ.source_record_id).push(occ.id);
    }
  }
  const shipOccToFacets = new Map();
  for (const g of entities.goods_occurrences || []) {
    if (g.commodity_facet && g.ship_occurrence_id) {
      if (!shipOccToFacets.has(g.ship_occurrence_id)) {
        shipOccToFacets.set(g.ship_occurrence_id, new Set());
      }
      shipOccToFacets.get(g.ship_occurrence_id).add(g.commodity_facet);
    }
  }
  const expectedRouteFacetsById = new Map();
  for (const ar of entities.routes || []) {
    const set = new Set();
    for (const aid of ar.source_assertion_ids || []) {
      const srId = astToSr.get(aid);
      for (const occId of srToShipOccIds.get(srId) || []) {
        for (const facet of shipOccToFacets.get(occId) || []) {
          set.add(facet);
        }
      }
    }
    expectedRouteFacetsById.set(ar.id, [...set].sort());
  }

  // 3. Ports GeoJSON
  const ports = JSON.parse(fs.readFileSync(path.join(dataDir, "ports.geojson"), "utf8"));
  assert(ports.type === "FeatureCollection", "ports.geojson must be a FeatureCollection");
  assert(Array.isArray(ports.features) && ports.features.length > 0, "ports.geojson has no features");

  for (const f of ports.features || []) {
    assert(f.type === "Feature", `Port ${f.id} is not a Feature`);
    assert(f.geometry && f.geometry.type === "Point", `Port ${f.id} geometry must be Point`);
    assert(Array.isArray(f.geometry.coordinates) && f.geometry.coordinates.length === 2, `Port ${f.id} coordinates must be [lng, lat]`);
    assert(placeIds.has(f.id), `Port feature ${f.id} does not match any place ID`);
    assert(typeof f.properties.canonical_name === "string", `Port ${f.id} missing canonical_name`);
    assert(typeof f.properties.geographic_precision === "string", `Port ${f.id} missing geographic_precision`);
    if (f.properties.commodity_facets !== undefined) {
      assert(Array.isArray(f.properties.commodity_facets), `Port ${f.id} commodity_facets must be an array`);
      for (const cf of f.properties.commodity_facets || []) {
        assert(VALID_COMMODITY_FACETS.has(cf), `Port ${f.id} has invalid commodity_facet: ${cf}`);
      }
    }
  }

  // 4. Routes GeoJSON
  const routes = JSON.parse(fs.readFileSync(path.join(dataDir, "routes.geojson"), "utf8"));
  assert(routes.type === "FeatureCollection", "routes.geojson must be a FeatureCollection");
  assert(Array.isArray(routes.features) && routes.features.length > 0, "routes.geojson has no features");

  const archivalRoutesById = new Map((entities.routes || routes.archival_routes || []).map((ar) => [ar.id, ar]));

  for (const f of routes.features || []) {
    assert(f.type === "Feature", `Display edge ${f.id} is not a Feature`);
    assert(f.geometry && f.geometry.type === "LineString", `Display edge ${f.id} geometry must be LineString`);
    assert(f.geometry.coordinates.length === 2, `Display edge ${f.id} endpoints_only LineString must contain exactly 2 coordinates`);
    assert(f.properties.geometry_kind === "endpoints_only", `Display edge ${f.id} geometry_kind must be 'endpoints_only'`);
    assert(f.properties.evidence_state === "documented", `Display edge ${f.id} evidence_state must be 'documented'`);
    assert(f.properties.is_track_observed === false, `Display edge ${f.id} is_track_observed must be false`);
    assert(placeIds.has(f.properties.origin_place_id), `Display edge ${f.id} references nonexistent origin_place_id ${f.properties.origin_place_id}`);
    assert(placeIds.has(f.properties.destination_place_id), `Display edge ${f.id} references nonexistent destination_place_id ${f.properties.destination_place_id}`);
    assert(Array.isArray(f.properties.constituent_vessel_ids) && f.properties.constituent_vessel_ids.length > 0, `Display edge ${f.id} missing constituent_vessel_ids`);
    if (f.properties.constituent_person_ids !== undefined) {
      assert(Array.isArray(f.properties.constituent_person_ids), `Display edge ${f.id} constituent_person_ids must be an array`);
      for (const pid of f.properties.constituent_person_ids || []) {
        assert(personIds.has(pid), `Display edge ${f.id} references nonexistent person_id ${pid}`);
      }
    }
    const expectedEdgeFacets = new Set();
    for (const vid of f.properties.constituent_vessel_ids || []) {
      assert(shipIds.has(vid), `Display edge ${f.id} references nonexistent vessel_id ${vid}`);
    }
    for (const rid of f.properties.constituent_route_ids || []) {
      for (const facet of expectedRouteFacetsById.get(rid) || []) {
        expectedEdgeFacets.add(facet);
      }
    }
    if (f.properties.commodity_facets !== undefined) {
      assert(Array.isArray(f.properties.commodity_facets), `Display edge ${f.id} commodity_facets must be an array`);
      for (const cf of f.properties.commodity_facets || []) {
        assert(VALID_COMMODITY_FACETS.has(cf), `Display edge ${f.id} has invalid commodity_facet: ${cf}`);
      }
      const actualSorted = [...(f.properties.commodity_facets || [])].sort().join(",");
      const expectedSorted = [...expectedEdgeFacets].sort().join(",");
      assert(
        actualSorted === expectedSorted,
        `Display edge ${f.id} commodity_facets mismatch: expected [${expectedSorted}], got [${actualSorted}]`
      );
    }
    if (f.properties.commodity_year_tokens !== undefined) {
      assert(Array.isArray(f.properties.commodity_year_tokens), `Display edge ${f.id} commodity_year_tokens must be an array`);
      const expectedEdgeTokens = new Set();
      for (const rid of f.properties.constituent_route_ids || []) {
        const ar = archivalRoutesById.get(rid);
        if (!ar) continue;
        const rFacets = expectedRouteFacetsById.get(rid) || [];
        const yStart = ar.associated_record_year;
        const yEnd = ar.associated_record_year_end;
        if (typeof yStart === "number" && rFacets.length > 0) {
          const rMax = typeof yEnd === "number" && yEnd >= yStart ? yEnd : yStart;
          for (const fct of rFacets) {
            for (let yr = yStart; yr <= rMax; yr++) {
              expectedEdgeTokens.add(`${fct}:${yr}`);
            }
          }
        }
      }
      const actualTokens = [...(f.properties.commodity_year_tokens || [])].sort().join(",");
      const expectedTokens = [...expectedEdgeTokens].sort().join(",");
      assert(
        actualTokens === expectedTokens,
        `Display edge ${f.id} commodity_year_tokens cross-voyage mismatch: expected [${expectedTokens}], got [${actualTokens}]`
      );
    }
    assert(Array.isArray(f.properties.constituent_assertion_ids) && f.properties.constituent_assertion_ids.length > 0, `Display edge ${f.id} missing constituent_assertion_ids`);
    for (const astId of f.properties.constituent_assertion_ids || []) {
      assert(assertionIds.has(astId), `Display edge ${f.id} references nonexistent assertion ${astId}`);
    }
    assert(f.properties.record_count === f.properties.constituent_route_ids.length, `Display edge ${f.id} record_count mismatch`);
  }

  // Archival routes validation (in entities.json or routes.geojson)
  const archivalRoutes = entities.routes || routes.archival_routes || [];
  assert(Array.isArray(archivalRoutes) && archivalRoutes.length > 0, "Missing archival routes collection");
  for (const ar of archivalRoutes) {
    assert(typeof ar.id === "string", "Archival route missing id");
    assert(shipIds.has(ar.vessel_id), `Archival route ${ar.id} references nonexistent vessel_id ${ar.vessel_id}`);
    assert(placeIds.has(ar.origin_place_id), `Archival route ${ar.id} references nonexistent origin_place_id ${ar.origin_place_id}`);
    assert(placeIds.has(ar.destination_place_id), `Archival route ${ar.id} references nonexistent destination_place_id ${ar.destination_place_id}`);
    assert(Array.isArray(ar.source_assertion_ids) && ar.source_assertion_ids.length > 0, `Archival route ${ar.id} missing source_assertion_ids`);
    for (const astId of ar.source_assertion_ids || []) {
      assert(assertionIds.has(astId), `Archival route ${ar.id} references nonexistent assertion ${astId}`);
    }
    if (ar.commodity_facets !== undefined) {
      const actualArSorted = [...(ar.commodity_facets || [])].sort().join(",");
      const expectedArSorted = (expectedRouteFacetsById.get(ar.id) || []).join(",");
      assert(
        actualArSorted === expectedArSorted,
        `Archival route ${ar.id} commodity_facets must match supporting occurrence (${expectedArSorted}), got (${actualArSorted})`
      );
    }
  }

  // 5. Events JSON
  const events = JSON.parse(fs.readFileSync(path.join(dataDir, "events.json"), "utf8"));
  assert(Array.isArray(events.events) && events.events.length > 0, "events.json missing events array");

  for (const e of events.events || []) {
    assert(typeof e.id === "string", "Event missing id");
    assert(typeof e.title === "string", `Event ${e.id} missing title`);
    assert(typeof e.date === "string", `Event ${e.id} missing date`);
    assert(placeIds.has(e.place_id), `Event ${e.id} references nonexistent place_id ${e.place_id}`);
    assert(Array.isArray(e.sources) && e.sources.length > 0, `Event ${e.id} must have at least one source`);
    for (const srcId of e.sources || []) {
      assert(sourceIds.has(srcId), `Event ${e.id} references nonexistent source ${srcId}`);
    }
    assert(Array.isArray(e.assertion_ids) && e.assertion_ids.length > 0, `Event ${e.id} missing assertion_ids`);
    for (const astId of e.assertion_ids || []) {
      assert(assertionIds.has(astId), `Event ${e.id} references nonexistent assertion ${astId}`);
    }
  }

  // 6. Coverage JSON
  const coverage = JSON.parse(fs.readFileSync(path.join(dataDir, "coverage.json"), "utf8"));
  assert(Array.isArray(coverage) && coverage.length > 0, "coverage.json must be a non-empty array");
  for (const cov of coverage) {
    assert(typeof cov.source_id === "string", "Coverage entry missing source_id");
    assert(sourceIds.has(cov.source_id), `Coverage entry references nonexistent source_id ${cov.source_id}`);
    assert(typeof cov.short_label === "string", `Coverage ${cov.source_id} missing short_label`);
    assert(cov.source_declared_scope && typeof cov.source_declared_scope.start_year === "number", `Coverage ${cov.source_id} missing source_declared_scope`);
    assert(typeof cov.project_reviewed_sample.start_year === "number", `Coverage ${cov.source_id} missing project_reviewed_sample`);
  }

  // 6b. Corrections JSON
  const correctionsData = JSON.parse(fs.readFileSync(path.join(dataDir, "corrections.json"), "utf8"));
  assert(typeof correctionsData.log_doc === "string" && correctionsData.log_doc.length > 0, "corrections.json missing log_doc");
  assert(typeof correctionsData.policy_doc === "string" && correctionsData.policy_doc.length > 0, "corrections.json missing policy_doc");
  assert(typeof correctionsData.issue_report_url === "string" && correctionsData.issue_report_url.startsWith("https://"), "corrections.json missing valid issue_report_url");
  assert(Array.isArray(correctionsData.corrections) && correctionsData.corrections.length > 0, "corrections.json missing non-empty corrections array");
  const correctionIds = new Set();
  for (const corr of correctionsData.corrections || []) {
    assert(typeof corr.id === "string" && corr.id.length > 0, "Correction entry missing id");
    assert(!correctionIds.has(corr.id), `Duplicate correction ID: ${corr.id}`);
    correctionIds.add(corr.id);
    assert(typeof corr.date === "string" && corr.date.length > 0, `Correction ${corr.id} missing date`);
    assert(typeof corr.status === "string" && corr.status.length > 0, `Correction ${corr.id} missing status`);
    assert(typeof corr.first_corrected_version === "string" && corr.first_corrected_version.length > 0, `Correction ${corr.id} missing first_corrected_version`);
    assert(typeof corr.category === "string" && corr.category.length > 0, `Correction ${corr.id} missing category`);
    assert(typeof corr.summary === "string" && corr.summary.length > 0, `Correction ${corr.id} missing summary`);
    assert(Array.isArray(corr.impacted_objects) && corr.impacted_objects.length > 0, `Correction ${corr.id} missing impacted_objects`);
  }

  // 7. Dataset Context JSON
  const datasetContext = JSON.parse(fs.readFileSync(path.join(dataDir, "dataset_context.json"), "utf8"));
  assert(datasetContext.metadata && typeof datasetContext.metadata.version === "string", "dataset_context.json missing metadata.version");
  assert(datasetContext.metadata.counting_unit === "one Crespo TODOSNAVIOS row / Crespo vessel record", `dataset_context.json invalid counting_unit: ${datasetContext.metadata.counting_unit}`);
  assert(datasetContext.metadata.baseline_period === "1650-1730", `dataset_context.json invalid baseline_period: ${datasetContext.metadata.baseline_period}`);
  assert(datasetContext.metadata.total_records_in_baseline === 1928, `dataset_context.json baseline total mismatch (expected 1928, got ${datasetContext.metadata.total_records_in_baseline})`);
  assert(Array.isArray(datasetContext.metadata.period_presets) && datasetContext.metadata.period_presets.length === 3, "dataset_context.json missing period_presets");
  assert(typeof datasetContext.metadata.source_mdb_sha256 === "string", "dataset_context.json missing source_mdb_sha256");
  assert(typeof datasetContext.metadata.mapping_file_sha256 === "string", "dataset_context.json missing mapping_file_sha256");
  assert(typeof datasetContext.metadata.generator_sha256 === "string", "dataset_context.json missing generator_sha256");
  assert(datasetContext.places && typeof datasetContext.places === "object", "dataset_context.json missing places object");

  const rawContextString = fs.readFileSync(path.join(dataDir, "dataset_context.json"), "utf8").toLowerCase();
  for (const forbidden of [
    "same_port_return",
    "ships sailed",
    "distinct physical vessels",
    "voyages used",
    "traffic volume",
    "market share",
    "handled 28 voyages",
    "imperial archival partition",
    "archival partition",
    "unrecorded"
  ]) {
    assert(!rawContextString.includes(forbidden), `dataset_context.json contains forbidden semantic phrase: '${forbidden}'`);
  }

  for (const [placeId, ctx] of Object.entries(datasetContext.places)) {
    assert(placeIds.has(placeId), `dataset_context.json references nonexistent canonical place: ${placeId}`);
    assert(typeof ctx.canonical_name === "string", `dataset_context for ${placeId} missing canonical_name`);
    assert(ctx.status === "mapped" || ctx.status === "unmapped", `dataset_context for ${placeId} invalid status: ${ctx.status}`);
    assert(typeof ctx.coverage_caveat === "string", `dataset_context for ${placeId} missing coverage_caveat`);
    if (ctx.status === "unmapped") {
      assert(ctx.crespo_lugar_id === null, `Unmapped place ${placeId} must have null crespo_lugar_id`);
      assert(ctx.source_native_label === null, `Unmapped place ${placeId} must have null source_native_label`);
      assert(ctx.periods === null, `Unmapped place ${placeId} must have null periods`);
    } else if (ctx.status === "mapped") {
      assert(typeof ctx.crespo_lugar_id === "number" && ctx.crespo_lugar_id > 0, `Mapped place ${placeId} missing valid crespo_lugar_id`);
      assert(typeof ctx.source_native_label === "string" && ctx.source_native_label.length > 0, `Mapped place ${placeId} missing source_native_label`);
      assert(ctx.periods && typeof ctx.periods === "object", `dataset_context for ${placeId} missing periods object`);
      if (ctx.periods) {
        for (const presetId of ["all", "1684-1695", "1702-1712"]) {
          const pData = ctx.periods[presetId];
          assert(pData, `dataset_context for ${placeId} missing period ${presetId}`);
          if (!pData) continue;
        assert(typeof pData.total_records === "number" && pData.total_records >= 0, `dataset_context for ${placeId} period ${presetId} invalid total_records`);
        assert(typeof pData.records_with_origin === "number" && pData.records_with_origin >= 0, `dataset_context for ${placeId} period ${presetId} invalid records_with_origin`);
        assert(typeof pData.records_with_destination === "number" && pData.records_with_destination >= 0, `dataset_context for ${placeId} period ${presetId} invalid records_with_destination`);
        assert(typeof pData.both_endpoint_records === "number" && pData.both_endpoint_records >= 0, `dataset_context for ${placeId} period ${presetId} invalid both_endpoint_records`);
        assert(
          pData.total_records === pData.records_with_origin + pData.records_with_destination - pData.both_endpoint_records,
          `dataset_context for ${placeId} period ${presetId} union arithmetic mismatch: ${pData.total_records} != ${pData.records_with_origin} + ${pData.records_with_destination} - ${pData.both_endpoint_records}`
        );
        assert(Array.isArray(pData.top_counterparts), `dataset_context for ${placeId} period ${presetId} top_counterparts must be an array`);
        for (const cp of pData.top_counterparts) {
          assert(typeof cp.source_label === "string", `Counterpart for ${placeId} missing source_label`);
          assert(typeof cp.total_records === "number" && cp.total_records > 0, `Counterpart for ${placeId} invalid total_records`);
          assert(cp.crespo_lugar_id !== ctx.crespo_lugar_id, `Counterpart for ${placeId} includes self (lugar_id ${cp.crespo_lugar_id})`);
        }
      }
    }
  }
  }

  // 8. Manifest
  const manifest = JSON.parse(fs.readFileSync(path.join(dataDir, "manifest.json"), "utf8"));
  assert(typeof manifest.version === "string", "manifest.json missing version string");
  assert(typeof manifest.corpusId === "string", "manifest.json missing corpusId");
  assert(typeof manifest.publishedAt === "string", "manifest.json missing publishedAt");
  assert(manifest.counts && typeof manifest.counts.ships === "number", "manifest.json missing valid counts");
  assert(manifest.counts.sources === sourcesData.sources.length, "Manifest sources count mismatch");
  assert(manifest.counts.source_records === sourcesData.source_records.length, "Manifest source_records count mismatch");
  assert(manifest.counts.assertions === sourcesData.assertions.length, "Manifest assertions count mismatch");
  assert(manifest.counts.goods_occurrences === (entities.goods_occurrences || []).length, "Manifest goods_occurrences count mismatch");
  assert(manifest.counts.ships === entities.ships.length, "Manifest ships count mismatch");
  if (typeof manifest.counts.convoys === "number") {
    assert(manifest.counts.convoys === (entities.convoys || []).length, "Manifest convoys count mismatch");
  }
  if (typeof manifest.counts.ship_loss_events === "number") {
    assert(manifest.counts.ship_loss_events === (entities.ship_loss_events || []).length, "Manifest ship_loss_events count mismatch");
  }
  if (typeof manifest.counts.wreck_sites === "number") {
    assert(manifest.counts.wreck_sites === (entities.wreck_sites || []).length, "Manifest wreck_sites count mismatch");
  }
  if (typeof manifest.counts.ship_wreck_resolutions === "number") {
    assert(manifest.counts.ship_wreck_resolutions === (entities.ship_wreck_resolutions || []).length, "Manifest ship_wreck_resolutions count mismatch");
  }
  if (typeof manifest.counts.archaeological_investigations === "number") {
    assert(manifest.counts.archaeological_investigations === (entities.archaeological_investigations || []).length, "Manifest archaeological_investigations count mismatch");
  }
  if (typeof manifest.counts.museum_objects === "number") {
    assert(manifest.counts.museum_objects === (entities.museum_objects || []).length, "Manifest museum_objects count mismatch");
  }
  if (typeof manifest.counts.object_relations === "number") {
    assert(manifest.counts.object_relations === (entities.object_relations || []).length, "Manifest object_relations count mismatch");
  }
  assert(manifest.counts.routes === archivalRoutes.length, "Manifest routes count mismatch");
  assert(manifest.counts.display_edges === routes.features.length, "Manifest display_edges count mismatch");
  assert(manifest.counts.events === events.events.length, "Manifest events count mismatch");
  if (typeof manifest.counts.corrections === "number") {
    assert(manifest.counts.corrections === correctionsData.corrections.length, "Manifest corrections count mismatch");
  }
  assert(manifest.counts.dataset_context_places === Object.keys(datasetContext.places).length, "Manifest dataset_context_places count mismatch");

  if (errorCount > 0) {
    log(`\n[FAIL] Published data validation failed with ${errorCount} error(s).`);
    return { valid: false, errorCount };
  } else {
    log(`\n[PASS] All ${REQUIRED_FILES.length} published artifacts validated successfully with 0 errors.`);
    return { valid: true, errorCount: 0 };
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const result = validatePublishedData();
  process.exit(result.valid ? 0 : 1);
}
