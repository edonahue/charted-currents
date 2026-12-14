# Pre-1650 Chronological Scope Research Study (`Early Foundations 1609–1649`)

## 1. Purpose & Non-Mutation Boundary

Charted Currents' published historical scope is **`1650–1730`** (`docs/HISTORICAL_SCOPE.md`, `corpus 2.9.0` discrete reviewed span `1650–1729`). As outlined in `docs/WESTERN_ATLANTIC_COVERAGE_RESEARCH.md` and `docs/SHIP_LOSS_AND_MATERIAL_AFTERLIFE_MODEL.md`, several high-interest threads fall earlier in the seventeenth century:
- ***Sea Venture* (`1609–1610`)** and the Bermuda-built Virginia pinnaces *Deliverance* & *Patience*;
- **Stephen Hopkins (`1609–1620`)** across *Sea Venture* / Jamestown and the *Mayflower* (`1620`), requiring strict Class D occurrence-level resolution across an archival gap;
- **1622 *Tierra Firme* / *Atocha*–*Santa Margarita* ship losses** off the Florida Keys (`docs/SHIP_LOSS_AND_MATERIAL_AFTERLIFE_MODEL.md`);
- Selected early seventeenth-century Carrera de Indias and Dutch/English Caribbean foundations (`1609–1649`).

This study audits existing codebase/validator assumptions and pinned primary datasets so a future maintainer **Architectural Decision Record (ADR)** can open an opt-in pre-1650 tier cleanly without distorting `1650–1730` timeline visual density or breaking `dataset_context.json` denominator guarantees. This document does **not** alter `TIMELINE_RANGE`, validator year checks, or published `1650–1730` bounds.

---

## 2. Exact Codebase & Validator Couplings (`1650–1730`)

Direct inspection identifies five concrete code and schema locations where `1650–1730` is currently enforced:

1. **Client Timeline Scale (`src/lib/time/config.ts`):**
   - Exports `TIMELINE_RANGE = { startYear: 1650, endYear: 1730 }` (`80`-year linear pixel axis). Stretching this axis back to `1609` (`121` years) in the default view would compress the dense `1684–1729` cluster by `~34%` horizontally while leaving a mostly empty `1610–1649` left apron.
2. **Temporal Presets (`src/lib/state/timeFilter.ts`):**
   - `TIME_FILTER_PRESETS.all` binds `{ id: "all", label: "All (1650–1730)", startYear: 1650, endYear: 1730 }` alongside the two focused sample windows (`1684–1695` and `1702–1712`).
3. **Timeline Rail Geometry (`src/components/timeline/TimelineRail.astro`):**
   - Hardcodes `majorYears = [1650, 1670, 1690, 1710, 1730]`, `allDecades = [1650..1730]`, `totalSpan = TIMELINE_RANGE.endYear - TIMELINE_RANGE.startYear`, and `aria-label="1650 to 1730 period rail"`. Any pre-1650 event plotted onto this linear scale today would yield a negative percentage offset and overflow the left rail border.
4. **Publication Validator (`scripts/validate-published-data.mjs`):**
   - Line `442` enforces `c.year >= 1650 && c.year <= 1730` on `entities.convoys`.
   - Line `823` enforces `datasetContext.metadata.baseline_period === "1650-1730"` and `total_records_in_baseline === 1928` (`line 824`).
   - `tests/test_historical_invariants.py` (`line 358`) likewise asserts `1650 <= props["associated_record_year"] <= 1730` on published `routes.geojson` edges.
5. **Dataset Context Builder (`scripts/build-dataset-context.py`):**
   - Explicitly scopes the whole-dataset Crespo baseline denominator to `WHERE try_cast("AÑO" as INTEGER) BETWEEN 1650 AND 1730` (`total_records_in_baseline = 1928` across `TODOSNAVIOS`), ensuring `All (1650–1730)` vs `1684–1695` vs `1702–1712` comparisons share a clean integer-year Crespo corpus denominator.

---

## 3. Inventory of Already-Pinned Datasets Prior to `1650`

