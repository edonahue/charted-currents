# Roadmap

## Phase 0 — documented stub
Project/product docs, source registry, rights policy, data model, design references, agent contract.

## Phase 1 — beautiful vertical slice
Astro/TypeScript, MapLibre, original light historical-atlas design system, inspector architecture, timeline skeleton, verified corpus (22 canonical vessels, 16 events, 12 sources, 21 routes, 29 places), provenance UI, period-map/reference layer (Herman Moll [1715?] corrected via CORR-20260906-01 Candidate C affine transform), first privateering encounter & imperial petition (Packet 11), automated quality & accessibility instrumentation (`scripts/quality-audit.mjs`), responsive/accessibility passes.

*Completed / Active Milestones*:
- Packets 1–9: Core pipeline, Carrera de Indias, Dutch Caribbean, Prize Papers documentary thread, Herman Moll period map layer.
- CORR-20260906-01: Herman Moll georeference quality pass (13 Candidate C GCPs, affine transform, unprojected inset preservation). Accepted, merged, and hosted-verified.
- Packet 11: First bounded privateering encounter & prize connection (*Richard & Sarah*, 1705, TNA `CO 138/11` and `HCA 32/80`) + automated design/usage/accessibility instrumentation slice (`review:quality`, `review:quality:full`, axe-core 6 UI states, 5 viewports, 5 journeys). Accepted, merged, and hosted-verified.
- Product Polish Interstitial 1: Narrow-screen mobile map control non-collision (390px/430px), dataset-context badge contrast elevation (`--cc-ink-soft`), timeline button accessibility naming, and native CDP keyboard test proof (Journey 5). Accepted, merged, and hosted-verified.
- Cartographic Styling Refinement (PR #12, `e82e1c7`): Stepped modern coastline hierarchy (`cc-coastline-halo`/`cc-coastline-ink`), orientation water-label typography, restrained double-rule evidence framing, mobile `SourceDrawer` `85dvh` bottom sheet, and reversible Period Map coastline coexistence + affine-mismatch note. Accepted, merged, and hosted-verified.
- Packet 12 — Living Atlas (PR #13, `ef45e36`): Ocean-first free exploration, optional MapLibre globe with 2D fallback, interruptible/navigation-state boundaries, and integrated chart-to-record reading room with period-map comparison, reconciled with PR #12's cartographic refinements. See [`LIVING_ATLAS_CAMPAIGN.md`](LIVING_ATLAS_CAMPAIGN.md), [`living-atlas.json`](packets/living-atlas.json), and ADRs [0006](adr/0006-living-ocean-atlas.md) and [0007](adr/0007-navigation-state-and-adaptive-rendering.md). Accepted, merged, and hosted-verified on `https://charted-currents.com/`.

Shipwreck/museum enrichment is **not** a Phase 1 dependency. If a first-slice vessel happens to have unusually strong archaeological evidence, the model may preserve the linkage without expanding Phase 1 scope.

## Phase 2 — source adapters and deeper sample
CrespoDynCoopNet ingestion, Nationaal Archief `2.22.24` (Sailing Letters) CC0 EAD adapter, PARES/IMLM research/import utilities, selected open voyage sources, coverage reporting, entity-resolution workbench, more ships/Port Royal connections, document cards.

*Completed Phase 2 Milestones*:
- Packet 13 (`e153f38`, PR #14): Place-Alias Authority Table (`data/mapping/place_aliases.yml`), Ship-Resolution Evidence Rubric & Contradiction Engine (`data/pipeline/resolution/ship_rubric.py`, `docs/SHIP_RESOLUTION_RUBRIC.md`), and 10 multi-port CrespoDynCoopNet vessels across Veracruz, Portobelo, Cartagena de Indias, La Habana, and Santo Domingo (corpus `0.8.0`). Accepted, merged, and hosted-verified on `https://charted-currents.com/`.
- Packet 14 (`7a843ae`, PR #15): Nationaal Archief `2.22.24` (Sailing Letters / TNA HCA 32 Prize Papers) CC0 EAD XML extractor and source adapter (`na_sailing_letters_extract.py`, `na_sailing_letters_adapter.py`), 5 pinned METS manifests with verified SHA-256 checksums and persistent `hdl.handle.net` links, and 5 `metadata_only` prize-ship threads (corpus `0.9.0`: 37 ships, 7 persons, 32 places, 31 routes, 3 source coverages). Accepted, merged, and hosted-verified on `https://charted-currents.com/`.
- Packet 15 (`bfc7cd5`, PR #16): Generalized discrete timeline coverage (Crespo + NA `2.22.24` with shared-year deduplication and alternating staggering), lazy-loaded Corpus Coverage & Sample Scope panel in `SourceDrawer`, and behavioral verification of Packet 14 archival document cards. Accepted, merged, and hosted-verified on `https://charted-currents.com/`.
- Packet 16 (`ce9bea3`, PR #17): UK Data Service ReShare `852135` (IMLM) pinned SHA-256 acquisition manifest & verifier (`scripts/acquire-imlm.py`), reproducible extractor & adapter (`imlm_extract.py`, `imlm_adapter.py`), and 8 Greater Caribbean Prize Papers vessels + 19 crew depositions + 8 routes (corpus `1.0.0`: 45 ships, 45 crew occurrences, 39 routes, 28 display edges, 32 places). Accepted, merged, and hosted-verified on `https://charted-currents.com/`.
- Packet 17 (`d4460f3`, PR #18): Structured `component_rights` across all 12 sources with validator/negative-test enforcement and `SourceDrawer` display, plus static Entity-Resolution Workbench CLI (`data/pipeline/resolution/workbench.py`) and `ship_rubric.py` normalization upgrades. Accepted, merged, and hosted-verified on `https://charted-currents.com/`.
- Packet 18 (`960e4ed`, PR #19): French Antilles & Saint-Domingue IMLM expansion (6 vessels, 18 crew depositions, 6 schematic routes; corpus `1.1.0`: 51 ships, 63 crew occurrences, 45 routes, 30 display edges, 32 places). Accepted, merged, and hosted-verified on `https://charted-currents.com/`.
- Codex Review Remediation (`f1b0fd1`, PR #20): Remediated all 6 Codex review findings from PRs #14, #17, and #18 (`imlm_adapter.py` raw literal preservation, `ship_rubric.py` missing-discriminator/same-year-chronology/alias-pairing/year-range regex fixes, `workbench.py` dangling occurrence checks, and `1674–1675` route date-range preservation). Accepted and merged to `main`.

Begin passively flagging canonical vessels with plausible documented loss/wreck/museum leads; do not build a broad wreck database.

## Phase 3 — broader Greater Caribbean
Additional imperial/source traditions, person/merchant networks, commodities, capture/privateering data, richer context.

*Completed Phase 3 Milestones*:
- Packet 19 (`93bcb70`, PR #21): Multi-Tradition Master & Captain Person Network Expansion — 10 verified masters across IMLM `Crew.csv` and Crespo Carrera registers (corpus `1.2.0`: 17 persons, 21 person occurrences, 75 entity resolution edges). Accepted, merged, and hosted-verified on `https://charted-currents.com/`.
- Packet 20 (`ae3ce9c`, PR #22, `CORR-20261204-01`): Full 63-row IMLM `crew_occurrences` audit & remediation replacing all 22 mismatched pre-Packet-16 Phase 1 legacy crew rows across 13 ships with exact pinned `Crew.csv` rows, plus `1674–1675` recorded date-range preservation on `person_occurrences` and `tests/test_imlm_crew_fidelity.py` (corpus `1.2.1`). Accepted, merged, and hosted-verified on `https://charted-currents.com/`.
- Packet 21 (`1957fd6`, PR #23): Dutch-Spanish Caribbean Commodity Expansion — 4 multi-commodity CrespoDynCoopNet vessels (*Eyland Curaçao*, *Catalina\**, *Nuestra Señora de la Esperanza*, *Vrouw Maria*), 47 linked `MERCANCIAS` rows covering all 8 canonical facets (`goods_occurrences` `160` → `207`), 4 documented masters, dedicated `place_caracas` (`LUGARES 210`), and compiler route-year preservation (corpus `1.3.0`: 55 ships, 21 persons, 33 places, 49 routes, 31 display edges). Accepted, merged, and hosted-verified on `https://charted-currents.com/`.
- Packet 22 (`c7c126b`, PR #24): Verified IMLM Prize Papers Master & Captain Network Expansion — 10 `Crew.csv`-verified English and French masters/captains across 9 vessels with raw `Ship.csv` place-string fidelity (corpus `1.4.0`: 31 persons, 35 person occurrences, 93 entity resolution edges). Accepted, merged, and hosted-verified on `https://charted-currents.com/`.
- Packet 23 (`c821a67`, PR #25): Inter-Imperial La Guaira Intra-Caribbean Trade & Multi-Voyage Masters — dedicated `place_la_guaira` (`LUGARES 497`), 4 English sloop voyages (`4570`, `4572`, `4577`, `4579`, `1724–1725`), 25 inbound `MERCANCIAS` rows, 2 intra-Caribbean display edges (`Curaçao → La Guaira`, `Barbados → La Guaira`), and 2 multi-voyage `probable_match` masters (*Joseph Weste*, *Carlos Strahen*) (corpus `1.5.0`: 59 ships, 33 persons, 34 places, 53 routes, 33 display edges). Accepted, merged, and hosted-verified on `https://charted-currents.com/`.
- Packet 24 (`ba6bdf1`, PR #26): Early 1660s Dutch-Spanish Caribbean Commodity Voyages — 4 new mapped places (`Campeche`, `Maracaibo`, `Texel`, `Ameland`), 4 voyages (`3302`, `7566`, `7862`, `7782`, `1660–1665`), 15 `MERCANCIAS` rows, `1664–1665` route range preservation, and neutral `"maritime"` display-edge wording (corpus `1.6.0`: 63 ships, 33 persons, 38 places, 57 routes, 36 display edges). Accepted, merged, and hosted-verified on `https://charted-currents.com/`.
- Packet 25 (`6ee9465`, PR #27): French & English Caribbean Prize Papers Expansion — `place_st_malo` and `place_bordeaux`, 6 UKDA `852135` vessels (`2210`, `2145`, `1670`, `2215`, `2211`, `1997`), 20 `Crew.csv` depositions (`crew_occurrences` `63` → `83`), and 6 documented masters/captains (corpus `1.7.0`: 69 ships, 39 persons, 40 places, 63 routes, 39 display edges). Accepted, merged, and hosted-verified on `https://charted-currents.com/`.
- Packet 26 (`3891472`, PR #28): Continuous 1702–1712 Queen Anne's War IMLM Coverage — `place_le_havre`, 5 vessels from 1706 & 1708 (`929`, `1960`, `1847`, `1734`, `1970`), 10 `Crew.csv` depositions (`93/93` fidelity), and 4 documented captains achieving continuous year-by-year reviewed coverage across every year 1702–1712 (corpus `1.8.0`: 74 ships, 43 persons, 41 places, 68 routes, 40 display edges). Accepted and merged to `main`.

**Secondary material-afterlife lane:** for selected evidence-rich vessels, validate ship-loss events, archaeological wreck-site identities, investigations, recovered objects, and museum/repository links. Prefer a small number of deep examples over comprehensive wreck coverage. `Henrietta Marie` is the preferred first proof if it enters the corpus naturally.

## Phase 4 — analytical scale
Parquet/GeoParquet, PMTiles, predation denominator study, optional DuckDB-Wasm Lab, network analytics.

At scale, consider a targeted enrichment job that searches validated ship aliases against responsible archaeological/museum sources. Keep sensitive wreck geometry out of public artifacts.

## Phase 5 — reconstructed movement research
Period sailing/navigation model, winds/currents integration, explicitly reconstructed routes, richer temporal animation.

## Parallel source-access work
Original Naval Office Shipping Lists/archive access, BOA permission/API inquiry, Prize Papers rights/access review, Dutch/French source expansion, and targeted shipwreck/museum-source review as canonical vessels emerge.
