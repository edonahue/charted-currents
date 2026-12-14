# Western Atlantic Coverage Research Study

## 1. Scope & Research Question

Charted Currents centers on the Greater Caribbean (`1650–1730`), where documented Caribbean networks naturally connect outward to European ports (*Cádiz*, *Sevilla*, *London*, *Amsterdam*, *Brest*, *Nantes*, *La Rochelle*, *Bordeaux*, *Saint-Malo*) and selected North American endpoints (`docs/HISTORICAL_SCOPE.md`). Maintainer scoping adds a multi-phase research review of northward extension along the western Atlantic coast—to encompass Bermuda, the Chesapeake/Virginia tidewater, Delaware/Philadelphia, New York, and southern New England / Cape Cod—supporting potential future historical threads including ***Sea Venture* (1609)**, **Stephen Hopkins's Atlantic voyages (1609–1620)**, ***Whydah Gally* (1715–1717)**, and connected North American–Caribbean maritime trade without diluting the atlas's Greater Caribbean core or violating source/chronology/ethics guardrails.

This document records the codebase, cartographic, dataset-inventory, archival, rights, ethics, and entity-resolution boundaries established during Packet 37 (`corpus 2.6.0`). It is a **research and architectural readiness study**: it does **not** alter `INITIAL_MAP_VIEW`, expand timeline bounds pre-1650, or promote unverified ships/persons.

---

## 2. Current Runtime Geometry, Camera Presets & Period-Map Limits

### 2.1 MapLibre Orientation Presets & Camera Policy
Inspection of `src/lib/map/config.ts` and `src/lib/map/cameraPolicy.ts` establishes the exact current viewport posture:
- **`Caribbean` (`INITIAL_MAP_VIEW`):** center `[-72, 20]`, zoom `4`, projection `"mercator"`. Frames the Antilles, mainland Spanish Main, Gulf approaches, southern Florida, and Bahamas while keeping New England and Bermuda offscreen unless revealed on selection.
- **`Atlantic`:** center `[-40, 25]`, zoom `2.3`, projection `"mercator"`. Frames Western Europe, the Canaries/Azores gyres, Guiana, and the Caribbean simultaneously; includes Bermuda (`~32.3°N`) and the North American eastern seaboard inside the upper-left quadrant on desktop (`1440×900`), though at coarse regional scale.
- **`Globe`:** center `[-42, 23]`, zoom `1.8` (adaptive `globeOrientationZoom` for compact viewports), projection `"globe"`.
- **`revealSelection` (`src/lib/map/cameraPolicy.ts`):** When a selected route or place lies outside the unobstructed viewport (`visibleMapPadding`), `fitBounds(..., { padding, maxZoom: map.getZoom(), linear: true })` expands only as needed without zooming in automatically. Adding northern endpoints (e.g., Bermuda, Jamestown, Cape Cod, Boston) will therefore reveal properly on explicit selection without mutating the Caribbean-first landing camera.

**Design Recommendation:** Preserve `INITIAL_MAP_VIEW` (`[-72, 20]`, zoom `4`) as the Caribbean-first landing frame (`docs/HISTORICAL_SCOPE.md`) even if northern ports enter later. If Cape Cod / Boston / Bermuda traffic expands beyond occasional endpoints, add a reversible **`Western Atlantic`** orientation preset (e.g., center `[-72.5, 31.5]`, zoom `~3.4` bounding northern South America/Greater Antilles up through Cape Cod and Bermuda) or automatic sea-basin framing only under an approved UI ADR rather than replacing `Caribbean`.

### 2.2 Herman Moll `[1715?]` Reference Chart Coverage Ceiling
Inspection of `public/data/entities.json` (`visual_moll_west_indies_1715.georeference.coordinates`) shows the rectified Herman Moll chart spans approximately **`103.50°W` to `54.90°W`** and **`9.15°N` to `34.00°N`**. While it includes Charleston (`~32.8°N`) and Bermuda (`~32.3°N`, explicitly unmasked in `CORR-20260906-01`), **its northern border terminates well south of the Chesapeake (`~37°N`), Delaware Bay (`~39°N`), New York (`~40.7°N`), Cape Cod (`~42°N`), and Boston (`~42.4°N`)**.