### 3.1 `CrespoDynCoopNetDATASETS.mdb` (`13,767` total `TODOSNAVIOS` rows)
- **Window Breakdown:** Out of `13,767` total `TODOSNAVIOS` rows, `3,178` carry integer-prefixed `1650–1730` years (of which `1,928` integer-year `1650–1730` rows form `dataset_context.json` `total_records_in_baseline`), `4,065` carry years `> 1730`, `6,509` have blank or non-4-digit-year-prefixed `AÑO` values (`6,467` without leading digits and `42` starting with 1–2 digit day fragments), and **`15` rows `< 1650`** span `8` discrete year values (`1515`, `1609`, `1623`, `1624`, `1627`, `1642`, `1648`, `1649`):
  - **Source-Date Anomaly Flagged (`ID 3458`):** `1515 (26 de febrero)` — *Koningin Hester (De)*, `Curaçao → Middelburgh`, `FLOTA 189` (*Barco Holandés*). Dutch West India Company occupation of Curaçao occurred in **`1634`**, strongly indicating `1515` is a scholarly-dataset transcription typo (likely `1715` or `1615`/`1715`) rather than an authentic 1515 Dutch WIC Curaçao voyage. Must **never** be promoted as 1515 history without upstream erratum/correction review.
  - **1609 Caracas–La Guaira Pair (`2655`, `7391`):** *San Pedro de la Candelaria* (`FLOTA 202`), `Cádiz → Caracas` and `Caracas → La Guaira` (`1609`).
  - **1623–1627 Cartagena / Guayana Rows (`2741`, `2742`, `2601`):** *Nuestra Señora de la Concepción* (`1623`), *San Rafael* (`1624`), *La Concepción* (`1627`).
  - **1642 Dutch/Newfoundland Circuit (`2543`, `7134`, `7135`):** *James* (`Rotterdam → Plymouth → New Foundland → Pernambuco`, `1642`, `FLOTA 189`).
  - **1648–1649 Buenos Aires Registers (`4312`, `4329`, `4330`, `4374`, `4375`, `2877`):** Spanish South Atlantic voyages.
- **Note on 1622 *Tierra Firme* Loss:** Crespo `TODOSNAVIOS` does **not** automatically supply the 1622 *Atocha* / *Santa Margarita* loss dossiers; promoting `1622` fleet losses requires pinning AGI `Contratación` / Florida Division of Historical Resources / NOAA Sanctuary public-domain documentation directly.

### 3.2 `UKDA 852135` (`Ship.csv` — Prize Papers, `1650–1815`) & `NA 2.22.24`
- **`UKDA 852135`:** Title metadata spans `1650–1815`. A full programmatic scan of `Ship.csv` finds **zero genuine pre-1650 voyages** and two catalogued digitization/year typos (`IdShip 1776`, *Magdallein*, `Belfast → St Martin Island in France`, `ShipDateYear = '12'`; `IdShip 4044`, *Mary*, `Limerick → London`, `ShipDateYear = '1997'`).
- **`Nationaal Archief 2.22.24`:** Current reviewed corpus sample spans **`1655–1695`**, with zero pre-1650 rows.

---

## 4. Recommended ADR Architecture: Opt-In `"Early Foundations (1609–1649)"` Tier

If the maintainer approves pre-1650 historical expansion in a future phase, Charted Currents should **not** silently stretch `All (1650–1730)` or mix pre-1650 fragments into the `1650–1730` Crespo baseline denominator:

1. **Preserve Core `1650–1730` Baseline by Default:**
   - Keep `dataset_context.json` `baseline_period: "1650-1730"` (`total_records_in_baseline: 1928`) unchanged so `All (1650–1730)` quantitative baselines stay mathematically comparable.
2. **Add Explicit `chronological_tier` Metadata (`core_1650_1730` vs `early_foundations_1609_1649`):**
   - Allow `TimeFilterStore` / `TimelineRail` to toggle or switch into a clearly labeled **`Early Foundations (1609–1649)`** prequel band (or segmented dual-scale timeline) rather than squeezing 1609–1649 whitespace onto the `1650–1730` main rail.
3. **Require Dedicated Primary-Source & Ethics Dossiers First:**
   - ***Sea Venture* (`1609–1610`):** Strachey `1610/1625`, Jourdain `1610`, Virginia Company records, plus `named_area_only` coordinate protection for St. George's reef sites.
   - **Stephen Hopkins (`1609–1620`):** Explicit `probable_match` Class D resolution edge linking `1609–1610` Bermuda/Jamestown occurrence and `1620` *Mayflower* / Plymouth occurrence with transparent evidentiary-gap prose and Class E biographical citations.
   - **`1622` *Tierra Firme* Fleet Losses:** Separate `ship_loss_event` / `wreck_site` / `museum_object` entities keeping commercial salvage vs public/academic stewardship distinct and withholding sensitive Florida Keys coordinates (`publication_precision: "named_area_only"`).
   - **Northern Cartography Overlay:** Follow `docs/WESTERN_ATLANTIC_COVERAGE_RESEARCH.md` §2.2 (John Smith *Virginia* `[1612/1624]`, Blaeu/Speed *Barmudas* `[1630s]`, or Thornton `[1700–1728]`) rather than distorting the Herman Moll `[1715?]` Caribbean sheet north of `34.00°N`.
