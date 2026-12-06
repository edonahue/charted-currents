#!/usr/bin/env python3
"""
data/pipeline/adapters/imlm_adapter.py

Source adapter for UK Data Service ReShare 852135
(The international maritime labour market in Europe, relational database 1650-1815).

Invariants:
- Zero historical data embedded in adapter code; all facts originate from extracted CSV rows.
- Preserves raw ShipName, ShipJournBegin, ShipJournEnd, ShipConstrPlace, and crew strings verbatim.
- Resolves origin and destination places exclusively via PlaceAliasResolver.
- Emits inspection_state: "dataset_record_inspected" with explicit upstream TNA HCA 32/{ShipSource} citation.
- Never merges ships or fabricates missing fields (e.g., empty ShipConstrPlace stays None, never "Unknown").
"""

import json
import os
import sys
from typing import Any, Dict, List, Optional

from data.pipeline.adapters.crespo_adapter import (
    DEFAULT_PLACE_ALIASES_PATH,
    PlaceAliasResolver,
    normalize_search_key,
)

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
DEFAULT_SOURCE_ROWS_PATH = os.path.join(
    REPO_ROOT, "data", "candidates", "imlm", "source_rows.json"
)


def _clean_optional(val: Any) -> Optional[str]:
    if val is None:
        return None
    s = str(val).strip()
    if not s or s.lower() in {"no data on form", "unknown", "none", "n/a"}:
        return None
    return s


