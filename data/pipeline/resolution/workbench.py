#!/usr/bin/env python3
"""
data/pipeline/resolution/workbench.py

Static, read-only Entity-Resolution Workbench CLI for Charted Currents.

Capabilities:
1. Audits all canonical ships, persons, occurrences, and entity_resolution_edges in
   data/reviewed_corpus.yml for referential integrity.
2. Evaluates all exact-name ship occurrence pairs in the corpus via ship_rubric.py:
   - Flags any merged canonical ship whose constituent occurrences trigger deterministic
     rubric contradictions (blocking invariant).
   - Lists all distinct homonym pairs kept separate, along with their rubric discriminators.
3. Surfaces multi-occurrence canonical merges (both ships and persons) for human review.
4. Never auto-merges entities or modifies data/reviewed_corpus.yml.

Usage:
  PYTHONPATH=. python3 data/pipeline/resolution/workbench.py
  PYTHONPATH=. python3 data/pipeline/resolution/workbench.py --json
"""

import argparse
import json
import os
import sys
from typing import Any, Dict, List

import yaml

from data.pipeline.resolution.ship_rubric import (
    evaluate_vessel_pair,
    extract_occurrence_profile,
)

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
DEFAULT_CORPUS_PATH = os.path.join(REPO_ROOT, "data", "reviewed_corpus.yml")


