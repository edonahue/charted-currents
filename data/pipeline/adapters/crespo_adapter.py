#!/usr/bin/env python3
"""
data/pipeline/adapters/crespo_adapter.py

Data-driven CrespoDynCoopNet Adapter for Charted Currents.
Transforms raw Carrera de Indias register records from source row dictionaries
into normalized candidate occurrence envelopes with multilingual name attestations
and canonical place-alias resolution backed by data/mapping/place_aliases.yml.
Zero fallback historical constants; missing or excluded values remain null.
"""

import json
import os
import re
import sys
import unicodedata
from typing import Dict, List, Any, Optional, Tuple

import yaml

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
DEFAULT_SOURCE_ROWS_PATH = os.path.join(REPO_ROOT, "data/candidates/crespo/source_rows.json")
DEFAULT_FLOTAS_PATH = os.path.join(REPO_ROOT, "data/candidates/crespo/flotas_rows.json")
DEFAULT_PLACE_ALIASES_PATH = os.path.join(REPO_ROOT, "data/mapping/place_aliases.yml")


def normalize_search_key(text: Optional[str]) -> str:
    """Produce reproducible normalized search key with Unicode NFKD accent folding."""
    if not text:
        return ""
    decomposed = unicodedata.normalize("NFKD", str(text))
    stripped = "".join(c for c in decomposed if not unicodedata.combining(c))
    lowered = stripped.lower()
    cleaned = re.sub(r"[^\w\s]", " ", lowered)
    return " ".join(cleaned.split())


class PlaceAliasResolver:
    """Deterministic place resolver backed by data/mapping/place_aliases.yml."""

    def __init__(self, authority_path: str = DEFAULT_PLACE_ALIASES_PATH):
        self.authority_path = authority_path
        self.by_crespo_id: Dict[int, str] = {}
        self.excluded_crespo_ids: Dict[int, str] = {}
        self.by_alias_key: Dict[str, str] = {}
        self.context_scoped_by_key: Dict[str, List[Dict[str, Any]]] = {}
        self.polity_context_by_place_id: Dict[str, str] = {}
        self.excluded_alias_keys: Dict[str, str] = {}
        self._load()

    def _load(self) -> None:
        if not os.path.exists(self.authority_path):
            raise FileNotFoundError(f"Place alias authority table not found: {self.authority_path}")
        with open(self.authority_path, "r", encoding="utf-8") as f:
            doc = yaml.safe_load(f) or {}

        places = doc.get("places", [])

        # Pass 1: register all canonical source IDs, polity contexts, and aliases
        for entry in places:
            canonical_id = entry["canonical_place_id"]
            polity_ctx = entry.get("polity_context")
            if polity_ctx:
                self.polity_context_by_place_id[canonical_id] = str(polity_ctx)

            crespo_id = entry.get("crespo_lugar_id")
            if crespo_id is not None:
                self.by_crespo_id[int(crespo_id)] = canonical_id

            for alias in entry.get("aliases", []):
                key = normalize_search_key(alias)
                if key:
                    self.by_alias_key[key] = canonical_id

            for scoped in entry.get("context_scoped_aliases", []):
                alias_str = scoped.get("alias")
                key = normalize_search_key(alias_str)
                if key:
                    self.context_scoped_by_key.setdefault(key, []).append({
                        "canonical_place_id": canonical_id,
                        "allowed_contexts": set(scoped.get("allowed_contexts", [])),
                        "fallback_status": str(scoped.get("fallback_status", "ambiguous_requires_context")),
                    })

        # Pass 2: register global homonym exclusions (only for IDs/labels not owned by another canonical place)
        for entry in places:
            for excl in entry.get("explicit_exclusions", []):
                excl_id = excl.get("crespo_lugar_id")
                reason = excl.get("reason", "Explicit homonym exclusion")
                if excl_id is not None and int(excl_id) not in self.by_crespo_id:
                    self.excluded_crespo_ids[int(excl_id)] = reason
                excl_label = excl.get("label")
                if excl_label:
                    excl_key = normalize_search_key(excl_label)
                    if (
                        excl_key
                        and excl_key not in self.by_alias_key
                        and excl_key not in self.context_scoped_by_key
                    ):
                        self.excluded_alias_keys[excl_key] = reason

    def polity_context_for_place(self, place_id: Optional[str]) -> Optional[str]:
        if not place_id:
            return None
        return self.polity_context_by_place_id.get(place_id)

    def resolve(
        self,
        raw_label: Optional[str],
        crespo_lugar_id: Optional[Any] = None,
        context: Optional[str] = None,
    ) -> Tuple[Optional[str], str]:
        """
        Resolve a raw place label and optional Crespo LUGARES ID and voyage/polity context.
        Returns (canonical_place_id | None, resolution_status).
        Status values: 'mapped_by_source_id', 'mapped_by_alias', 'mapped_by_context_alias',
        'ambiguous_requires_context', 'excluded_homonym', 'unresolved_candidate', 'absent'.
        """
        if not raw_label and crespo_lugar_id is None:
            return None, "absent"

        parsed_id: Optional[int] = None
        if crespo_lugar_id is not None and str(crespo_lugar_id).strip().isdigit():
            val = int(str(crespo_lugar_id).strip())
            if val > 0:
                parsed_id = val

        # 1. Explicit source-ID exclusions take absolute precedence (prevents FK corruption / homonyms)
        if parsed_id is not None and parsed_id in self.excluded_crespo_ids:
            return None, "excluded_homonym"

        # 2. Direct reviewed Crespo LUGARES ID lookup
        if parsed_id is not None and parsed_id in self.by_crespo_id:
            return self.by_crespo_id[parsed_id], "mapped_by_source_id"

        # 3. Fallback to NFKD-folded alias lookup when source ID is absent
        key = normalize_search_key(raw_label)
        if not key:
            return None, "unresolved_candidate"
        if key in self.excluded_alias_keys:
            return None, "excluded_homonym"
        if key in self.by_alias_key:
            return self.by_alias_key[key], "mapped_by_alias"
        if key in self.context_scoped_by_key:
            rules = self.context_scoped_by_key[key]
            if context:
                for rule in rules:
                    if context in rule["allowed_contexts"]:
                        return rule["canonical_place_id"], "mapped_by_context_alias"
            return None, rules[0]["fallback_status"]

        return None, "unresolved_candidate"


