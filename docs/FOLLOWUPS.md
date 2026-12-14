# Follow-ups

## Source access
- [x] obtain/inspect CrespoDynCoopNet MDB on x600 (Completed in Packets 4–6);
- investigate original Naval Office Shipping List access/transcription;
- draft British Online Archives permission/API inquiry if vertical slice works;
- [x] verify current Prize Papers structured-data access (Completed in Packet 9 via Nationaal Archief HCA thread);
- inspect Greater Caribbean Mapping CSV fields/terms;
- investigate Dutch Atlantic Connections;
- investigate physical court records at Kew (`TNA HCA 32/80` examinations and `TNA CO 138/11` entry book) for full crew depositions and captain/master identity of *Richard & Sarah*;
- cross-reference French privateer (20 guns, 166 men) in French naval/privateering records (Archives nationales Marine B/4, Dunkerque/Saint-Malo/Martinique commissions 1704–1705).

## Data
- [x] design place-alias authority table (Completed in Packet 13: `data/mapping/place_aliases.yml`);
- [x] design ship-resolution evidence rubric (Completed in Packet 13: `docs/SHIP_RESOLUTION_RUBRIC.md` & `data/pipeline/resolution/ship_rubric.py`);
- [x] define source-coverage schema (Completed in Packet 5; expanded to 3 sources in Packet 14 and surfaced in UI in Packet 15);
- [x] define field/component-level rights storage (Completed in Packet 17: structured `component_rights` on all 12 sources + validator/negative-test enforcement);
- [x] scope `"St Domingo"` alias disambiguation in `data/mapping/place_aliases.yml` by vessel/imperial context if future non-French HCA 32 records refer to Spanish Santo Domingo, and review moving `place_st_domingo`'s reference coordinate from eastern Hispaniola toward western Hispaniola (e.g., Léogâne / Petit-Goâve / Cap-Français) for cleaner spatial separation from `place_santo_domingo` (Completed in Packet 28 / `CORR-20261206-01`: `place_st_domingo` updated to Léogâne / western Hispaniola `[-72.5333, 18.5108]` and bare `"St Domingo"` moved to `context_scoped_aliases` requiring French Atlantic context);
- [x] audit and issue formal `CORRECTIONS_POLICY.md` corrections for pre-Packet-16 Phase 1 legacy IMLM `crew_occurrences` (Completed in Packet 20 / `CORR-20261204-01`: full 63-row audit identified and replaced all 22 mismatched legacy Phase 1 `crew_occurrences` across 13 ships with exact pinned `Crew.csv` rows + `tests/test_imlm_crew_fidelity.py`);
- [x] when material-afterlife work begins, formalize `ship_loss_event`, `wreck_site`, `ship_wreck_resolution`, `archaeological_investigation`, `museum_object`, and custody/ownership distinctions (Completed in Packet 35 via `docs/SHIP_LOSS_AND_MATERIAL_AFTERLIFE_MODEL.md` & `scripts/validate-published-data.mjs`);
- [x] ensure wreck geometry supports separate private/source precision and public/generalized/withheld precision (Completed in Packet 35: `publication_precision` enum, mandatory `publication_geometry: null` on `named_area_only`/`withheld_sensitive`, and negative Tests 42–43);

## Design
- [x] curate 10–20 period maps as visual reference board (Completed in Packet 8);
- [x] test georeferenced historical-map overlays (Completed in Packet 8; corrected in CORR-20260906-01);
- extend the chart comparison with reviewed cutlines, independently evaluated registration and scale-appropriate sheets as outlined in the [Living Atlas chart comparison study](LIVING_ATLAS_CHART_COMPARISON.md);
- choose typography from actual screen comps;
- create original Charted Currents design tokens;
- [x] later prototype a restrained `Fate & material evidence` inspector section rather than a global treasure-wreck layer (Completed in Packet 35 via `src/lib/inspector/renderAfterlife.ts` & `EntityInspector.astro`);
- [x] address `.inspector-dataset-context-badge` color contrast in future design pass to eliminate baseline ratchet exception (Completed in Product Polish Interstitial 1 with `--cc-ink-soft`, achieving 5.83:1 contrast and zero axe-core violations);
- [x] research more compelling and historically accurate maritime sailing-line representations on the map (Completed Tier 1/Tier 2 in Packet 34 via `docs/SAILING_LINE_RESEARCH.md` and `src/lib/map/sailingLanes.ts`: schematic open-water sea-lane corridors using project-selected cartographic heuristics, centripetal Catmull-Rom smoothing with coastal-clearance guard, bidirectional/corridor dispersion, selection-only static midpoint chevrons, and `Sea lanes` / `Direct chords` toggle keeping `public/data/routes.geojson` at `endpoints_only` / `is_track_observed: false`; secondary historical sailing-practice synthesis and Phase 5 logbook-observed / Class F reconstructions remain deferred);

