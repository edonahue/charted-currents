# Performance Benchmark & Scaling Study (`2.3.0`)

This document records measured asset sizes, cold-load lab latency, and synthetic `10x` corpus scaling behavior for **Charted Currents** (`corpus 2.3.0`: `103` ships, `65` persons, `7` convoys, `44` places, `91` archival routes, `54` display edges, `361` itemized goods occurrences, `623` source records, `3,025` assertions).

All timing figures come from `npm run review:performance` — a repeatable headless Chromium lab diagnostic (`390×844`, DPR `2`, `4×` CPU slowdown, `1.6 Mbps` down, `750 Kbps` up, `150 ms` RTT, cache disabled, local gzip HTTP, software WebGL) rather than field Core Web Vitals.

---

## 1. Packet 33 Optimization Results (`2.3.0`)

Four targeted optimizations were evaluated on `2.3.0`:

1. **`AtlasSearch` compact tuple index & lazy DOM materialization (`src/components/exploration/AtlasSearch.astro`):** Replaced ~290 hidden SSR `<li>` DOM trees with a single `<script is:inline type="application/json" data-atlas-search-index>` array of compact 7-string tuples and on-demand creation of at most 12 matching `<li>` nodes when typing.
2. **Subset `@fontsource` imports (`src/layouts/BaseLayout.astro`):** Switched from full multi-script font bundles to `latin`-only imports after verifying zero Latin-Extended (`U+0100–U+024F`) characters exist across the UI and published `2.3.0` corpus, dropping Cyrillic, Greek, Vietnamese, and unused `latin-ext` `.woff2` files.
3. **Lazy `dataset_context.json` (`src/lib/inspector/controller.ts`):** Deferred fetching `dataset_context.json` (`88,023 B` raw / `4,716 B` gzip) until a geographic `port` record is selected, eliminating unnecessary transfer on ship, person, convoy, voyage, and event inspections.
4. **`maplibre-vendor` chunk isolation (`astro.config.mjs`):** Split `maplibre-gl` into a separate Rolldown chunk (`maplibre-vendor`), shrinking the app-owned `MapViewport` script from `981,886 B` raw (`253,256 B` gzip) to `33,116 B` raw (`10,345 B` gzip) while verifying clean WebGL worker execution in `review:spatial`.

### Static Build Sizes (`dist/`)

| Asset Category | Baseline (`2.3.0`) | After Packet 33 (`2.3.0`) | Delta |
|---|---:|---:|---:|
| `dist/index.html` (raw) | `301,651 B` | `180,468 B` | **`-40.2%`** (`-121,183 B`) |
| `dist/index.html` (gzip) | `30,686 B` | `26,675 B` | **`-13.1%`** (`-4,011 B`) |
| Bundled `.woff2` files (`dist/_astro/`) | `32` files (`460,600 B`) | `7` files (`165,348 B`) | **`-64.1%`** (`-25` files) |
| Stylesheets (`dist/_astro/*.css`, raw / gzip) | `1` file (`166,041 B` / `22,226 B`) | `2` files (`156,336 B` / `21,139 B`) | **`-5.8%`** raw / **`-4.9%`** gzip |
| App `MapViewport` JS (raw / gzip) | `981,886 B` / `253,256 B` | `33,116 B` / `10,345 B` | App code isolated from `maplibre-vendor` (`947,524 B` / `243,517 B`) |

### Cold-Load Lab Timings (`3` runs each, `390×844`, `1.6 Mbps`, `150 ms` RTT, `4×` CPU)

| Metric (Median of 3 Cold Runs) | Baseline (`2.3.0`) | After Packet 33 (`2.3.0`) | Delta |
|---|---:|---:|---:|
| LCP (`lcp_median_ms`) | `588 ms` | **`544 ms`** | **`-44 ms`** (`-7.5%`) |
| CLS (`cls_session_window_median`) | `0.039` | `0.039` | unchanged |
| Runtime font transfer on load | `4` files (`88,816 B`) | `4` files (`88,816 B`) | preserved (zero regression) |
| Map-ready proxy (`map_ready_proxy_median_ms`) | `4,107.1 ms` | `4,209.6 ms` | `+102.5 ms` (cold-cache trade-off) |
| Native pointer selection (`selectable_map_median_ms`) | `3,572.2 ms` | `3,700.6 ms` | `+128.4 ms` |
| First record ready (`selected_record_ready_median_ms`) | `4,615.6 ms` | `4,737.2 ms` | `+121.6 ms` |

### Empirical Engineering Findings