Per `docs/LIVING_ATLAS_CHART_COMPARISON.md`, registering Western Atlantic ports north of `34°N` requires pairing any northern comparison work with scale-appropriate public-domain historical charts rather than stretching the Moll Caribbean sheet past its neatline. Candidate public-domain Library of Congress / NOAA / Norman B. Leventhal Map Center sheets to evaluate before implementation:
- Herman Moll, *A New Map of the North Parts of America claimed by France under ye Names of Louisiana, Mississipi, Canada and New France with ye Adjoyning Territories of England and Spain* `[1720]` (for 1710s–1720s colonial coastal comparison);
- John Thornton / Mount & Page *A New Chart of the Sea Coast of Newfound Land, New Scotland, New England, New York, New Jersey, with Virginia and Maryland* (`ca. 1700–1728`, public-domain hydrographic regional sheet matching the late-17th/early-18th-century working window);
- Early 17th-century Virginia/Bermuda context (strictly separate pre-1650 layer if *Sea Venture* enters later): John Smith (*Virginia*, `[1612/1624]`) and Willem Janszoon Blaeu / John Speed *Mappa Aestivarum Insularum, alias Barmudas* (`[1630s]`).

---

## 3. Western Atlantic Coastal Corridor Extensions (`src/lib/map/sailingLanes.ts`)

Currently (`corpus 2.6.0`), `sailingLanes.ts` models two North American coastal nodes north of Florida:
- `carolina_off` (`[-77.1, 32.4]`) serving `place_south_carolina` (`[-80.945, 33.8361]`);
- `bermuda_nw` (`[-64.5, 34.8]`) used purely as an eastbound return-corridor oceanic waypoint (`florida_straits_n -> carolina_off -> bermuda_nw -> azores_w`).

Extending sea-lane visualization northward without peninsula intersections (`tests/test_sailing_lanes.mjs` Cape Hatteras / Delmarva / Long Island / Cape Cod / Nova Scotia clearance rules) is feasible cleanly within the existing waypoint graph by adding 6 open-water coastal nodes:
- `bermuda_off` (`[-64.8, 32.1]`) for Bermuda approaches distinct from mid-ocean `bermuda_nw`;
- `chesapeake_off` (`[-75.2, 36.8]`, clearing Cape Hatteras shoals from `carolina_off` via an outer Hatteras node ~`[-74.8, 35.2]`);
- `delaware_off` (`[-74.2, 38.7]`);
- `new_york_off` (`[-73.5, 40.3]`);
- `cape_cod_off` (`[-69.5, 41.9]`, routing around Nantucket Shoals / Monomoy before entering Massachusetts Bay);
- `boston_off` (`[-70.3, 42.35]`).

These nodes must remain client-side `sea_lane_schematic` display heuristics only (`docs/SAILING_LINE_RESEARCH.md`), keeping `public/data/routes.geojson` immutable (`endpoints_only`, `is_track_observed: false`).

---

## 4. Inventory of Existing Pinned Datasets (`1650–1730`)

Direct programmatic scans of the repository's already-pinned primary datasets reveal substantial existing Western Atlantic coverage awaiting future editorial packets if scope permits:

### 4.1 UKDA `852135` / TNA `HCA 32` (`data/raw/imlm_ukda_852135/Ship.csv`, `1650–1730`)
Across `1650–1730`, **`110`** unpublished `Ship.csv` rows have `ShipJournBegin` or `ShipJournEnd` endpoints in Western Atlantic colonies (counting both `"Newfoundland"` and `"New Foundland"` spellings; excluding already-published `IdShip 1982`):
- **Newfoundland / Placentia:** `89` unpublished rows (`82` matching `"Newfoundland"` / `"Placentia"` plus `7` spelled `"New Foundland"`, IDs `896`, `921`, `979`, `1023`, `1030`, `1105`, `1183`; plus `1966` `"Portnieuf near Cape Frehall"` if included);
- **Boston / New England:** `8` unpublished rows (e.g., `1192` *Freindship of Boston* `1702`, `1150` *Dorothy Brigatine of Boston* `1706`, `2020` *Tyger de Boston* `1706`, `998` *Anna* `1712`, `1617` *Land of Promise* `1712`);
- **Canada / Quebec:** `5` unpublished rows (`1988` *Queen Esther of Bordeaux* `1710`, `1533` *St Joseph Mercury Volant* `1712`);
- **Maryland:** `4` unpublished rows (`2108` *Susanna* `1708`, `1586` *John* `1710`, `2170` *Union* `1703`, `1372` *Harris* `1704`);
- **Virginia:** `2` unpublished rows (`1981` *Providence of Dartmouth* `1707`, `1589` *Increase of Bristoll* `1709`);
- **South Carolina / Charlestowne:** `1` unpublished row (`1285` *Freinds Adventure of Londonderry*, `1710`), alongside already-published `IdShip 1982` (*Port Royal of Biddeford*, `1709`);
- **Pennsylvania:** `1` unpublished row (`1187` *Emme & Arthur* `1705`).