## Research
- [x] identify first 10–20 vessels with robust reusable documentation (Completed in Packets 3, 5, 6, 9, 11);
- [x] identify first famous pirate/privateer whose network intersects ordinary traffic (Completed in Packet 11 with French privateer encounter on *Richard & Sarah*);
- [x] identify first context event with strong primary sources (Completed with Port Royal 1692 earthquake / 1703 fire context);
- [x] select a PARES item and LOC map for v0.1 source surfaces (Completed in Packets 4 and 8);
- as canonical ships emerge, check `research/shipwreck_museum_sources.yml` for credible loss/wreck/material-evidence matches;
- prefer `Henrietta Marie` as the first full ship -> wreck -> artifact -> museum proof if it appears naturally in the source corpus;
- evaluate La Concorde / Queen Anne's Revenge as a second high-information archaeological example;
- investigate Urca de Lima / 1715 fleet only as useful to actual corpus connections, not as a standalone treasure-fleet feature;
- never publish sensitive archaeological coordinates merely because a research source exposes them;
- evaluate sailing-line accuracy distinctions alongside secondary historical scholarship on trade-wind gyres, the Gulf Stream, and Spanish/English/Dutch/French convoy lanes before adopting any schematic curvature or directional styling;
- [x] consider how to record major shipwrecks and multi-vessel fleet losses — including Spanish treasure fleets wrecked off the Florida Keys and Florida Atlantic coast (e.g., 1622 *Tierra Firme* / *Atocha*–*Santa Margarita*, 1715 Plate Fleet / *Urca de Lima*, and 1733 New Spain *Flota*) — *(Architecture, dual-precision validator rules, 1622/1715/1733 staging discipline, and initial 1715 `Urca de Lima` + primary Crespo loss slice completed in Packet 35 via `docs/SHIP_LOSS_AND_MATERIAL_AFTERLIFE_MODEL.md`; future pre-1650/post-1730 chronological expansion & museum accession enrichment remain deferred)*:
  - link `ship_loss_event` to canonical `entities.convoys` and `ships` while keeping `wreck_site`, `ship_wreck_resolution`, `archaeological_investigation`, and `museum_object` entities strictly separate;
  - enforce dual spatial precision so sensitive archaeological wreck coordinates remain private/withheld (`docs/PUBLIC_PRIVATE_BOUNDARY.md` & `docs/CONTENT_AND_HISTORICAL_ETHICS.md`), surfacing only generalized regional/historical loss areas and archival/institutional references publicly;
  - preserve editorial tone (`Fate & material evidence` and convoy-loss provenance rather than treasure-hunting or gamified wreck layers).

## Geographic & historical map coverage
- [x] review and consider expanding historical map bounds, MapLibre camera defaults (`src/lib/map/cameraPolicy.ts`, `src/components/map/MapViewport.astro`), base cartography, and scale-appropriate public-domain period-map overlays northward along the western Atlantic coast (Bermuda, Chesapeake/Virginia, Carolina, Philadelphia, New York, Boston, New England / Cape Cod) *(Research scoping study completed in Packet 37 via `docs/WESTERN_ATLANTIC_COVERAGE_RESEARCH.md`; actual camera/basemap expansion and pre-1650 chronological extension remain deferred pending source acquisition and scope approval)*;
- [x] scope primary-source acquisition, temporal-window expansion (early 1600s–1720s), entity-resolution rubrics, rights/custody modeling, heritage-coordinate protection, and ethics review (`docs/CONTENT_AND_HISTORICAL_ETHICS.md`) for candidate western Atlantic coastal narratives (`Pre-1650 Chronological Scope Study` completed in Packet 40 via `docs/PRE_1650_CHRONOLOGICAL_SCOPE_STUDY.md`, auditing `1650–1730` timeline/validator/dataset-context couplings, 15 pre-1650 Crespo rows including `ID 3458` `'1515'` anomaly, and UKDA `852135` outliers; actual pre-1650 ingestion remains deferred pending maintainer ADR & primary acquisition):
  - ***Sea Venture* (1609):** Third Supply Bermuda wreck and Bermuda-to-Jamestown pinnaces (Strachey *True Reportory*, Jourdain *Discovery of the Barmudas*, Virginia Company records, plus sensitive wreck-coordinate withholding) *(archival/rights/resolution path scoped in `docs/WESTERN_ATLANTIC_COVERAGE_RESEARCH.md`; primary acquisition & pre-1650 ADR deferred)*;
  - **Stephen Hopkins's Atlantic journeys (1609–1620):** 1609–1610 *Sea Venture* / Bermuda / Jamestown and 1620 *Mayflower* / Plymouth occurrences modeled via strict occurrence-level resolution without collapsing evidence gaps *(occurrence-level model scoped in `docs/WESTERN_ATLANTIC_COVERAGE_RESEARCH.md`; implementation deferred)*;
  - ***Whydah Gally* (1715–1717):** London-to-Caribbean-to-Cape Cod wreck / Bellamy episode grounded in Admiralty and Massachusetts Vice-Admiralty depositions, museum/archaeological custody distinctions, sensitive wreck-coordinate withholding, and strict non-cargo handling of enslaved people prior to capture *(primary/ethics/custody path scoped in `docs/WESTERN_ATLANTIC_COVERAGE_RESEARCH.md`; primary source acquisition deferred)*;
  - connected western Atlantic coastal ports and coasters intersecting Greater Caribbean prize, trade, and convoy networks.

## Infrastructure
- [x] benchmark GeoJSON before PMTiles (Completed at `1×` and synthetic `10×` scale in Packet 33 via `docs/PERFORMANCE_BENCHMARK.md`: GeoJSON remains fast through `~440` places / `~540` edges, while `entities.json` / `sources.json` reach `~500–600 KB` gzip at `10×` scale);
- benchmark static JSON sharding vs Parquet/DuckDB-Wasm once `entities.json` approaches `~500–600 KB` gzip (`~700–1,000+` vessels);
- do not build a general wreck scraper; use targeted enrichment after canonical ship identity exists;
- [x] implement automated quality, accessibility, viewport layout, and user-journey audit harness (Completed in Packet 11 and Interstitial 1 via native Chrome DevTools Protocol `scripts/quality-audit.mjs`);
- expand quality audit coverage during upcoming Codex Astra UI/UX session.