- **Avoid importing `@fontsource/*/latin-ext-*.css` without `unicode-range`:** Testing `@fontsource` `latin` + `latin-ext` individual CSS imports revealed that `latin-ext-*.css` omits CSS `unicode-range`, causing Chromium to download both `latin` and `latin-ext` fonts (`8` requests / `188,696 B` instead of `4` requests / `88,816 B`) and regressing throttled map readiness by ~`540 ms`. Verifying zero Latin-Extended glyphs in the corpus allowed cleanly restricting imports to `latin-*.css` (`-64.1%` bundled `.woff2` bytes, `88,816 B` runtime font transfer preserved).
- **Vendor chunking trade-off (`maplibre-vendor`):** Splitting `maplibre-gl` adds one extra JS chunk and one extra CSS stylesheet request on a completely uncached load (`+102.5 ms` on a `150 ms` RTT link) in exchange for isolating the `~948 KB` (`244 KB` gzip) library so repeat visits do not re-download `maplibre-gl` when UI components or corpus prose change.

---

## 2. Published Data & Synthetic `10×` Corpus Scaling Study

To test Phase 4 scaling limits before introducing runtime infrastructure complexity (Invariant #11), all published data artifacts were synthetically scaled `10×` inside an isolated temporary clone of `dist/` (`1,030` ships, `650` persons, `70` convoys, `440` places, `910` routes, `540` display edges, `3,610` goods occurrences, `6,230` source records, `30,250` assertions) and benchmarked with `npm run review:performance` (`2` cold runs under the same throttled mobile profile).

| Artifact | `1×` Published (`2.3.0`) Raw / Gzip | `10×` Synthetic Raw / Gzip | Loaded On |
|---|---:|---:|---|
| `ports.geojson` | `48,694 B` / `5,738 B` | `~487 KB` / *~57 KB* (part of `122,247 B` initial data transfer) | Initial map boot |
| `routes.geojson` | `192,203 B` / `13,248 B` | `~1.92 MB` / *~65 KB* (part of `122,247 B` initial data transfer) | Initial map boot |
| `dataset_context.json` | `88,023 B` / `4,716 B` | `88,023 B` / `4,716 B` | Port selection only |
| `entities.json` | `810,802 B` / `76,863 B` | **`6,509,793 B` / `593,625 B`** | First entity selection |
| `sources.json` | `918,025 B` / `56,781 B` | **`7,610,724 B` / `515,781 B`** | First `SourceDrawer` open |

### Observed `10×` Scaling Latency (`2` Cold Runs, Same Mobile Throttled Profile)

| Metric | Optimized `1×` (`2.3.0`) | Synthetic `10×` Corpus | Scaling Impact |
|---|---:|---:|---|
| Initial LCP (`lcp_median_ms`) | `544 ms` | **`622 ms`** | `+78 ms` (`+14%`) |
| Initial data transfer (all initial JSON/GeoJSON) | `20,171 B` | `122,247 B` | `+102 KB` gzipped map features |
| Map-ready proxy (`map_ready_proxy_median_ms`) | `4,209.6 ms` | `4,647.0 ms` | `+437.4 ms` (`+10.4%`) |
| Native pointer selection (`selectable_map_median_ms`) | `3,700.6 ms` | `4,405.7 ms` | `+705.1 ms` |
| First record ready (`selected_record_ready_median_ms`) | `4,737.2 ms` | **`8,015.6 ms`** | **`+3,278.4 ms`** (`+69.2%`) |

### Quantitative Phase 4 Architecture Thresholds

1. **Static GeoJSON + compact HTML tuple index remains healthy to `~10×` map scale:** With `440` places and `540` display edges, initial paint (`622 ms` LCP) and MapLibre boot (`4,647 ms` map-ready) stay responsive without PMTiles or vector-tile infrastructure. Revisit vector tiles / PMTiles when display geometry grows beyond **~`150–200 KB` gzipped GeoJSON** (`~1,500+` multi-vertex edges) or map frame times degrade noticeably on mobile.
2. **`entities.json` and `sources.json` are the true scaling bottleneck:** At `10×` scale (`~1,030` ships / `~3,610` goods / `~6,230` source records), monolithic `entities.json` (`6.51 MB` raw / `594 KB` gzip) pushes first record selection past **`8.0 s`** on slow `1.6 Mbps` links, and `sources.json` reaches `7.61 MB` raw (`516 KB` gzip).
3. **Recommended Phase 4 trigger:** Keep static-first monolithic JSON cleanly through **~`400–500 KB` gzipped `entities.json` (`~700–1,000` vessels)**. Beyond that threshold, introduce **static entity/source JSON sharding** (e.g., per-entity-kind or per-source static slices fetched on demand) before evaluating Parquet / DuckDB-Wasm for analytical querying.