**Critical Finding:** Of those `110` unpublished Western Atlantic voyage endpoints, **`0`** pair directly with a Caribbean port inside `ShipJournBegin`/`ShipJournEnd` (almost all are North Atlantic colony–to–Europe timber, fish, tobacco, or provisions prizes, though one unpublished Caribbean prize—`1271` *Fleece of Liverpool* from Montserrat—and already-published `1407` *Hope of Peace de Nantes* from Saint-Domingue record *capture* off Newfoundland in `ShipTakenLocation`). Promoting North American colony–to–Europe routes broadly therefore requires either (a) explicitly authorizing North Atlantic prize comparisons under `docs/HISTORICAL_SCOPE.md` or (b) focusing on genuine Caribbean-linked vessels first.

### 4.2 CrespoDynCoopNet `TODOSNAVIOS` (`data/raw/crespo/CrespoDynCoopNetDATASETS.mdb`, `1650–1730`)
Across `1650–1730`, **`17`** `TODOSNAVIOS` rows reference Western Atlantic colonies—`16` citing Postma & Enthoven eds. (*Riches from Atlantic Commerce*) plus `1` Spanish-registered Newfoundland (`Terranova`) voyage citing Mª.N. García Fernández:
- *New York* (`2518` *St. Michiel* `1674`, `2521`/`7631` *Hopewell of New York* `1683`, `7597`/`7600` *Happy Return* `1687–1688`);
- *Boston* (`2519` *Dove of Boston* `1675`, master Nicholas Skimer, `"Sin pasar por Inglaterra"`);
- *Maryland* (`2520` *Sussanah of New Yorke* `1677`, captured by North African corsairs in the English Channel; `2522` *Happy Return* `1687`);
- *New England – Surinam – Barbados* (`2524` + already-published `7633` on *Israel* `1687`, master Athur Huddy);
- *Terranova (Newfoundland)* (`1907` *Ann* `1716`, `Terranova-Southampton`, master John Whitebread, citing *Comerciando con el enemigo…* / García Fernández, Mª.N. p. 240).

---

## 5. Deep Scoping of Candidate Historical Threads

### 5.1 *Whydah Gally* (`1715–1717`) — Inside `1650–1730` Scope
*Whydah Gally* intersects the exact `1650–1730` chronology (`launch ~1715`, transatlantic forced-migration voyage London → Ouidah → Jamaica `1716–1717`, captured by Samuel Bellamy in the Windward Passage February 1717, wrecked off Wellfleet / Cape Cod April 26, 1717) and directly connects Jamaica/Caribbean waters to New England.
- **Primary Archival Posture:** Needs verified transcripts/editions of (a) the **1717 Massachusetts Vice-Admiralty Court trial / depositions** of *Whydah* survivors in Boston (`The Trials of Eight Persons Indited for Piracy`, Boston 1718 / TNA `CO 5/866` or Admiralty depositions), and (b) relevant Admiralty `HCA 1` / colonial correspondence rather than unverified popular-press retellings.
- **Mandatory Ethics Boundary (`docs/CONTENT_AND_HISTORICAL_ETHICS.md`):** Prior to Bellamy's capture near the Windward Passage, *Whydah Gally* transported enslaved Africans from West Africa to Kingston, Jamaica under Captain Lawrence Prince. Charted Currents validators and ethics rules strictly forbid modeling enslaved human beings as `goods_occurrences` or trade commodities. Any voyage summary must preserve unambiguous human agency/suffering language without cargo analogies, and follow `SHIP_LOSS_AND_MATERIAL_AFTERLIFE_MODEL.md` bans on monetary/treasure-valuation fields.
- **Custody, Ownership & Coordinate Protection (`docs/SHIPWRECKS_AND_MUSEUMS.md`):** The *Whydah* site off Wellfleet involves a sharp legal/custody boundary between commercial salvor/museum holdings (Whydah Pirate Museum, West Yarmouth, MA) and Massachusetts Board of Underwater Archaeological Resources (BUAR) regulatory oversight. Any future `wreck_site` entry **must** enforce `publication_precision: "named_area_only"` (`"Off Wellfleet, Outer Cape Cod, Massachusetts"`) with `publication_geometry: null`, explicitly state commercial-salvage vs. academic-excavation provenance on `archaeological_investigations`, and avoid conflating private museum display with Commonwealth/academic archaeological title.