def run_workbench(corpus: Dict[str, Any]) -> Dict[str, Any]:
    ship_occs = corpus.get("ship_occurrences", [])
    person_occs = corpus.get("person_occurrences", [])
    ships = corpus.get("ships", [])
    persons = corpus.get("persons", [])
    edges = corpus.get("entity_resolution_edges", [])

    ship_occ_by_id = {o["id"]: o for o in ship_occs}
    person_occ_by_id = {o["id"]: o for o in person_occs}
    ship_by_id = {s["id"]: s for s in ships}
    person_by_id = {p["id"]: p for p in persons}

    # Map occurrence_id -> canonical target_entity_id
    occ_to_target: Dict[str, str] = {}
    edge_integrity_errors: List[str] = []
    for edge in edges:
        oid = edge.get("occurrence_id")
        tid = edge.get("target_entity_id")
        if oid not in ship_occ_by_id and oid not in person_occ_by_id:
            edge_integrity_errors.append(f"Resolution edge references unknown occurrence: {oid}")
        if tid not in ship_by_id and tid not in person_by_id:
            edge_integrity_errors.append(f"Resolution edge references unknown target entity: {tid}")
        if (oid in ship_occ_by_id and tid in person_by_id) or (
            oid in person_occ_by_id and tid in ship_by_id
        ):
            edge_integrity_errors.append(
                f"Resolution edge ties {oid} to the other kind of entity: {tid}"
            )
        if oid in occ_to_target:
            edge_integrity_errors.append(
                f"Occurrence {oid} has more than one resolution edge: {occ_to_target[oid]}, {tid}"
            )
        if oid and tid:
            occ_to_target[oid] = tid

    # Validate all canonical ship and person occurrence_ids references
    for s in ships:
        for oid in s.get("occurrence_ids", []):
            if oid not in ship_occ_by_id:
                edge_integrity_errors.append(
                    f"Canonical ship {s.get('id')} references unknown ship occurrence: {oid}"
                )
    for p in persons:
        for oid in p.get("occurrence_ids", []):
            if oid not in person_occ_by_id:
                edge_integrity_errors.append(
                    f"Canonical person {p.get('id')} references unknown person occurrence: {oid}"
                )

    # Multi-occurrence canonical merges
    multi_occ_ships = [
        {
            "ship_id": s["id"],
            "canonical_name": s["canonical_name"],
            "evidence_state": s.get("evidence_state"),
            "occurrence_ids": s.get("occurrence_ids", []),
        }
        for s in ships
        if len(s.get("occurrence_ids", [])) > 1
    ]
    multi_occ_persons = [
        {
            "person_id": p["id"],
            "canonical_name": p["canonical_name"],
            "evidence_state": p.get("evidence_state"),
            "occurrence_ids": p.get("occurrence_ids", []),
        }
        for p in persons
        if len(p.get("occurrence_ids", [])) > 1
    ]

    # Evaluate all exact-name ship_occurrence pairs via ship_rubric.py
    exact_name_pairs: List[Dict[str, Any]] = []
    merged_contradictions: List[Dict[str, Any]] = []
    profiles = [extract_occurrence_profile(o) for o in ship_occs]

    for i in range(len(ship_occs)):
        for j in range(i + 1, len(ship_occs)):
            if profiles[i]["name_key"] and profiles[i]["name_key"] == profiles[j]["name_key"]:
                dossier = evaluate_vessel_pair(ship_occs[i], ship_occs[j])
                target_a = occ_to_target.get(ship_occs[i]["id"])
                target_b = occ_to_target.get(ship_occs[j]["id"])
                is_merged = bool(target_a and target_a == target_b)
                dossier["canonical_targets"] = [target_a, target_b]
                dossier["currently_merged"] = is_merged
                exact_name_pairs.append(dossier)
                if is_merged and dossier["contradictory_evidence"]:
                    merged_contradictions.append(dossier)

    # Also evaluate all constituent pairs inside any multi-occurrence canonical ship
    for s in ships:
        oids = s.get("occurrence_ids", [])
        if len(oids) < 2:
            continue
        for i in range(len(oids)):
            for j in range(i + 1, len(oids)):
                oa = ship_occ_by_id.get(oids[i])
                ob = ship_occ_by_id.get(oids[j])
                if not oa or not ob:
                    continue
                dossier = evaluate_vessel_pair(oa, ob)
                if dossier["contradictory_evidence"]:
                    dossier["canonical_targets"] = [s["id"], s["id"]]
                    dossier["currently_merged"] = True
                    if not any(
                        sorted(m["occurrences_compared"]) == sorted(dossier["occurrences_compared"])
                        for m in merged_contradictions
                    ):
                        merged_contradictions.append(dossier)

    return {
        "corpus_version": corpus.get("metadata", {}).get("version"),
        "counts": {
            "ships": len(ships),
            "ship_occurrences": len(ship_occs),
            "persons": len(persons),
            "person_occurrences": len(person_occs),
            "entity_resolution_edges": len(edges),
            "multi_occurrence_ships": len(multi_occ_ships),
            "multi_occurrence_persons": len(multi_occ_persons),
            "exact_name_ship_pairs": len(exact_name_pairs),
            "merged_contradictions": len(merged_contradictions),
            "edge_integrity_errors": len(edge_integrity_errors),
        },
        "multi_occurrence_ships": multi_occ_ships,
        "multi_occurrence_persons": multi_occ_persons,
        "exact_name_ship_pairs": exact_name_pairs,
        "merged_contradictions": merged_contradictions,
        "edge_integrity_errors": edge_integrity_errors,
        "status": "PASS" if (not merged_contradictions and not edge_integrity_errors) else "FAIL",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Charted Currents Entity-Resolution Workbench")
    parser.add_argument("--corpus", default=DEFAULT_CORPUS_PATH, help="Path to reviewed_corpus.yml")
    parser.add_argument("--json", action="store_true", help="Emit JSON output")
    args = parser.parse_args()

    with open(args.corpus, "r", encoding="utf-8") as f:
        corpus = yaml.safe_load(f)

    report = run_workbench(corpus)
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        c = report["counts"]
        print("==========================================")
        print("CHARTED CURRENTS · ENTITY-RESOLUTION WORKBENCH")
        print("==========================================")
        print(f"Corpus version:           {report['corpus_version']}")
        print(f"Ships / Occurrences:      {c['ships']} / {c['ship_occurrences']}")
        print(f"Persons / Occurrences:    {c['persons']} / {c['person_occurrences']}")
        print(f"Resolution edges:         {c['entity_resolution_edges']}")
        print(f"Multi-occurrence ships:   {c['multi_occurrence_ships']}")
        print(f"Multi-occurrence persons: {c['multi_occurrence_persons']}")
        print(f"Exact-name ship pairs:    {c['exact_name_ship_pairs']}")
        print(f"Merged contradictions:    {c['merged_contradictions']}")
        print(f"Edge integrity errors:    {c['edge_integrity_errors']}")
        print("------------------------------------------")
        for pair in report["exact_name_ship_pairs"]:
            state = "MERGED" if pair["currently_merged"] else "DISTINCT"
            print(
                f"[{state}] {pair['occurrences_compared'][0]} <-> {pair['occurrences_compared'][1]} "
                f"({pair['raw_names'][0]}) | rubric={pair['proposed_resolution_state']} "
                f"| contradictions={len(pair['contradictory_evidence'])}"
            )
        print("------------------------------------------")
        print(f"Workbench status: {report['status']}")

    return 0 if report["status"] == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
