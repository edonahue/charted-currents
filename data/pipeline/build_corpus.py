#!/usr/bin/env python3
"""
data/pipeline/build_corpus.py

Deterministic compiler for Charted Currents Packet 4 published data.
Reads the committed data/reviewed_corpus.yml and compiles the rights-safe,
relational evidence graph under public/data/.

Invariants:
- Deterministic: identical input produces byte-identical output.
- No dynamic runtime timestamps.
- Explicit schema structures for sources, source_records, assertions,
  occurrences, canonical entities, resolution edges, and coverage.

Usage: python3 data/pipeline/build_corpus.py
"""

import json
import os
import sys
import yaml

def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    repo_root = os.path.abspath(os.path.join(script_dir, "..", ".."))
    reviewed_path = os.path.join(repo_root, "data", "reviewed_corpus.yml")
    public_data_dir = os.path.join(repo_root, "public", "data")

    if not os.path.exists(reviewed_path):
        print(f"Error: reviewed corpus not found at {reviewed_path}", file=sys.stderr)
        sys.exit(1)

    with open(reviewed_path, "r", encoding="utf-8") as f:
        data = yaml.safe_load(f)

    meta = data.get("metadata", {})
    sources = data.get("sources", [])
    source_coverages = data.get("source_coverages", [])
    source_records = data.get("source_records", [])
    assertions = data.get("assertions", [])
    places = data.get("places", [])
    ship_occurrences = data.get("ship_occurrences", [])
    crew_occurrences = data.get("crew_occurrences", [])
    person_occurrences = data.get("person_occurrences", [])
    goods_occurrences = data.get("goods_occurrences", [])
    ships = data.get("ships", [])
    persons = data.get("persons", [])
    convoys_raw = data.get("convoys", [])
    entity_resolution_edges = data.get("entity_resolution_edges", [])
    routes = data.get("routes", [])
    events = data.get("events", [])
    visuals = data.get("visuals", [])
    corrections = data.get("corrections", [])
    ship_loss_events = data.get("ship_loss_events", [])
    wreck_sites = data.get("wreck_sites", [])
    ship_wreck_resolutions = data.get("ship_wreck_resolutions", [])
    archaeological_investigations = data.get("archaeological_investigations", [])
    museum_objects = data.get("museum_objects", [])
    object_relations = data.get("object_relations", [])

    # Enforce privacy/heritage boundary: never emit private or source-only wreck coordinates into public data
    forbidden_wreck_keys = {
        "observed_geometry_private_or_source",
        "private_coordinates",
        "master_site_file_coords",
        "exact_coordinates",
    }
    sanitized_wreck_sites = []
    for ws in wreck_sites:
        leaked = forbidden_wreck_keys.intersection(ws.keys())
        if leaked:
            print(f"Error: wreck_site {ws.get('id')} contains prohibited private geometry keys: {sorted(leaked)}", file=sys.stderr)
            sys.exit(1)
        sanitized_wreck_sites.append(ws)

    os.makedirs(public_data_dir, exist_ok=True)

    # Build places lookup for coordinates
    place_coords = {p["id"]: p["coordinates"] for p in places}
    place_names = {p["id"]: p.get("canonical_name", p["id"]) for p in places}

    # Map ship_occurrence_id -> sorted unique commodity_facets
    occ_to_facets = {}
    for g in goods_occurrences:
        facet = g.get("commodity_facet")
        s_occ_id = g.get("ship_occurrence_id")
        if facet and s_occ_id:
            occ_to_facets.setdefault(s_occ_id, set()).add(facet)

    # Map ship_id -> sorted unique commodity_facets
    ship_to_facets = {}
    for ship in ships:
        facets = set()
        for occ_id in ship.get("occurrence_ids", []):
            facets.update(occ_to_facets.get(occ_id, set()))
        ship_to_facets[ship["id"]] = sorted(facets)

    # Source record to source ID and ship occurrence mappings
    sr_to_source = {sr["id"]: sr["source_id"] for sr in source_records}
    sr_to_ship_occ_ids = {}
    for occ in ship_occurrences:
        sr_id = occ.get("source_record_id")
        if sr_id:
            sr_to_ship_occ_ids.setdefault(sr_id, []).append(occ["id"])
    # Assertion to source ID and source record ID mappings
    ast_to_source = {}
    ast_to_sr = {}
    for ast in assertions:
        sr_id = ast.get("source_record_id")
        if sr_id:
            ast_to_sr[ast["id"]] = sr_id
            if sr_id in sr_to_source:
                ast_to_source[ast["id"]] = sr_to_source[sr_id]

    # Map ship_id -> sorted unique convoy_ids (historical_convoy only)
    ship_to_convoy_ids = {}
    for ship in ships:
        cids = set()
        for occ_id in ship.get("occurrence_ids", []):
            for occ in ship_occurrences:
                if occ["id"] == occ_id:
                    fc = occ.get("fleet_convoy") or {}
                    if fc.get("convoy_kind", "historical_convoy") == "historical_convoy" and fc.get("convoy_id"):
                        cids.add(fc["convoy_id"])
                    break
        ship_to_convoy_ids[ship["id"]] = sorted(cids)

    # Map ship_id -> sorted unique canonical person_ids via person_occurrences -> ship_occurrences
    occ_to_ship_id_lookup = {
        occ_id: ship["id"]
        for ship in ships
        for occ_id in ship.get("occurrence_ids", [])
    }
    po_by_id = {po["id"]: po for po in person_occurrences}
    ship_to_person_ids = {ship["id"]: set() for ship in ships}
    for person in persons:
        pid = person["id"]
        for po_id in person.get("occurrence_ids", []):
            po = po_by_id.get(po_id)
            if not po:
                continue
            sid = occ_to_ship_id_lookup.get(po.get("ship_occurrence_id"))
            if sid and sid in ship_to_person_ids:
                ship_to_person_ids[sid].add(pid)
    ship_to_person_ids = {sid: sorted(pids) for sid, pids in ship_to_person_ids.items()}

    # Map ships to capture dates and primary source IDs
    ship_to_capture_date = {}
    ship_to_source_id = {}
    for ship in ships:
        occ_ids = ship.get("occurrence_ids", [])
        if occ_ids:
            for occ in ship_occurrences:
                if occ["id"] == occ_ids[0]:
                    ship_to_capture_date[ship["id"]] = occ.get("recorded_capture_date", "")
                    sr_id = occ.get("source_record_id")
                    if sr_id in sr_to_source:
                        ship_to_source_id[ship["id"]] = sr_to_source[sr_id]
                    break

    # Build individual archival route records
    archival_routes = []
    for r in routes:
        explicit_year = r.get("year") if r.get("year") is not None else r.get("associated_record_year")
        cap_date = ship_to_capture_date.get(r["vessel_id"], "")
        year = explicit_year
        month = r.get("month")

        if year is None and cap_date:
            parts = cap_date.split("-")
            if parts[0].isdigit():
                year = int(parts[0])
            if len(parts) > 1 and parts[1].isdigit():
                month = int(parts[1])

        route_src_ids = []
        for aid in r.get("source_assertion_ids", []):
            if aid in ast_to_source and ast_to_source[aid] not in route_src_ids:
                route_src_ids.append(ast_to_source[aid])
        if not route_src_ids and r["vessel_id"] in ship_to_source_id:
            route_src_ids.append(ship_to_source_id[r["vessel_id"]])

        year_end = r.get("year_end")
        date_precision = "year_range" if year_end else ("year_month" if month else "year")
        if r.get("ship_occurrence_id"):
            route_occ_ids = [r["ship_occurrence_id"]]
        else:
            route_occ_ids = sorted({
                occ_id
                for aid in r.get("source_assertion_ids", [])
                for occ_id in sr_to_ship_occ_ids.get(ast_to_sr.get(aid, ""), [])
            })
        route_facets = sorted({
            fct
            for occ_id in route_occ_ids
            for fct in occ_to_facets.get(occ_id, set())
        })
        archival_routes.append({
            "id": r["id"],
            "vessel_id": r["vessel_id"],
            "origin_place_id": r["origin_place_id"],
            "destination_place_id": r["destination_place_id"],
            "date_display": r.get("date_display", ""),
            "associated_record_year": year,
            "associated_record_year_end": year_end,
            "associated_record_month": month,
            "temporal_basis": r.get("temporal_basis", "capture_record" if cap_date else "register_record"),
            "date_precision": date_precision,
            "commodity_facets": route_facets,
            "geometry_kind": r.get("geometry_kind", "endpoints_only"),
            "evidence_state": r.get("evidence_state", "documented"),
            "is_track_observed": False,
            "geometry_provenance": r.get("geometry_provenance", "project visualization between resolved endpoint references"),
            "source_assertion_ids": r.get("source_assertion_ids", []),
            "source_ids": route_src_ids,
            "notes": r.get("notes", "")
        })

    # Group routes by directional endpoint pair for distinct display edges
    pair_groups = {}
    for r in archival_routes:
        pair_key = (r["origin_place_id"], r["destination_place_id"])
        if pair_key not in pair_groups:
            pair_groups[pair_key] = []
        pair_groups[pair_key].append(r)

    # Track place -> commodity_facets and commodity_year_tokens across connected routes and direct origin occurrences
    place_to_facets = {p["id"]: set() for p in places}
    place_to_tokens = {p["id"]: set() for p in places}
    for occ in ship_occurrences:
        rec_orig_pid = occ.get("recorded_origin_place_id")
        if rec_orig_pid and rec_orig_pid in place_to_facets:
            occ_facets = occ_to_facets.get(occ["id"], set())
            place_to_facets[rec_orig_pid].update(occ_facets)
            occ_yr = occ.get("recorded_year")
            if occ_yr is not None:
                for fct in occ_facets:
                    place_to_tokens[rec_orig_pid].add(f"{fct}:{occ_yr}")

    # Compile deterministic display edge features (one per directional pair)
    display_edge_features = []
    for (orig_id, dest_id), group in sorted(pair_groups.items(), key=lambda x: (x[0][0], x[0][1])):
        constituent_vessels = [r["vessel_id"] for r in group]
        constituent_convoys = sorted({
            cid
            for vid in constituent_vessels
            for cid in ship_to_convoy_ids.get(vid, [])
        })
        constituent_persons = sorted({
            pid
            for vid in constituent_vessels
            for pid in ship_to_person_ids.get(vid, [])
        })
        constituent_routes = [r["id"] for r in group]
        all_ast_ids = []
        all_src_ids = []
        edge_facets_set = set()
        edge_tokens_set = set()
        commodity_vessel_ids = set()
        member_year_set = set()
        for r in group:
            for aid in r.get("source_assertion_ids", []):
                if aid not in all_ast_ids:
                    all_ast_ids.append(aid)
            for sid in r.get("source_ids", []):
                if sid not in all_src_ids:
                    all_src_ids.append(sid)
            r_facets = r.get("commodity_facets", [])
            if r_facets:
                edge_facets_set.update(r_facets)
                commodity_vessel_ids.add(r["vessel_id"])
            y_start = r.get("associated_record_year")
            y_end = r.get("associated_record_year_end")
            r_years = []
            if y_start is not None:
                if y_end is not None and y_end >= y_start:
                    r_years = list(range(y_start, y_end + 1))
                else:
                    r_years = [y_start]
                member_year_set.update(r_years)
            if r_facets and r_years:
                for fct in r_facets:
                    for yr in r_years:
                        edge_tokens_set.add(f"{fct}:{yr}")

        edge_facets = sorted(edge_facets_set)
        edge_tokens = sorted(edge_tokens_set)
        if orig_id in place_to_facets:
            place_to_facets[orig_id].update(edge_facets_set)
            place_to_tokens[orig_id].update(edge_tokens_set)
        if dest_id in place_to_facets:
            place_to_facets[dest_id].update(edge_facets_set)
            place_to_tokens[dest_id].update(edge_tokens_set)

        start_years = sorted([r["associated_record_year"] for r in group if r.get("associated_record_year") is not None])
        years = sorted(member_year_set)
        end_years = [r["associated_record_year_end"] for r in group if r.get("associated_record_year_end") is not None]
        primary_year = start_years[0] if start_years else 1700
        min_year = min(start_years) if start_years else None
        max_year = max(start_years + end_years) if (start_years or end_years) else None

        orig_name = place_names.get(orig_id, orig_id)
        dest_name = place_names.get(dest_id, dest_id)
        edge_id = f"display_edge_{orig_id}_{dest_id}"
        route_group_id = f"route_group_{orig_id}_{dest_id}"
        rec_count = len(group)

        display_edge_features.append({
            "type": "Feature",
            "id": edge_id,
            "geometry": {
                "type": "LineString",
                "coordinates": [
                    place_coords[orig_id],
                    place_coords[dest_id]
                ]
            },
            "properties": {
                "id": edge_id,
                "origin_place_id": orig_id,
                "destination_place_id": dest_id,
                "origin_name": orig_name,
                "destination_name": dest_name,
                "route_group_id": route_group_id,
                "constituent_vessel_ids": constituent_vessels,
                "constituent_convoy_ids": constituent_convoys,
                "constituent_person_ids": constituent_persons,
                "constituent_route_ids": constituent_routes,
                "constituent_assertion_ids": all_ast_ids,
                "constituent_source_ids": all_src_ids,
                "commodity_facets": edge_facets,
                "commodity_year_tokens": edge_tokens,
                "commodity_vessel_count": len(commodity_vessel_ids),
                "record_count": rec_count,
                "member_years": years,
                "associated_record_year": primary_year,
                "temporal_extent": {
                    "start_year": min_year,
                    "end_year": max_year,
                    "temporal_basis": "historical_record"
                },
                "geometry_kind": "endpoints_only",
                "evidence_state": "documented",
                "is_track_observed": False,
                "geometry_provenance": "project visualization between resolved endpoint references",
                "notes": f"Aggregated display edge for {rec_count} documented maritime vessel voyage{'s' if rec_count > 1 else ''} between {orig_name} and {dest_name}."
            }
        })

    # 1. ports.geojson (compiled after routes so place_to_facets reflects connected cargo manifests)
    ports_geojson = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "id": p["id"],
                "geometry": {
                    "type": "Point",
                    "coordinates": p["coordinates"]
                },
                "properties": {
                    "id": p["id"],
                    "canonical_name": p["canonical_name"],
                    "raw_source_name": p.get("raw_source_name", p["canonical_name"]),
                    "endonym": p.get("endonym"),
                    "attestations": p.get("attestations", []),
                    "region": p.get("region", ""),
                    "geographic_precision": p.get("geographic_precision", "populated_place"),
                    "geometry_provenance": p.get("geometry_provenance", "modern_navigation_reference_coordinate"),
                    "commodity_facets": sorted(place_to_facets.get(p["id"], set())),
                    "commodity_year_tokens": sorted(place_to_tokens.get(p["id"], set())),
                    "source_assertion_ids": p.get("source_assertion_ids", []),
                    "notes": p.get("notes", "")
                }
            }
            for p in places
        ]
    }

    routes_geojson = {
        "type": "FeatureCollection",
        "features": display_edge_features,
        "archival_routes": archival_routes
    }

    # Deterministically join constituent vessels, occurrences, routes, display edges, and cargo facets onto convoys
    occ_to_ship_id = {}
    for ship in ships:
        for oid in ship.get("occurrence_ids", []):
            occ_to_ship_id[oid] = ship["id"]

    vessel_to_routes = {}
    for ar in archival_routes:
        vessel_to_routes.setdefault(ar["vessel_id"], []).append(ar)

    route_to_edge_id = {}
    for edge_feat in display_edge_features:
        eid = edge_feat["properties"]["id"]
        for rid in edge_feat["properties"].get("constituent_route_ids", []):
            route_to_edge_id[rid] = eid

    compiled_convoys = []
    for c in convoys_raw:
        cid = c["id"]
        c_occ_ids = []
        c_ship_ids = []
        c_route_ids = []
        c_edge_ids = []
        c_facets = set()
        for occ in ship_occurrences:
            fc = occ.get("fleet_convoy") or {}
            if fc.get("convoy_kind", "historical_convoy") == "historical_convoy" and fc.get("convoy_id") == cid:
                oid = occ["id"]
                c_occ_ids.append(oid)
                sid = occ_to_ship_id.get(oid)
                if sid and sid not in c_ship_ids:
                    c_ship_ids.append(sid)
                    c_facets.update(ship_to_facets.get(sid, []))
                    for ar in vessel_to_routes.get(sid, []):
                        if ar["id"] not in c_route_ids:
                            c_route_ids.append(ar["id"])
                        eid = route_to_edge_id.get(ar["id"])
                        if eid and eid not in c_edge_ids:
                            c_edge_ids.append(eid)

        compiled_convoy = dict(c)
        compiled_convoy["ship_occurrence_ids"] = c_occ_ids
        compiled_convoy["vessel_ids"] = c_ship_ids
        compiled_convoy["route_ids"] = c_route_ids
        compiled_convoy["display_edge_ids"] = c_edge_ids
        compiled_convoy["commodity_facets"] = sorted(c_facets)
        compiled_convoys.append(compiled_convoy)

    # 3. entities.json
    entities_json = {
        "ship_occurrences": ship_occurrences,
        "crew_occurrences": crew_occurrences,
        "person_occurrences": person_occurrences,
        "goods_occurrences": goods_occurrences,
        "ships": ships,
        "persons": persons,
        "convoys": compiled_convoys,
        "ship_loss_events": ship_loss_events,
        "wreck_sites": sanitized_wreck_sites,
        "ship_wreck_resolutions": ship_wreck_resolutions,
        "archaeological_investigations": archaeological_investigations,
        "museum_objects": museum_objects,
        "object_relations": object_relations,
        "entity_resolution_edges": entity_resolution_edges,
        "places": places,
        "routes": archival_routes,
        "visuals": visuals,
        "source_coverages": source_coverages
    }

    # 4. events.json
    events_json = {
        "events": events
    }

    # 5. sources.json
    sources_json = {
        "sources": sources,
        "source_records": source_records,
        "assertions": assertions
    }

    # 6. coverage.json & 6b. corrections.json
    coverage_json = source_coverages
    corrections_json = {
        "log_doc": "docs/CORRECTIONS_LOG.md",
        "policy_doc": "docs/CORRECTIONS_POLICY.md",
        "issue_report_url": "https://github.com/edonahue/charted-currents/issues/new",
        "corrections": corrections,
    }

    # 7. manifest.json (Deterministic: uses reviewed_at as publishedAt)
    manifest_json = {
        "version": meta.get("version", "0.6.0"),
        "corpusId": meta.get("corpus_id", "greater_caribbean_public_beta"),
        "corpusTitle": meta.get("corpus_title", ""),
        "publishedAt": meta.get("reviewed_at", "2026-09-03"),
        "reviewStatus": meta.get("review_status", "reviewed_for_publication"),
        "counts": {
            "sources": len(sources),
            "source_records": len(source_records),
            "assertions": len(assertions),
            "ship_occurrences": len(ship_occurrences),
            "crew_occurrences": len(crew_occurrences),
            "person_occurrences": len(person_occurrences),
            "goods_occurrences": len(goods_occurrences),
            "ships": len(ships),
            "persons": len(persons),
            "convoys": len(compiled_convoys),
            "ship_loss_events": len(ship_loss_events),
            "wreck_sites": len(sanitized_wreck_sites),
            "ship_wreck_resolutions": len(ship_wreck_resolutions),
            "archaeological_investigations": len(archaeological_investigations),
            "museum_objects": len(museum_objects),
            "object_relations": len(object_relations),
            "entity_resolution_edges": len(entity_resolution_edges),
            "places": len(places),
            "routes": len(archival_routes),
            "display_edges": len(display_edge_features),
            "events": len(events),
            "visuals": len(visuals),
            "source_coverages": len(source_coverages),
            "corrections": len(corrections),
            "dataset_context_places": len(places)
        }
    }

    artifacts = {
        "manifest.json": manifest_json,
        "ports.geojson": ports_geojson,
        "routes.geojson": routes_geojson,
        "entities.json": entities_json,
        "events.json": events_json,
        "sources.json": sources_json,
        "coverage.json": coverage_json,
        "corrections.json": corrections_json,
    }

    for filename, content in artifacts.items():
        dest_path = os.path.join(public_data_dir, filename)
        with open(dest_path, "w", encoding="utf-8") as f:
            json.dump(content, f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"Generated: {dest_path}")

    print("\nPublished data compilation successful.")

if __name__ == "__main__":
    main()
