# Ship-Loss Events, Archaeological Wreck Sites & Material-Afterlife Model

## 1. Epistemic Motivation & Boundary Principles

Charted Currents tracks ships across institutional boundaries: documentary voyage registers while a vessel operated, recorded loss/disaster events, later physical wreck-site investigations, and conserved objects held in museums or public repositories. In accordance with `docs/SHIPWRECKS_AND_MUSEUMS.md`, `docs/SCHOLARLY_INTEGRITY.md`, `docs/PUBLIC_PRIVATE_BOUNDARY.md`, and `docs/CONTENT_AND_HISTORICAL_ETHICS.md`, this model enforces four strict separations:

1. **Historical Loss Events != Physical Wreck Sites:** A `ship_loss_event` documents a contemporary or archival statement that a vessel burned, sank, grounded, disappeared, or wrecked in a hurricane. It can exist independently even where no seabed site has ever been located.
2. **Physical Wreck Sites != Canonical Ship Identity:** A `wreck_site` represents modern archaeological remains. Linking a `wreck_site` to a canonical `ship` requires an explicit, reversible `ship_wreck_resolution` edge recording `resolution_state` (`documented_identity`, `probable_match`, `unresolved`, `rejected_match`), `evidence_basis`, `resolver`, and `reviewed_at`. Shared ship names or coastal proximity never imply automatic identity.
3. **Archaeological Investigations & Recovered Objects are Distinct Provenance Steps:** Surveys, preservation designations, and museum accession custody (`museum_object` + `object_relation`) carry separate source records and rights. Holding/repository custody does not collapse legal ownership, and only `recovered_from_wreck_site` indicates archaeological provenience.
4. **No Treasure-Hunting Grammar or Commercial Valuation:** Schema validators explicitly forbid monetary valuation or treasure-estimate fields (`estimated_value`, `treasure_value`, `auction_value`, `market_value`) on `wreck_sites` and `museum_objects`.

---

## 2. Entity Model Schema (`public/data/entities.json` & `manifest.json`)

Six top-level collections extend `entities.json` and `manifest.counts` without altering existing place/route/ship contracts:

### `ship_loss_events`
- `id`: stable identifier (`loss_*`)
- `ship_id`: canonical `ships[].id`
- `convoy_id` *(optional)*: canonical `convoys[].id` when loss occurred within a documented convoy
- `reported_place_id` *(optional)*: canonical `places[].id` when loss happened at a published place
- `loss_kind`: `"shipwreck" | "grounding" | "hurricane_loss" | "fire" | "sunk" | "missing" | "abandoned" | "destroyed"`
- `evidence_state`: `"documented" | "probable_match" | "reconstructed" | "contextual"`
- `recorded_date_display`: source-faithful date text (e.g., `"1660/1661"`, `"1715"`)
- `start_year`, `end_year`: integer bounds for timeline/scope filtering
- `reported_region_label`: bounded geographical area as described in sources (e.g., `"East coast of Florida"`)
- `raw_incidence_text`: verbatim source incident note
- `summary`: project descriptive summary bounded strictly by cited assertions
- `source_record_id`, `assertion_ids[]`: provenance pointers into `sources.json`

### `wreck_sites`
- `id`: stable identifier (`wreck_site_*`)
- `site_name`: authoritative heritage preserve / archaeological site name
- `site_authority_ids[]`: registry/preserve identifiers (e.g., Florida Underwater Archaeological Preserve, U.S. National Register of Historic Places via NPS Teaching with Historic Places)
- `discovery_date_display`: documented discovery period/year (`"1928"`)
- `publication_precision`: `"exact_public" | "generalized_public" | "named_area_only" | "withheld_sensitive"`
- `publication_geometry`: `[lon, lat]` **only** when permitted by `publication_precision`; **MUST be `null`** whenever `publication_precision` is `"named_area_only"` or `"withheld_sensitive"`
- `public_location_summary`: reader-facing regional/preserve description without harvestable GPS decimals
- `location_policy`: explicit institutional rule governing coordinate omission/publication
- `site_status`, `managing_authority`
- `source_record_id`, `assertion_ids[]`
- **Prohibited Public Keys:** Validators fail any published `wreck_site` containing `observed_geometry_private_or_source`, `private_coordinates`, `master_site_file_coords`, or `exact_coordinates`.