### 5.2 *Sea Venture* (`1609–1610`) — Pre-`1650` Chronological Extension Required
- **Scope Gap:** `1609–1610` precedes `1650–1730` (`docs/HISTORICAL_SCOPE.md`) by 40 years; incorporating it cleanly requires either a formal **"Pre-1650 Foundations"** scope ADR + Timeline scale decision (currently timeline spans `1650–1730`) or an isolated contextual prequel slice so empty 1610–1649 decades do not visually distort `1650–1730` density cues.
- **Primary Source Path:** William Strachey's *A True Reportory of the Wracke, and Redemption of Sir Thomas Gates Knight* (letter dated July 15, 1610; published in Purchas `1625`), Silvester Jourdain's *A Discovery of the Barmudas* (`1610`), and Virginia Company of London Third Supply records. Both ship-loss (`wreck_site` *Sea Venture* reef off St. George's, Bermuda) and Bermuda-built pinnaces (*Deliverance* and *Patience*, `1610`, Bermuda → Jamestown) fit the multi-entity model cleanly, provided sensitive Bermuda National Museum / Sea Venture Trust wreck-site coordinates stay `named_area_only` (`publication_geometry: null`).

### 5.3 Stephen Hopkins (`1609–1620`) — Strict Occurrence-Level Person Resolution
- **Resolution Challenge (`docs/ENTITY_RESOLUTION_POLICY.md`):** Standard historical consensus links the "Stephen Hopkins" who sailed aboard *Sea Venture* (`1609`), survived the Bermuda wreck, and reached Jamestown (`1610`–`ca. 1614`) with the *Mayflower* passenger "Stephen Hopkins" (`1620`, London/Hursley → Plymouth Colony). However, no single continuous primary parish/port muster roll traces both voyages identically in isolation.
- **Recommended Model:** Never collapse 1609–1610 *Sea Venture* (`occ_person_hopkins_1609`) and 1620 *Mayflower* (`occ_person_hopkins_1620`, Plymouth Colony) into a synthetic `"documented"` single-witness timeline without documenting the gap. Model them as separate `person_occurrences` evaluated under Class D resolution rules—preserving `probable_match` with explicit Class D resolution-dossier / Class E secondary-scholarship citations (e.g., Caleb Johnson / Ernest Flagg / NEHGR archival biographical analyses summarizing Hampshire/London records and Bradford/Strachey cross-links) or keeping an `unresolved` alternative explicit—so users see *why* historians connect the two occurrences across the 1610–1620 gap.

---

## 6. Phased Implementation Recommendation

1. **Immediate (within existing `1650–1730` scope, zero ADR needed):** Add coastal Caribbean-connected New England / Bermuda / Chesapeake endpoints incrementally where corroborated Caribbean traffic exists (e.g., already-promoted *Israel* `1687` New England leg, *Dove of Boston* `1675`, *Whydah Gally* `1715–1717` once primary Boston 1718 trial & HCA sources are acquired), adding only the required open-water waypoints (`bermuda_off`, `cape_cod_off`, `boston_off`) in `sailingLanes.ts`.
2. **Medium-Term (requires explicit Scope & Timeline ADR):** Authorize a **1609–1649 Pre-1650 Early Atlantic Foundations** track and register a companion northern-sheet historical overlay before promoting *Sea Venture* (`1609`), Stephen Hopkins (`1609–1620`), or standalone North Atlantic UKDA `852135` cod-fishery / tobacco prizes (`110` non-Caribbean rows).
