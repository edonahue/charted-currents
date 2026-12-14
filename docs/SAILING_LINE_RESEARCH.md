# Historical Sailing-Line & Maritime Geometry Research

## 1. Epistemic Motivation & Problem Statement

In Charted Currents (`corpus 2.3.0`), `public/data/routes.geojson` encodes 54 directed archival display edges derived from `91` individual voyage records across the Greater Caribbean, Western Europe, and South/Central America. Each feature in `routes.geojson` enforces `geometry_kind: "endpoints_only"` and `is_track_observed: false` (2 vertices: `[origin, destination]`).

Rendering straight `[origin, destination]` Cartesian/Mercator chords directly over the basemap introduces two distinct cartographic problems:

1. **Land-Crossing Illusion:** Straight chords between ports such as *Amsterdam → Cádiz* cross central France and inland Castile; *Veracruz → Cádiz* slices across central Cuba; *Havana → Saint-Malo* cuts overland across South Florida; and *Cartagena → Marseille* crosses Iberia instead of transiting the Strait of Gibraltar.
2. **Bidirectional & Corridor Overlap:** Bidirectional pairs sharing endpoints (e.g., *Cádiz ↔ Veracruz*, *Nantes ↔ Martinique*, *La Guaira ↔ Curaçao*, *Havana ↔ Puerto Rico*) collapse onto a single ambiguous stroke where direction and overlapping routes are visually indistinguishable.

At the same time, **Permanent Project Invariant #10 (`GEMINI.md`)** and `docs/HISTORICAL_ASSERTION_POLICY.md` establish an absolute boundary: schematic connections between endpoint places must never masquerade as observed archival ship tracks.

---

## 2. Three-Tier Route Geometry Taxonomy

To separate cartographic legibility from historical claims, Charted Currents distinguishes three strictly typed geometry regimes:

| Geometry Regime | Data Owner | Epistemic Class / State | Visual Grammar | Current Status |
|---|---|---|---|---|
| **1. Archival Endpoint Record (`endpoints_only`)** | `public/data/routes.geojson` | Class B/C deterministic join (`evidence_state: "documented"`, `is_track_observed: false`) | 2-vertex straight chord when `Direct chords` mode is selected | **Active & Immutable Source** |
| **2. Presentation Sea-Lane Projection (`sea_lane_schematic`)** | Client presentation transform (`src/lib/map/sailingLanes.ts`) | Presentation cartography over `endpoints_only` inputs (no intermediate observations claimed; `is_track_observed: false` preserved) | Dashed marine ribbon avoiding coastlines + smooth spline + lateral corridor fanning + selected-route midpoint chevron | **Implemented in Packet 34** |
| **3. Observed / Class F Reconstructed Track (`observed_track` / `reconstructed_route`)** | Future primary logbooks or explicit historical meteorology/current model (Phase 5) | Class A (`documented` where logbook/journal noon fixes exist) or Class F (`reconstructed` with explicit model inputs & uncertainty envelopes) | Solid/distinctly keyed course (logbook) or uncertainty-band envelope (Class F) | **Deferred to Phase 5** |

### Why Client Presentation Transform Preserves `routes.geojson` Integrity

Keeping `public/data/routes.geojson` strictly at `coordinates.length === 2` (`geometry_kind: "endpoints_only"`, `is_track_observed: false`) preserves validator invariants, keeps static payload size untouched (`13,248 B` gzip for 54 edges), and allows instant lossless toggling between `Sea lanes` and `Direct chords` in the browser without implying historical ship-log coordinates inside published archival files.

---

## 3. Atlantic & Caribbean Directed Open-Water Corridor Design

Historical 17th–18th-century Atlantic sailing routes followed strongly asymmetric wind and current regimes (the North Atlantic subtropical gyre):

- **Westbound European → Caribbean Passage (`canary_corridor`):** Vessels clearing the English Channel (Ushant) or western Iberia (Cape Finisterre, Cape St. Vincent) descended southward past Madeira / Canary waters (`~28–33°N`) to catch the Northeast Trade Winds across the central Atlantic before entering the Eastern Caribbean through the Lesser Antilles channels (Guadeloupe, Martinique, St. Thomas, Anegada/Mona passages).
- **Eastbound Caribbean → Europe Passage (`gulf_stream_azores`):** Return shipping from Veracruz, Havana, and Tierra Firme exited northward via the Yucatán Channel and Straits of Florida / Gulf Stream, riding prevailing Westerlies past Bermuda and south/north of the Azores (`~35–42°N`) toward Cape St. Vincent or Ushant.
- **Mediterranean Connections (*Cartagena → Marseille*, *Port Mahon*):** Transited the Strait of Gibraltar (`5.55°W, 35.95°N`) cleanly along open western Mediterranean sea water rather than crossing Spain.
- **Intra-Caribbean & Venezuelan Coast (*Curaçao*, *La Guaira*, *Caracas*, *Maracaibo*, *Portobelo*, *Suriname*):** Used offshore basins (`carib_central`, `carib_e`, `mona_pass`, `windward_pass`, `yucatan_chan`, `guianas_shelf`) to avoid cutting across Cuba, Hispaniola, Jamaica, Puerto Rico, or Andean Venezuela.

In `src/lib/map/sailingLanes.ts`:

1. Each canonical place (`44` published ports plus nearest-basin fallback for any unknown future point) connects to adjacent offshore harbor entrances and sea waypoints via a **directed open-water waypoint graph** (`cost = haversineKm * costFactor`). Directional weights (`westbound` trade belt vs. `eastbound` Gulf Stream/Azores belt) naturally separate westbound outbound trajectories from eastbound return trajectories without manual hardcoding per route.
2. Interior sea waypoints are smoothed with **uniform Catmull-Rom spline interpolation** while pinning Vertex `[0]` to exact `origin` and Vertex `[n - 1]` to exact `destination`.
3. Overlapping edges sharing identical corridor pairs or opposed directions receive deterministic perpendicular lateral dispersion tapered smoothly by `sin(π · t)` (`0` at both endpoints, peaking cleanly at mid-channel) so parallel multi-edge bundles (e.g., *Cádiz → Havana*, *Curaçao → Amsterdam*, *Nantes ↔ Martinique*) read as distinct ribbons rather than collapsing into a single stroke.
4. **Restrained Directional Cues:** A static terracotta midpoint chevron (`historical-routes-direction`) appears **only on actively selected routes** (`selection !== null`), never animating continuously across the map, remaining 100% compliant with `prefers-reduced-motion` and preserving quiet hierarchy at rest.

---

## 4. Explicit Limitations & Future Phase 5 Boundary

- **Not Historical Voyage Logs:** A dashed sea-lane curve indicates the general open-water maritime corridor linking two documented endpoints; it does **not** document that an individual ship sailed that exact nautical mile path, stopped at intermediate ports, or avoided storms/privateers.
- **Port Inland Centroids:** Several inland colonial/capital points (such as *Sevilla* on the Guadalquivir, *Caracas* inland of *La Guaira*, *London* on the Thames, *South Carolina* coastal reference) necessarily retain their exact archival endpoint dot, with the schematic line departing offshore at the nearest maritime approach.
- **Future Phase 5 Hooks:** If later packets ingest dated daily/weekly logbook coordinates or wind-field reconstructions, those routes will use explicit `geometry_kind: "observed_track"` or `evidence_state: "reconstructed"` styling separate from Packet 34's schematic dashed sea lanes.