### `ship_wreck_resolutions`
- `id`, `wreck_site_id`, `ship_id`
- `resolution_state`: `"documented_identity" | "probable_match" | "unresolved" | "rejected_match"`
- `evidence_basis`: explicit rationale explaining what evidence supports the link and what archival links remain uninspected
- `resolver`, `reviewed_at`
- `source_record_id`, `assertion_ids[]`

### `archaeological_investigations`
- `id`, `wreck_site_id`, `investigation_kind`, `date_range`, `institution_or_team`, `summary`
- `source_record_id`, `assertion_ids[]`

### `museum_objects` & `object_relations`
- `museum_objects`: `id`, `holding_institution`, `custody_note`, `accession_or_catalog_id`, `title`, `object_type`, `material`, `object_url`, `image_url`, `image_rights`, `source_record_id`, `assertion_ids[]`
- `object_relations`: `id`, `object_id`, `relation_kind` (`"recovered_from_wreck_site" | "associated_with_ship" | "depicts_ship" | "commemorates_ship" | "document_from_or_about_ship"`), `target_id` (resolves to `wreck_site`, `ship`, or `convoy`), `evidence_state`, `source_record_id`, `assertion_ids[]`

---

## 3. Florida Keys & Florida Atlantic Spanish Fleet Ingestion Discipline (`1622`, `1715`, `1733`)

Applying Charted Currents source-quality, chronology, and identity-resolution rules to the three major Spanish Florida fleet losses:

1. **1715 Plate Fleet / *Urca de Lima* (`1650–1730` Core Scope):**
   - Crespo `FLOTAS #10` (*Flota de Juan de Ubilla*, primary A.G.I. Contratación `1274–1275`) provides outbound `1712/1713` vessel registers (*Capitana* `6664`, *Santísima Trinidad* `6666`). Note that `FLOTA #124` and `TODOSNAVIOS 7056` are **explicitly withheld** because Crespo cites Colin Woodard's popular trade history (*La república de los piratas*) and records `'17 de febrero de 1715'` rather than a primary A.G.I. register or Tier A archaeological record.
   - Direct public-domain U.S. National Park Service heritage interpretation (`src_nps_urca_de_lima`, `https://www.nps.gov/articles/urcadelima.htm`) supports `ship_urca_de_lima_1715`, `loss_urca_de_lima_1715`, `wreck_site_urca_de_lima` (`publication_precision: "named_area_only"`, `publication_geometry: null`), and `inv_urca_de_lima_preserve_1980s`.
   - **`ship_santisima_trinidad_1712` (`6666`) and `ship_urca_de_lima_1715` remain distinct canonical vessels** (`probable_match` only on the NPS preserve interpretation-to-ship wreck edge) until A.G.I. Contratación `1274–1275` / National Register primary nomination documentation is directly inspected.
2. **1622 *Tierra Firme* Fleet (*Nuestra Señora de Atocha*, *Santa Margarita*) — Pre-`1650` Boundary:**
   - Outside the `1650–1730` working corpus window (`docs/HISTORICAL_SCOPE.md`). Deferred until pre-1650 archival provenance and Tier A state/federal archaeological source packs are explicitly scoped.
3. **1733 New Spain *Flota* (*FLOTA #27*, *Rodrigo de Torres*) — Post-`1730` Boundary:**
   - Crespo `TODOSNAVIOS 770–775` and `FLOTA #27` record the 1733 hurricane losses in the Florida Keys citing García-Baquero and A.G.I. Contratación `2902B, 330r–330v`. Because 1733 sits just outside the current `1650–1730` corpus/timeline ceiling (`docs/HISTORICAL_SCOPE.md`), 1733 promotion waits for a dedicated chronology extension alongside Florida Keys Tier A preserve records (e.g., *San Pedro* Underwater Archaeological Preserve).

---

## 4. Presentation Restraint (`EntityInspector` & Map Separation)

- **Inspector-Only Material Afterlife:** Physical `wreck_sites` are **never** rendered as map pins when `publication_geometry` is `null` (and no global "treasure wrecks" toggle exists). Instead, `Fate & Material Evidence` appears strictly inside Ship View when a vessel has documented `ship_loss_events`, `ship_wreck_resolutions`, or `object_relations`, and `Documented Convoy Losses` links losses inside Convoy View.