class CrespoAdapter:
    """Transforms raw Crespo source row dictionaries into candidate occurrence envelopes."""

    ADAPTER_ID = "crespo_dyncoopnet"
    SOURCE_ID = "src_crespo_dyncoopnet"
    UPSTREAM_ARCHIVE_ID = "src_pares_agi"
    _default_resolver: Optional[PlaceAliasResolver] = None

    @staticmethod
    def normalize_search_key(text: str) -> str:
        """Produce reproducible normalized search key with Unicode NFKD accent folding."""
        return normalize_search_key(text)

    @classmethod
    def get_place_resolver(cls, authority_path: str = DEFAULT_PLACE_ALIASES_PATH) -> PlaceAliasResolver:
        if authority_path == DEFAULT_PLACE_ALIASES_PATH:
            if cls._default_resolver is None:
                cls._default_resolver = PlaceAliasResolver(authority_path)
            return cls._default_resolver
        return PlaceAliasResolver(authority_path)

    @classmethod
    def load_flotas_lookup(cls, flotas_path: str = DEFAULT_FLOTAS_PATH) -> Dict[int, Dict[str, Any]]:
        """Load optional derived FLOTAS table lookup."""
        if not os.path.exists(flotas_path):
            return {}
        try:
            with open(flotas_path, "r", encoding="utf-8") as f:
                flotas = json.load(f)
            return {int(row["ID"]): row for row in flotas if "ID" in row}
        except Exception:
            return {}

    @classmethod
    def transform_source_row(
        cls,
        row: Dict[str, Any],
        flotas_lookup: Optional[Dict[int, Dict[str, Any]]] = None,
        place_resolver: Optional[PlaceAliasResolver] = None,
    ) -> Dict[str, Any]:
        """Convert a raw extracted source row dictionary into a candidate occurrence envelope."""
        native_id = row.get("ID")
        if native_id is None:
            raise ValueError("Source row missing required 'ID' field.")

        resolver = place_resolver or cls.get_place_resolver()

        raw_vessel = row.get("ESPECTRO DEL NAVIO")
        year_str = str(row.get("AÑO", "")) if row.get("AÑO") is not None else None
        year_match = re.search(r"\d{4}", year_str) if year_str else None
        year = int(year_match.group(0)) if year_match else None

        tonnage_raw = row.get("TONELAJE")
        master_name = row.get("CAPITAN / MAESTRE")
        origin_name = row.get("PUERTO DE SALIDA")
        dest_name = row.get("PUERTO DE LLEGADA")
        origin_lugar_id = row.get("PUERTO DE PARTIDA")
        dest_lugar_id = row.get("PUERTO DE ARRIBADA")
        fuente = row.get("FUENTE", "")
        flag = row.get("BANDERA")
        fleet_id_raw = row.get("FLOTAS CONOCIDAS")
        fabrica_raw = row.get("FABRICA")
        alias_raw = row.get("ALIAS")

        # Resolve fleet context if available
        fleet_context = None
        if flotas_lookup and fleet_id_raw is not None:
            try:
                fid = int(fleet_id_raw)
                if fid in flotas_lookup:
                    f_row = flotas_lookup[fid]
                    fleet_context = {
                        "native_fleet_id": fid,
                        "fleet_title": f_row.get("ID FLOTA TOTAL"),
                        "raw_compound_description": f_row.get("FLOTA"),
                        "commander_display": f_row.get("_derived_commander_name"),
                        "fleet_origin": f_row.get("ORIGEN"),
                        "fleet_destination": f_row.get("DESTINO"),
                        "year": int(f_row.get("FECHA")) if f_row.get("FECHA") and str(f_row.get("FECHA")).isdigit() else None,
                        "project_derived_linked_navio_row_count": f_row.get("_project_derived_linked_navio_row_count"),
                        "source_citation": f_row.get("FUENTE O DOCUMENTO"),
                    }
            except (ValueError, TypeError):
                pass

        attestations = []
        if raw_vessel:
            attestations.append({
                "raw_name": raw_vessel,
                "evidence_layer": "scholarly_dataset_value",
                "language": "es",
                "attestation_relationship": "source_transcription",
                "source_record_id": f"sr_crespo_navio_{native_id}",
                "normalized_search_key": cls.normalize_search_key(raw_vessel),
            })
        if alias_raw:
            attestations.append({
                "raw_name": alias_raw,
                "evidence_layer": "scholarly_dataset_value",
                "language": "es",
                "attestation_relationship": "historical_variant",
                "source_record_id": f"sr_crespo_navio_{native_id}",
                "normalized_search_key": cls.normalize_search_key(alias_raw),
            })

        origin_place_id, origin_status = resolver.resolve(origin_name, origin_lugar_id)
        dest_place_id, dest_status = resolver.resolve(dest_name, dest_lugar_id)

        envelope = {
            "candidate_id": f"occ_crespo_{native_id}",
            "adapter_id": cls.ADAPTER_ID,
            "source_id": cls.SOURCE_ID,
            "source_record_id": f"sr_crespo_navio_{native_id}",
            "upstream_archive_source_id": cls.UPSTREAM_ARCHIVE_ID if fuente else None,
            "source_citation": fuente if fuente else None,
            "rights_posture": "public_domain_with_dataset_license",
            "raw_record": {
                "native_id": native_id,
                "raw_vessel_name": raw_vessel,
                "raw_alias": alias_raw,
                "recorded_year": year_str,
                "recorded_tonnage": tonnage_raw,
                "construction_origin_raw": fabrica_raw,
                "master_name": master_name,
                "departure_place": origin_name,
                "departure_lugar_id": origin_lugar_id,
                "arrival_place": dest_name,
                "arrival_lugar_id": dest_lugar_id,
                "fleet_convoy_id": fleet_id_raw,
                "flag": flag,
                "fuente_citation": fuente,
            },
            "name_attestations": attestations,
            "fleet_convoy": fleet_context,
            "normalized_fields": {
                "origin_place_id": origin_place_id,
                "origin_resolution_status": origin_status,
                "destination_place_id": dest_place_id,
                "destination_resolution_status": dest_status,
                "recorded_year": year,
                "reported_burden_display": f"Recorded tonnage: {tonnage_raw}" if tonnage_raw else None,
                "recorded_master": master_name,
            },
        }
        return envelope

    @classmethod
    def load_and_transform_candidates(
        cls,
        source_rows_path: str = DEFAULT_SOURCE_ROWS_PATH,
        flotas_path: str = DEFAULT_FLOTAS_PATH,
        authority_path: str = DEFAULT_PLACE_ALIASES_PATH,
    ) -> List[Dict[str, Any]]:
        """Load committed derived raw source rows and transform them into candidate envelopes."""
        if not os.path.exists(source_rows_path):
            raise FileNotFoundError(f"Source rows file not found: {source_rows_path}")

        flotas_lookup = cls.load_flotas_lookup(flotas_path)
        resolver = cls.get_place_resolver(authority_path)

        with open(source_rows_path, "r", encoding="utf-8") as f:
            rows = json.load(f)

        return [cls.transform_source_row(r, flotas_lookup, resolver) for r in rows]


def main():
    source_path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SOURCE_ROWS_PATH
    flotas_path = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_FLOTAS_PATH
    candidates = CrespoAdapter.load_and_transform_candidates(source_path, flotas_path)
    print(json.dumps(candidates, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
