# Charted Currents — Historical Corrections Log

This log records substantive historical, provenance, and cartographic corrections in accordance with [`docs/CORRECTIONS_POLICY.md`](CORRECTIONS_POLICY.md). Every entry provides an auditable trail of what was previously claimed, the nature and root cause of the error, the empirical evidence prompting the change, the updated state, and machine-checkable invariants.

---

## Correction Entry: `CORR-20260906-01`

* **Date**: 2026-09-06
* **Status**: `accepted — merged — hosted_verified` (external review accepted; PR #8 merged; hosted production verified 2026-09-08)
* **First Corrected Branch / Release**: `main` via PR #8 (feature branch: `correction-moll-georeference`)
* **Verification & Merge Metadata**:
  * Feature Branch HEAD: `dca9130ae8126110ebd68f4836743fe60e66a36e`
  * Pull Request: [PR #8](https://github.com/edonahue/charted-currents/pull/8)
  * Merge Commit SHA: `1c55573637a28ee1c6ad50f9b2c77cbc1fe46bb0` (2026-09-08T00:50:20-04:00)
  * Main CI Run ID: `34188412513` (`success`)
  * Cloudflare Production Deployment: `4e5a4219-334f-4d29-9d10-0c66e43e10a5` (check-run `101941938790`, `success`)
  * Hosted Verification Timestamp: `2026-09-08T00:57:07-04:00` (12/12 automated production smoke checks passed on `https://charted-currents.com/`)
  * Original Packet 8 WebP SHA: `b1a03f4ee7dd2664ff035bb7ef1d893297a7d4554b73ad640eb424075b318cf8`
  * Corrected Canonical WebP SHA: `1250d8864beb684357f3e3ec7dc066be1e49d39160ad6297cf4004115befb0d5`
* **Category**: Cartographic georeference / Class F (spatial alignment) and Class B (transformation parameter) assertion correction
* **Impacted Objects**:
  * Assertion: `ast_loc_moll_georeference` in `public/data/sources.json`
  * Entity: `visual_moll_west_indies_1715` in `public/data/entities.json`
  * Acquisition Report: `data/source_acquisitions/loc_gm71005442/georeference_report.json`
  * Canonical GCP Fixture: `data/source_acquisitions/loc_gm71005442/gcp_audit.json`
  * Graticule Audit Fixture: `data/source_acquisitions/loc_gm71005442/graticule_audit.json`
  * Derivative Image: `public/assets/visuals/moll-west-indies-1715-rectified.webp`
  * User Interface Component: `src/components/map/MapViewport.astro`
  * Test Suite: `tests/test_period_map_layer.py`

### 1. Previous Claimed State (Packet 8 Baseline)
* **Transformation Method**: Second-order polynomial warp (`gdalwarp_polynomial_order_2`).
* **Reported Metrics**: In-sample RMSE `85.78 km`; LOOCV RMSE `209.65 km` (severe cross-validation discrepancy indicating overfitting and local control error).
* **Control Points**: Exactly 14 ground control points including off-sheet Cape Hatteras (`[2980, 740]`) and Bermuda (`[3880, 890]`) derived from an uncalibrated pixel scale, introducing 300–1,000 km control coordinate errors.
* **Inset Masking**: Inset panels were unmasked, warping five distinct local-scale harbor draughts into open-ocean Atlantic coordinates.
* **Graticule Representation**: Described informally as possibly Mercator-derived without empirical measurement.

### 2. Nature of Challenge & Error Analysis
* **Maintainer Challenge**: In manual visual inspection of Packet 8 preview, the Herman Moll overlay showed marked distortion against modern coastline geography: Florida warped west into the Gulf of Mexico, Cuba exhibited severe bending, and coastal features drifted hundreds of kilometers from their true coordinates.
* **Empirical Audit Findings**:
  1. *Pixel Mis-Picks & Baseline Defect*:
     - Port Royal: Picked on the north Jamaican coast rather than Port Royal / Kingston Harbour on the south.
     - Havana: Picked near Matanzas / Cárdenas Bay rather than Havana harbor entrance.
     - Cape Hatteras: Picked at an arbitrary pixel on the North Carolina sound; Moll's copperplate physically terminates at ~33°N, placing Hatteras (>35°N) off-sheet.
     - Uncalibrated Scale: The 14 Packet 8 GCP coordinates were scaled inconsistently with the canonical scan.
  2. *Polynomial Amplification*: Fitting a second-order polynomial through those flawed controls curled coordinate space, creating severe non-rigid buckling.
  3. *Graticule Audit*: Physical measurement of engraved latitude parallels along neatlines ($10^\circ, 15^\circ, 20^\circ, 25^\circ, 30^\circ\text{N}$) revealed strictly linear spacing ($122.0\text{ px/deg}$, $R^2 = 0.999951$, max residual $10.3\text{ px}$), conclusively demonstrating a regular linear/equidistant cylindrical-style graticule rather than Mercator ($R^2 = 0.999585$, max residual $21.8\text{ px}$).
  4. *LOC Inset Audit & Bermuda Classification*: The authoritative Library of Congress record (`gm71005442`, `G4390 1715 .M6`) lists exactly six insets:
     1. La Vera Cruz (harbor draught, upper right)
     2. A draught of ye bay & citty of Havana (harbor draught, upper right)
     3. The bay of Porto Bella (harbor draught, upper right)
     4. A draught of St. Augustin and its harbour (harbor draught, upper right)
     5. A draught of ye citty of Cartagena its harbour & forts (harbor draught, upper right)
     6. The city of Mexico in New Spain (panoramic view, lower-left margin, strictly outside the neatline crop $y \le 2895$)
     Per review directive R15, Bermuda is **not** one of the six catalogued insets; it has no inset compartment border and is engraved as continuous main-chart geography in the North Atlantic. It is fully preserved and unmasked.

### 3. Corrected State & Rationale
* **Audit & Selection**: Verified 13 high-confidence main-chart coastal control points on the canonical master scan (`data/raw/loc_gm71005442/moll-1715-loc-master.jpg`, $6025 \times 3636$, SHA-256 `5810c09c6c4185633be6f8b9cb1a19795d04cc0ac9a7f33ee90243395cf04f82`). Excluded off-sheet Hatteras and margin views.
* **Pinpointed Key Features**:
  - Willemstad, Curaçao: Pinpointed to the engraved harbor inlet at Bay St. Anna ($x=4365, y=2588$), dropping its LOOCV error from $238.49\text{ km}$ to $131.69\text{ km}$.
  - Cartagena, Colombia: Pinpointed to the Boca Chica entrance symbol on the coast ($x=3410, y=2835$), reducing LOOCV error to $79.22\text{ km}$.
* **Transformation Method**: First-order Affine transformation (`gdalwarp_affine_order_1`). An affine warp scales, translates, and rotates the linear cylindrical plate without introducing synthetic polynomial curvature.
* **Comparative Benchmark (Full Scope vs Common Core)**: Benchmarked Candidate C (Full Main Chart Affine, 13 GCPs) against Candidate F1 (Inner-Basin Controls Affine, 10 GCPs; a full-chart affine fit using ten inner-basin controls without peripheral constraints). Because headline RMSE evaluates different populations (13 vs 10 GCPs), Candidate C was also evaluated across the exact same 10 common-core Caribbean basin control points used by F1:
  - Both models use the identical 6-parameter affine transformation; Candidate C utilizes 13 GCP constraints while Candidate F1 utilizes 10.
  - On the 10 common points, LOOCV RMSE is effectively tied (`102.07 km` for C vs `101.16 km` for F1, delta `0.91 km`).
  - Candidate C achieves lower mean error (`93.14 km` vs `96.50 km`) and lower median error (`83.11 km` vs `97.94 km`, delta `-14.83 km`) across the common core.
  - Candidate C stabilizes full-plate geometry without the unconstrained 9% vertical over-stretching (3533 vs 3241 lines) produced by Candidate F1 under unconstrained outer-field extrapolation, and preserves Moll's eastward/transatlantic Flota track markings within the retained chart field (*"and ye several tracts made by ye galeons and flota from place to place"*) alongside Florida and the Lesser Antilles to Barbados. Candidate F1 derivative is generated into `data/working/review/` as a non-production review artifact and kept out of `public/` assets.
* **Harbor Inset Masking**: Applied transparent alpha mask across three exact bounding boxes covering the five catalogued harbor draught insets inside the neatline crop:
  - Box A: Havana, Porto Bella, Cartagena ($x \in [4831, 5963], y \in [91, 1234]$)
  - Box B: La Vera Cruz ($x \in [4481, 4831], y \in [233, 439]$)
  - Box C: St. Augustin ($x \in [4188, 4831], y \in [439, 850]$)
  Bermuda ($x \in [4400, 4830], y \in [95, 230]$) sits north of Box B and west of Box A, remaining completely unmasked.
* **Final Verified Metrics**:
  - In-sample RMSE: `79.57 km`
  - LOOCV RMSE: `107.68 km` (49% reduction in cross-validation error from Packet 8's `209.65 km`)
  - LOOCV Median Error: `86.99 km`
  - LOOCV 90th Percentile: `171.41 km`
  - LOOCV Maximum Error: `171.68 km` (Bridgetown, Barbados, reflecting 18th-century Lesser Antilles longitude displacement)
  - Willemstad LOOCV Error: `131.69 km` (passing the $\le 190\text{ km}$ quality gate)
  - Derivative Dimensions: `2560 x 1422 px` (intermediate uncropped warped TIFF: `5832 x 3241 px`)
  - Output File Size: `830,286 bytes` (WebP format, SHA-256: `1250d8864beb684357f3e3ec7dc066be1e49d39160ad6297cf4004115befb0d5`)
  - Geographic Bounding Box: `[[-103.504252, 34.004028], [-54.900389, 34.004028], [-54.900389, 9.146624], [-103.504252, 9.146624]]`

### 4. Machine-Checkable Regression Invariants
* Unit test suite `tests/test_period_map_layer.py` enforces:
  - `test_loc_source_provenance_and_rights`: Verifies LOC source rights, holding, and call number.
  - `test_source_record_and_inspection_state`: Verifies `digital_content_inspected` state.
  - `test_visual_entity_attributes`: Verifies WebP asset existence and $\le 1.5\text{ MB}$ asset budget.
  - `test_georeferencing_deterministic_reproduction`: Verifies exactly 13 GCPs, Order 1 affine warp, dimensions (`2560 x 1422`), and geographic bounds.
  - `test_georeferencing_quality_acceptance_thresholds`: Enforces in-sample RMSE $\le 100\text{ km}$ and LOOCV RMSE $\le 130\text{ km}$.
  - `test_individual_port_tolerances`: Verifies individual port LOOCV errors (Havana $\le 160\text{ km}$, Port Royal $\le 160\text{ km}$, San Juan $\le 120\text{ km}$, Santo Domingo $\le 80\text{ km}$, Portobelo $\le 100\text{ km}$, Cartagena $\le 200\text{ km}$, Willemstad $\le 190\text{ km}$).
  - `test_loc_inset_exclusion_and_bermuda_invariants`: Verifies 6 catalogued LOC insets, 5 masked inside neatline crop, Mexico City outside crop, and Bermuda preserved unmasked.
  - `test_georeferencing_epistemic_honesty`: Enforces honest epistemic disclaimer in report.
  - `test_cartographic_assertions`: Verifies published assertion records match derivation parameters.
  - `test_acquisition_metadata_invariants`: Verifies Bowles imprint and `[1715?]` date uncertainty.
  - `test_candidate_benchmark_and_common_core_invariants`: Verifies Candidate C vs F1 full scope and common-core metrics, mathematical delta consistency, non-production working directory storage of review assets, public asset hygiene (`public/assets/visuals/review` absence), and exclusion of unverified claims or forbidden terms.

---

## Correction proposal: `CORR-20261117-01`

- **Status:** implemented locally for Packet 12 review; not accepted or published.
- **Category:** inspection-state presentation; no corpus values or evidence states changed.
- **Previous version:** campaign baseline `3e6ef52`, `EntityInspector.astro` crew heading
  “Examined Crew Depositions” and caption “Sourced depositions recorded in Prize Court examinations.”
- **Concern:** that blanket heading can imply project examination of original
  depositions. The displayed records are inspected research-dataset rows.
- **Repository evidence:** `sr_imlm_crew_5035`, `sr_imlm_crew_5036`,
  `sr_imlm_crew_5037`, and parent `sr_imlm_ship_2052` have
  `dataset_record_inspected`. Source `src_tna_hca_32` explicitly says physical
  manuscripts at Kew were not independently examined by Charted Currents.
- **Proposed presentation:** “Recorded crew”; “Crew entries from inspected dataset
  records. Original manuscripts were not independently examined by Charted Currents.”
- **Related campaign correction:** source containers without item-level records
  explicitly state that no item-level inspection record is published. Containers
  with records but no selected item ask the reader to select a record. Neither
  case receives an inferred inspection state.
- **Review basis:** independent agent identified the mismatch; primary agent
  checked the existing published record/source metadata. This is process QA, not
  new historical corroboration or a new archival inspection.
- **First corrected public version:** pending external acceptance and publication.

---

## Correction Entry: `CORR-20261204-01`

* **Date**: 2026-12-04
* **Status**: `accepted — merged — hosted_verified` (external review accepted; [PR #22](https://github.com/edonahue/charted-currents/pull/22) merged via commit `ae3ce9c`; hosted production verified 2026-12-04)
* **First Corrected Corpus Version**: `1.2.1` (supersedes `0.1.0`–`1.2.0` for affected legacy IMLM crew entries and `1.2.0` for `occ_person_crespo_6087_master`)
* **Category**: Source transcription / dataset-row fidelity (Class A) and recorded date-range preservation
* **Supporting Source & Manifest**:
  * Pinned acquisition manifest: `data/acquisition/imlm_ukda_852135.json` (UK Data Service ReShare SN 852135, `Crew.csv` and `Ship.csv`)
  * Crespo DynCoopNet `NAVIOS` row `6087` (`sr_crespo_navio_6087`, `ast_crespo_6087_year: "1674-1675"`)
* **Impacted Objects**:
  * `data/reviewed_corpus.yml` (22 `crew_occurrences`, 22 `source_records`, 22 `assertions`, and `occ_person_crespo_6087_master`)
  * Published outputs regenerated via `npm run data:build`: `public/data/entities.json`, `public/data/sources.json`, `public/data/manifest.json`
  * Inspector & domain types: `src/lib/domain/types.ts`, `src/lib/inspector/controller.ts`
  * Validators & regression tests: `scripts/validate-published-data.mjs`, `tests/test_imlm_crew_fidelity.py`, `tests/test_validator_negative.mjs`

### 1. Previous Claimed State (`0.1.0`–`1.2.0`)
1. **Legacy Phase 1 IMLM `crew_occurrences` (22 records across 13 ships):** Prior to Packet 16's acquisition and SHA-256 pinning of the real UK Data Service ReShare `852135` `Crew.csv` table, 22 early Phase 1 `crew_occurrences` (`occ_crew_5320`, `5321`, `5301`, `5189`, `5190`, `5174`, `3816`, `3817`, `3037`, `3038`, `4901`, `4902`, `3832`, `3833`, `3145`, `3146`, `4001`, `4002`, `4821`, `4822`, `4873`, `4874`) and their paired `sr_imlm_crew_*` / `ast_crew_*` entries carried mismatched `IdCrew` identifiers and non-matching personal names, ranks, birthplaces, and residences relative to `Crew.csv`. None of those 22 legacy `crew_occurrences` were ever promoted to `persons` or `person_occurrences`.
2. **Crespo `occ_person_crespo_6087_master` (`1.2.0`):** Recorded `year_as_recorded: 1674` without an end year, even though `ast_crespo_6087_year` preserves `raw_value: "1674-1675"`, causing `renderPerson()` to display `1674 Master` instead of `1674–1675 Master`.

### 2. Nature of Challenge & Empirical Audit Findings
* **Discovery:** During Packet 19's independent read-only historical integrity audit, 3 candidate masters (`occ_crew_5301`, `occ_crew_3816`, `occ_crew_4873`) were checked against pinned `data/raw/imlm_ukda_852135/Crew.csv` and found not to exist under those `IdCrew`/vessel pairings. A full corpus-wide audit in Packet 20 verified:
  * **29/29** IMLM `ship_occurrences` matched `Ship.csv` 100%;
  * **41/63** `crew_occurrences` (the 4 original `Richard & Sarah` / `William` rows `5035`, `5036`, `5037`, `5508` plus all 37 Packet 16 and Packet 18 adapter-extracted rows) matched `Crew.csv` 100%;
  * **22/63** legacy Phase 1 `crew_occurrences` across 13 ships (`1245`, `1278`, `1511`, `1516`, `1582`, `1964`, `1982`, `1993`, `2098`, `2106`, `2144`, `2154`, `2155`) did not match `Crew.csv`.
* **Post-PR #21 Codex Review Finding:** `chatgpt-codex-connector[bot]` flagged that `occ_person_crespo_6087_master` truncated `1674-1675` to `1674` in the person inspector's archival-occurrence list.

### 3. Corrected State & Rationale
* **Exact 1-to-1 Replacement from Pinned `Crew.csv` (22 records):** Every one of the 13 affected ships has the exact same crew row count in `Crew.csv` (22 real rows total). All 22 mismatched legacy `occ_crew_*`, `sr_imlm_crew_*`, and `ast_crew_*` entries were replaced deterministically from pinned `data/raw/imlm_ukda_852135/Crew.csv` and `Ship.csv`:
  * `occ_ship_imlm_2154` (*Sarah Galley of London*): `5320` → `5302` (*William Jacobs*, `passenger`)
  * `occ_ship_imlm_2155` (*Stapleton*): `5321` → `5303` (*Jacob Warren*)
  * `occ_ship_imlm_2144` (*Thomas & John of Bristoll*): `5301` → `5273` (*Henry Purser*, `master`)
  * `occ_ship_imlm_2106` (*Samuel of London*): `5189`, `5190` → `5194` (*Daniel Dayley*, `mate`), `5195` (*John Gardener*)
  * `occ_ship_imlm_2098` (*Success of Boston*): `5174` → `5169` (*John Thompson*, `Saylor`)
  * `occ_ship_imlm_1511` (*John & Susanna of Bristoll*): `3816`, `3817` → `3871` (*Peter Bush*, `mate`), `3872` (*John Felleton*, `Surgeon`)
  * `occ_ship_imlm_1245` (*St Francis de Rochelle*): `3037`, `3038` → `3155` (*Abraham Carou*, `magister navis`), `3156` (*Jean Dautreau*, `naut`)
  * `occ_ship_imlm_1993` (*St Peter Galley*): `4901`, `4902` → `4905` (*Jean de la Roche*, `magister navis`), `4906` (*Jean Merlane*, `nauta`)
  * `occ_ship_imlm_1516` (*John & James de Rochell*): `3832`, `3833` → `3882` (*Stephan Monsieur*, `magister navis`), `3883` (*Daniel Gounaund*, `carpenter`)
  * `occ_ship_imlm_1278` (*Francis Ameriquain de Nantes*): `3145`, `3146` → `3222` (*Allain Bredet*, `magister navis`), `3223` (*Pierre Bonduell*, `naut`)
  * `occ_ship_imlm_1582` (*St John Baptiste of St Augustine*): `4001`, `4002` → `3996` (*Salvador do Morales*, `nauta`), `3997` (*Sebastian Hernandez*)
  * `occ_ship_imlm_1964` (*St Patrick & St Paul*): `4821`, `4822` → `4845` (*Abat Sabature*, `second captain`), `4846` (*Charles Pourveniere*, `mate`)
  * `occ_ship_imlm_1982` (*Port Royal of Biddeford*): `4873`, `4874` → `4882` (*Richard Pearle*, `magister navis`), `4883` (*John Whitson*, `nauta`)
* **Result:** **63/63** `crew_occurrences` now match pinned `Crew.csv` 100% on `IdCrew`, `IdSchipVerwijzing`, `CrewFirstName`, `CrewLastName`, and raw `CrewRank`.
* **Recorded Date-Range Preservation:** Added `year_end_as_recorded: 1675` to `occ_person_crespo_6087_master` and updated `renderPerson()` in `src/lib/inspector/controller.ts` to render `1674–1675 Master`.

### 4. Machine-Checkable Regression Invariants
* `tests/test_imlm_crew_fidelity.py`:
  * Enforces that none of the 22 withdrawn legacy `occ_crew_*` / `sr_imlm_crew_*` / `ast_crew_*` IDs remain in `data/reviewed_corpus.yml`.
  * Enforces that `occ_person_crespo_6087_master` preserves both `year_as_recorded: 1674` and `year_end_as_recorded: 1675`, and that all `person_occurrences` linked to a `YYYY-YYYY` `year` assertion preserve both bounds.
  * When pinned `data/raw/imlm_ukda_852135/Crew.csv` is present locally, verifies 100% row-for-row fidelity across all 63 `crew_occurrences` against `Crew.csv` (`IdCrew`, `IdSchipVerwijzing`, `CrewFirstName`, `CrewLastName`, `CrewRank`).
* `scripts/validate-published-data.mjs` + `tests/test_validator_negative.mjs`:
  * Rejects any published `person_occurrence` whose linked `year` assertion carries a `YYYY-YYYY` range without matching `year_as_recorded` and `year_end_as_recorded`.

---

## Correction Entry: `CORR-20261206-01`

* **Date**: 2026-12-06
* **Status**: `accepted — merged — hosted_verified` (external review accepted; [PR #30](https://github.com/edonahue/charted-currents/pull/30) merged via commit `96d3e53799152f9fd78e158962b659cdb5bd7d43`; hosted production verified 2026-12-06 on `https://charted-currents.com/data/manifest.json` `2.0.0`)
* **First Corrected Corpus Version**: `2.0.0` (supersedes `0.1.0`–`1.9.0` for `place_st_domingo` navigation reference coordinate and `1.0.0` of `data/mapping/place_aliases.yml` for bare `"St Domingo"` alias scoping)
* **Category**: Cartographic / geographic reference disambiguation (`colony_or_island` navigation coordinate) and cross-imperial toponym resolution guard
* **Impacted Objects**:
  * Place entity: `place_st_domingo` in `data/reviewed_corpus.yml`, `public/data/entities.json`, `public/data/ports.geojson`
  * Display edges in `public/data/routes.geojson`:
    * `display_edge_place_rochelle_place_st_domingo`
    * `display_edge_place_st_domingo_place_nantes`
    * `display_edge_place_st_domingo_place_rochelle`
  * Place-alias authority & adapters: `data/mapping/place_aliases.yml` (`version: "1.1.0"`), `data/pipeline/adapters/crespo_adapter.py`, `data/pipeline/adapters/imlm_adapter.py`
  * Regression tests: `tests/test_place_aliases.py`, `tests/test_imlm_adapter.py`, `tests/test_packet28_commodity_and_hispaniola.py`

### 1. Previous Claimed State (`0.1.0`–`1.9.0`)
1. **Reference Coordinate Placement:** `place_st_domingo` (`Saint-Domingue (Hispaniola)`, `geographic_precision: "colony_or_island"`, `geometry_provenance: "modern_generalized_navigation_reference"`) was assigned `[-69.9312, 18.4861]` — a modern point in western Santo Domingo city on **southeastern Hispaniola**, only ~5.1 km west of Spanish colonial `place_santo_domingo` (`[-69.8833, 18.4764]`).
2. **Unconditional Bare Alias:** `data/mapping/place_aliases.yml` listed bare `"St Domingo"` unconditionally under `place_st_domingo.aliases`, meaning a non-French HCA 32 or English colonial record without a Crespo `LUGARES` ID could have silently resolved Spanish Santo Domingo to French `place_st_domingo`.

### 2. Nature of Challenge & Empirical Audit Findings
*Tracked in `docs/FOLLOWUPS.md` (Data §5) and evaluated in Packet 28:*
* All 6 published vessels connected to `place_st_domingo` (`IMLM 1245` *St Francis de Rochelle*, `1394` *Hardie La Rochelle*, `1407` *Hope of Peace de Nantes*, `1678` *Le Michael Galere de Rochelle*, `1993` *St Peter Galley*, and `2073` *Royal of Nantes*; `1704–1711`) are French Atlantic merchant voyages sailing between **La Rochelle** or **Nantes** and **French western Hispaniola (Saint-Domingue)**.
* Plotting `place_st_domingo` at `-69.9312°` visually stacked French Saint-Domingue endpoints directly on top of Spanish Santo Domingo harbor on southeastern Hispaniola, obscuring the imperial and geographic division of Hispaniola following the Treaty of Ryswick (1697).

### 3. Corrected State & Rationale
1. **Western Hispaniola Generalized Reference Coordinate:** Updated `place_st_domingo.coordinates` to `[-72.5333, 18.5108]` (Léogâne / Cul-de-Sac coast on the Gulf of Gonâve — the administrative seat of the French colony of Saint-Domingue during `1694–1711`), preserving `geographic_precision: "colony_or_island"` and `geometry_provenance: "modern_generalized_navigation_reference"` and linking all 6 French Saint-Domingue voyage assertions (`ast_1245_voyage`, `ast_1394_voyage`, `ast_1407_voyage`, `ast_1678_voyage`, `ast_1993_voyage`, `ast_2073_voyage`). This establishes ~279 km of honest west–east separation from Spanish `place_santo_domingo` (`[-69.8833, 18.4764]`).
2. **Context-Scoped `"St Domingo"` Resolution:** Moved bare `"St Domingo"` from unconditional `aliases` into `context_scoped_aliases` (`allowed_contexts: ["imlm_french_voyage", "french_atlantic"]`, `fallback_status: "ambiguous_requires_context"`). `IMLMAdapter` derives `"imlm_french_voyage"` strictly when a counterpart voyage endpoint or owner residence resolves in `place_aliases.yml` to a `polity_context: "french_atlantic"` place; bare `"St Domingo"` without French context now returns `(None, "ambiguous_requires_context")` instead of silently resolving.

### 4. Machine-Checkable Regression Invariants
* `tests/test_place_aliases.py` & `tests/test_imlm_adapter.py`:
  * Verifies `PlaceAliasResolver.resolve("St Domingo")` returns `(None, "ambiguous_requires_context")` when `context=None`, and `("place_st_domingo", "mapped_by_context_alias")` when `context="imlm_french_voyage"`.
  * Verifies non-French IMLM rows with bare `"St Domingo"` (e.g. `London → St Domingo`) remain unresolved (`ambiguous_requires_context`).
* `tests/test_packet28_commodity_and_hispaniola.py`:
  * Enforces `place_st_domingo` longitude `< -71.5` on western Hispaniola and great-circle separation `> 200 km` from `place_santo_domingo`.

---

## Correction Entry: `CORR-20261206-02`

* **Date**: 2026-12-06
* **Status**: `accepted — merged — hosted_verified` (external review & historical audit passed; [PR #31](https://github.com/edonahue/charted-currents/pull/31) merged via commit `1f8d745`; hosted production verified on `https://charted-currents.com/data/manifest.json` `2.1.0`)
* **First Corrected Corpus Version**: `2.1.0` (supersedes `0.6.0`–`2.0.0` for `FLOTAS` row `189` `fleet_convoy` fields on `occ_ship_crespo_4493`, `occ_ship_crespo_4501`, `occ_ship_crespo_4494`, and `occ_ship_crespo_4495`)
* **Category**: Source-neutral schema generalization (`GEMINI.md` Invariant #14) and historical convoy vs dataset carrier-typology separation
* **Supporting Source & Manifest**:
  * CrespoDynCoopNet `FLOTAS` row `189` (`sr_crespo_flota_189`, `ast_crespo_flota_189_title`, `FLOTA = "Barco Holandés"`, `2,221` linked `TODOSNAVIOS` rows; `ID FLOTA TOTAL`, `ORIGEN`, `DESTINO`, `FECHA`, and parenthetical commander all null in `data/candidates/crespo/flotas_rows.json`)
* **Impacted Objects**:
  * `data/reviewed_corpus.yml` (`occ_ship_crespo_4493`, `occ_ship_crespo_4501`, `occ_ship_crespo_4494`, `occ_ship_crespo_4495`)
  * `public/data/entities.json`
  * Schema, compiler, inspector, and validators: `src/lib/domain/types.ts`, `data/pipeline/build_corpus.py`, `src/lib/inspector/controller.ts`, `scripts/validate-published-data.mjs`
  * Regression tests: `tests/test_validator_negative.mjs` (Test 37), `tests/test_packet29_convoys_and_na.py`

### 1. Previous Claimed State (`0.6.0`–`2.0.0`)
In Packets 6 and 24, `occ_ship_crespo_4493` (`1706`), `occ_ship_crespo_4501` (`1700`), `occ_ship_crespo_4494` (`1716`), and `occ_ship_crespo_4495` (`1727`) populated `fleet_convoy` for Crespo `FLOTAS` row `189` (`Barco Holandés`) using synthetic placeholder fields (`commander_display: "Dutch Carrier Context"`, `fleet_origin: "Curazao"`, `fleet_destination: "Amsterdam"`) because the early `FleetConvoyContext` validator required `commander_display`, `fleet_origin`, and `fleet_destination` on every `fleet_convoy` object.

### 2. Nature of Challenge & Empirical Audit Findings
* **Source Inspection:** In pinned `data/raw/crespo/CrespoDynCoopNetDATASETS.mdb` (`FLOTAS` table), `ID = 189` contains only `FLOTA = "Barco Holandés"` across `2,221` linked `TODOSNAVIOS` rows spanning multiple decades, with null commander, null origin, null destination, and null date. It is a scholarly dataset carrier-nationality classification, not a single historical convoy sailing together under a fleet commander.
* **Product Risk:** When introducing the first-class Fleet & Convoy Explorer (`entities.convoys`) in Packet 29, treating `FLOTA 189` identically to commanded Spanish Carrera convoys (*Galeones de 1684*, *Flota a Nueva España de 1706*, etc.) would misrepresent a multi-decade carrier-typology bucket as a single sailing convoy and display `"Dutch Carrier Context"` under `"Fleet Commander"`.

### 3. Corrected State & Rationale
1. **Generalized `convoy_kind` Discrimination:** Added `convoy_kind: "historical_convoy" | "carrier_classification"` to `FleetConvoyContext`. Reclassified `occ_ship_crespo_4493`, `4501`, `4494`, and `4495` to `convoy_kind: "carrier_classification"` and removed the synthetic `commander_display`, `fleet_origin`, and `fleet_destination` strings.
2. **Strict Exclusion from `entities.convoys`:** Only genuine commanded convoys (`convoy_kind: "historical_convoy"`) compile into `entities.convoys` (`7` Carrera convoys across `1650–1706`). In the Ship Inspector, `carrier_classification` renders under an honest **Dataset Carrier Classification** heading (`Carrier Category: Barco Holandés`) with an explicit caveat noting `2,221` linked rows in Crespo `FLOTAS`.

### 4. Machine-Checkable Regression Invariants
* `scripts/validate-published-data.mjs` & `tests/test_validator_negative.mjs` (Test 37):
  * Rejects any `carrier_classification` entry carrying a synthetic `commander_display`, `fleet_origin`, `fleet_destination`, or `convoy_id`, and rejects any `entities.convoys` entry referencing `FLOTA 189` or carrier/dispatch bucket titles.
* `tests/test_packet29_convoys_and_na.py`:
  * Verifies all 7 published `entities.convoys` are genuine commanded historical convoys and verifies `occ_crespo_7488` (`1675` vs `FLOTA 153` `1664` upstream FK discrepancy) is excluded from `entities.convoys`.