class IMLMAdapter:
    ADAPTER_ID = "imlm_ukda_852135"
    SOURCE_ID = "src_imlm_ukda_852135"
    UPSTREAM_ARCHIVE_ID = "src_tna_hca_32"

    @classmethod
    def transform_source_row(
        cls,
        row: Dict[str, Any],
        place_resolver: Optional[PlaceAliasResolver] = None,
    ) -> Dict[str, Any]:
        resolver = place_resolver or PlaceAliasResolver(DEFAULT_PLACE_ALIASES_PATH)
        ship_id = str(row["IdShip"]).strip()
        ship_source = str(row.get("ShipSource", "")).strip()
        raw_name = str(row.get("ShipName", "")).strip()
        raw_origin = _clean_optional(row.get("ShipJournBegin"))
        raw_dest = _clean_optional(row.get("ShipJournEnd"))
        raw_tonnage = _clean_optional(row.get("ShipTonnage"))
        raw_constr = _clean_optional(row.get("ShipConstrPlace"))
        raw_owner = _clean_optional(row.get("ShipOwnRes"))
        raw_taken = _clean_optional(row.get("ShipTakenLocation"))
        raw_year = _clean_optional(row.get("ShipDateYear"))
        raw_month = _clean_optional(row.get("ShipDateMonth"))

        year_int = int(raw_year) if raw_year and raw_year.isdigit() else None
        month_int = int(raw_month) if raw_month and raw_month.isdigit() else None

        origin_place_id, origin_status = (
            resolver.resolve(raw_origin) if raw_origin else (None, "absent")
        )
        dest_place_id, dest_status = (
            resolver.resolve(raw_dest) if raw_dest else (None, "absent")
        )
        owner_place_id, _ = (
            resolver.resolve(raw_owner) if raw_owner else (None, "absent")
        )

        # Derive polity context strictly from authority-resolved counterpart/owner places
        # (never from embedded adapter string constants).
        inferred_contexts = {
            resolver.polity_context_for_place(pid)
            for pid in (origin_place_id, dest_place_id, owner_place_id)
            if pid
        }
        voyage_context = (
            "imlm_french_voyage" if "french_atlantic" in inferred_contexts else None
        )
        if voyage_context:
            if origin_status == "ambiguous_requires_context" and raw_origin:
                origin_place_id, origin_status = resolver.resolve(
                    raw_origin, context=voyage_context
                )
            if dest_status == "ambiguous_requires_context" and raw_dest:
                dest_place_id, dest_status = resolver.resolve(
                    raw_dest, context=voyage_context
                )

        sr_id = f"sr_imlm_ship_{ship_id}"
        occ_id = f"occ_ship_imlm_{ship_id}"

        crew_candidates: List[Dict[str, Any]] = []
        for crow in row.get("crew_rows", []):
            cid = str(crow["IdCrew"]).strip()
            first = (crow.get("CrewFirstName") or "").strip()
            last = (crow.get("CrewLastName") or "").strip()
            full_name = " ".join(p for p in (first, last) if p).strip()
            crew_candidates.append({
                "occurrence_id": f"occ_crew_{cid}",
                "source_record_id": f"sr_imlm_crew_{cid}",
                "native_identifier": f"IdCrew {cid}",
                "raw_name": full_name,
                "raw_rank": _clean_optional(crow.get("CrewRank")),
                "raw_age": _clean_optional(crow.get("CrewAge")),
                "raw_birthplace": _clean_optional(crow.get("CrewPlaceBirth")),
                "raw_residence": _clean_optional(crow.get("CrewPlaceRes")),
            })

        return {
            "candidate_id": occ_id,
            "adapter_id": cls.ADAPTER_ID,
            "source_id": cls.SOURCE_ID,
            "source_record_id": sr_id,
            "native_identifier": f"IdShip {ship_id}",
            "upstream_archive_source_id": cls.UPSTREAM_ARCHIVE_ID,
            "upstream_archive_reference": f"TNA HCA 32/{ship_source}" if ship_source else None,
            "inspection_state": "dataset_record_inspected",
            "rights_posture": "open_access_no_registration_required",
            "raw_record": {
                "IdShip": ship_id,
                "ShipSource": ship_source,
                "ShipName": raw_name,
                "ShipDateYear": str(row.get("ShipDateYear") or "").strip(),
                "ShipDateMonth": str(row.get("ShipDateMonth") or "").strip(),
                "ShipTonnage": str(row.get("ShipTonnage") or "").strip(),
                "ShipAge": str(row.get("ShipAge") or "").strip(),
                "ShipCrewTot": str(row.get("ShipCrewTot") or "").strip(),
                "ShipCrewNat": str(row.get("ShipCrewNat") or "").strip(),
                "ShipOwnRes": str(row.get("ShipOwnRes") or "").strip(),
                "ShipJournBegin": str(row.get("ShipJournBegin") or "").strip(),
                "ShipJournEnd": str(row.get("ShipJournEnd") or "").strip(),
                "ShipConstrPlace": str(row.get("ShipConstrPlace") or "").strip(),
                "ShipTakenLocation": str(row.get("ShipTakenLocation") or "").strip(),
            },
            "name_attestations": [
                {
                    "raw_name": raw_name,
                    "evidence_layer": "scholarly_dataset_value",
                    "language": "en",
                    "attestation_relationship": "source_transcription",
                    "source_record_id": sr_id,
                    "normalized_search_key": normalize_search_key(raw_name),
                }
            ] if raw_name else [],
            "normalized_fields": {
                "origin_place_id": origin_place_id,
                "origin_resolution_status": origin_status,
                "destination_place_id": dest_place_id,
                "destination_resolution_status": dest_status,
                "recorded_year": year_int,
                "recorded_month": month_int,
                "recorded_tonnage": int(raw_tonnage) if raw_tonnage and raw_tonnage.isdigit() else None,
                "construction_origin": raw_constr,
            },
            "crew_candidates": crew_candidates,
        }

    @classmethod
    def load_and_transform_candidates(
        cls,
        source_rows_path: str = DEFAULT_SOURCE_ROWS_PATH,
        authority_path: str = DEFAULT_PLACE_ALIASES_PATH,
    ) -> List[Dict[str, Any]]:
        if not os.path.exists(source_rows_path):
            raise FileNotFoundError(f"IMLM source rows file not found: {source_rows_path}")
        resolver = PlaceAliasResolver(authority_path)
        with open(source_rows_path, "r", encoding="utf-8") as f:
            rows = json.load(f)
        return [cls.transform_source_row(r, resolver) for r in rows]


def main() -> int:
    source_path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SOURCE_ROWS_PATH
    candidates = IMLMAdapter.load_and_transform_candidates(source_path)
    print(json.dumps(candidates, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
