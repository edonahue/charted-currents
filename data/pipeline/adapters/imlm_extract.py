#!/usr/bin/env python3
"""
data/pipeline/adapters/imlm_extract.py

Reproducible extractor for UK Data Service ReShare 852135
(The international maritime labour market in Europe, relational database 1650-1815).

Reads pinned local CSVs under data/raw/imlm_ukda_852135/ (Ship.csv & Crew.csv),
filters to the reviewed selection in data/review/imlm/extraction_selection.json,
and emits a deterministic, workstation-path-free derived fixture at
data/candidates/imlm/source_rows.json.
"""

import argparse
import collections
import csv
import json
import os
import sys
from typing import Any, Dict, List

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
DEFAULT_RAW_DIR = os.path.join(REPO_ROOT, "data", "raw", "imlm_ukda_852135")
DEFAULT_SELECTION_PATH = os.path.join(
    REPO_ROOT, "data", "review", "imlm", "extraction_selection.json"
)
DEFAULT_OUTPUT_PATH = os.path.join(
    REPO_ROOT, "data", "candidates", "imlm", "source_rows.json"
)


def extract_rows(
    raw_dir: str = DEFAULT_RAW_DIR,
    selection_path: str = DEFAULT_SELECTION_PATH,
    output_path: str = DEFAULT_OUTPUT_PATH,
) -> List[Dict[str, Any]]:
    ship_csv = os.path.join(raw_dir, "Ship.csv")
    crew_csv = os.path.join(raw_dir, "Crew.csv")
    if not os.path.exists(ship_csv) or not os.path.exists(crew_csv):
        raise FileNotFoundError(
            f"Missing raw IMLM CSVs under {raw_dir}. Download Ship.csv and Crew.csv from "
            "https://reshare.ukdataservice.ac.uk/852135/."
        )

    with open(selection_path, "r", encoding="utf-8") as f:
        selection = json.load(f)
    selected_ids = [str(s) for s in selection["selected_ship_ids"]]
    selected_set = set(selected_ids)

    crew_by_ship: Dict[str, List[Dict[str, str]]] = collections.defaultdict(list)
    with open(crew_csv, "r", encoding="latin-1") as f:
        for row in csv.DictReader(f):
            sid = (row.get("IdSchipVerwijzing") or "").strip()
            if sid in selected_set:
                crew_by_ship[sid].append({
                    "IdCrew": (row.get("IdCrew") or row.get("\ufeffIdCrew") or "").strip(),
                    "IdSchipVerwijzing": sid,
                    "CrewFirstName": (row.get("CrewFirstName") or "").strip(),
                    "CrewLastName": (row.get("CrewLastName") or "").strip(),
                    "CrewAge": (row.get("CrewAge") or "").strip(),
                    "CrewRank": (row.get("CrewRank") or "").strip(),
                    "CrewPlaceBirth": (row.get("CrewPlaceBirth") or "").strip(),
                    "CrewPlaceRes": (row.get("CrewPlaceRes") or "").strip(),
                    "CrewPlaceMust": (row.get("CrewPlaceMust") or "").strip(),
                    "CrewLit": (row.get("CrewLit") or "").strip(),
                })

    ship_by_id: Dict[str, Dict[str, Any]] = {}
    with open(ship_csv, "r", encoding="latin-1") as f:
        for row in csv.DictReader(f):
            sid = (row.get("IdShip") or row.get("\ufeffIdShip") or "").strip()
            if sid in selected_set:
                ship_by_id[sid] = {
                    "IdShip": sid,
                    "ShipSource": (row.get("ShipSource") or "").strip(),
                    "ShipName": (row.get("ShipName") or "").strip(),
                    "ShipDateMonth": (row.get("ShipDateMonth") or "").strip(),
                    "ShipDateYear": (row.get("ShipDateYear") or "").strip(),
                    "ShipTakenLocation": (row.get("ShipTakenLocation") or "").strip(),
                    "ShipLastage": (row.get("ShipLastage") or "").strip(),
                    "ShipTonnage": (row.get("ShipTonnage") or "").strip(),
                    "ShipAge": (row.get("ShipAge") or "").strip(),
                    "ShipCrewTot": (row.get("ShipCrewTot") or "").strip(),
                    "ShipCrewNat": (row.get("ShipCrewNat") or "").strip(),
                    "ShipMustPlace": (row.get("ShipMustPlace") or "").strip(),
                    "ShipOwnRes": (row.get("ShipOwnRes") or "").strip(),
                    "ShipSkipPart": (row.get("ShipSkipPart") or "").strip(),
                    "ShipJournBegin": (row.get("ShipJournBegin") or "").strip(),
                    "ShipJournEnd": (row.get("ShipJournEnd") or "").strip(),
                    "ShipConstrPlace": (row.get("ShipConstrPlace") or "").strip(),
                    "crew_rows": sorted(
                        crew_by_ship.get(sid, []),
                        key=lambda c: int(c["IdCrew"]) if c["IdCrew"].isdigit() else 0,
                    ),
                }

    missing = [sid for sid in selected_ids if sid not in ship_by_id]
    if missing:
        raise ValueError(f"Selected IdShip values not found in Ship.csv: {missing}")

    rows = [ship_by_id[sid] for sid in selected_ids]
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(rows, f, indent=2, ensure_ascii=False)
        f.write("\n")

    return rows


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract pinned IMLM UKDA 852135 Ship & Crew rows.")
    parser.add_argument("--selection", default=DEFAULT_SELECTION_PATH, help="Path to extraction selection JSON")
    parser.add_argument("--output", default=DEFAULT_OUTPUT_PATH, help="Output source_rows JSON path")
    args = parser.parse_args()
    rows = extract_rows(selection_path=args.selection, output_path=args.output)
    print(f"Extracted {len(rows)} IMLM UKDA 852135 ship rows to {args.output}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
