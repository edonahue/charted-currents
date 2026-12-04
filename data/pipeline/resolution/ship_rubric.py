#!/usr/bin/env python3
"""
data/pipeline/resolution/ship_rubric.py

Deterministic Ship-Resolution Evidence Rubric & Contradiction Engine.
Operationalizes docs/ENTITY_RESOLUTION_POLICY.md and docs/SHIP_RESOLUTION_RUBRIC.md.

- Evaluates candidate ship occurrences pairwise or against existing occurrences.
- Detects deterministic contradictions (simultaneous incompatible voyages,
  conflicting masters, materially incompatible tonnage >35%, conflicting build origin).
- Produces structured Class D resolution dossiers.
- NEVER auto-merges canonical entities or upgrades name-only matches to 'documented'.
"""

import re
import unicodedata
from typing import Any, Dict, List, Optional, Tuple


MISSING_DISCRIMINATOR_KEYS = {
    "unrecorded",
    "no data on form",
    "unknown",
    "none",
    "n a",
    "not recorded",
    "desconocido",
    "sin datos",
}


def normalize_key(text: Optional[str]) -> str:
    if not text:
        return ""
    decomposed = unicodedata.normalize("NFKD", str(text))
    stripped = "".join(c for c in decomposed if not unicodedata.combining(c))
    ampersand_norm = re.sub(r"\s*&\s*", " and ", stripped.lower())
    cleaned = re.sub(r"[^\w\s]", " ", ampersand_norm)
    return " ".join(cleaned.split())


def parse_numeric_tonnage(val: Optional[Any]) -> Optional[float]:
    """Parse first numeric tonnage value (e.g. '116, 2/5' -> 116.0, '240' -> 240.0)."""
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val) if val > 0 else None
    s = str(val).strip()
    m = re.search(r"(\d+(?:\.\d+)?)", s)
    if not m:
        return None
    num = float(m.group(1))
    return num if num > 0 else None


def extract_occurrence_profile(occ: Dict[str, Any]) -> Dict[str, Any]:
    """Normalize either a CrespoAdapter candidate envelope or a flat occurrence dict."""
    raw = occ.get("raw_record", occ)
    norm = occ.get("normalized_fields", occ)

    occ_id = occ.get("candidate_id") or occ.get("id") or f"occ_{raw.get('native_id', 'unknown')}"
    source_record_id = occ.get("source_record_id") or raw.get("source_record_id")
    raw_name = raw.get("raw_vessel_name") or raw.get("ship_name") or occ.get("raw_name") or ""
    raw_alias = raw.get("raw_alias") or raw.get("alias")
    year = norm.get("recorded_year") or occ.get("year")
    month = norm.get("recorded_month") or occ.get("month")
    date_fallback = (
        raw.get("recorded_year")
        or raw.get("recorded_capture_date")
        or occ.get("recorded_capture_date")
    )
    if year is None:
        if date_fallback:
            m_ym = re.search(r"\b(\d{4})-(0?[1-9]|1[0-2])(?=$|-\d{1,2}\b)", str(date_fallback))
            if m_ym:
                year = int(m_ym.group(1))
                if month is None:
                    month = int(m_ym.group(2))
            else:
                m_y = re.search(r"\b(\d{4})\b", str(date_fallback))
                if m_y:
                    year = int(m_y.group(1))
    else:
        year = int(year)
        if month is None and date_fallback:
            m_ym = re.search(r"\b\d{4}-(0?[1-9]|1[0-2])(?=$|-\d{1,2}\b)", str(date_fallback))
            if m_ym:
                month = int(m_ym.group(1))
    if month is not None:
        month = int(month)
        if not (1 <= month <= 12):
            month = None

    master = (
        norm.get("recorded_master")
        or raw.get("master_name")
        or occ.get("recorded_master")
        or occ.get("master")
    )
    tonnage_raw = (
        raw.get("recorded_tonnage")
        if "recorded_tonnage" in raw
        else occ.get("raw_tonnage", occ.get("tonnage"))
    )
    build_origin = (
        raw.get("construction_origin_raw")
        or occ.get("raw_construction_place")
        or occ.get("construction_place")
    )
    origin_id = norm.get("origin_place_id") or occ.get("origin_place_id")
    dest_id = norm.get("destination_place_id") or occ.get("destination_place_id")
    fleet_id = raw.get("fleet_convoy_id") or occ.get("fleet_convoy_id")
    citation = occ.get("source_citation") or raw.get("fuente_citation")

    build_origin_key = normalize_key(build_origin)
    if build_origin_key in MISSING_DISCRIMINATOR_KEYS:
        build_origin_key = ""

    return {
        "occurrence_id": occ_id,
        "source_record_id": source_record_id,
        "raw_name": raw_name,
        "name_key": normalize_key(raw_name),
        "raw_alias": raw_alias,
        "alias_key": normalize_key(raw_alias),
        "year": year,
        "month": month,
        "master": master,
        "master_key": normalize_key(master),
        "tonnage_raw": tonnage_raw,
        "tonnage_num": parse_numeric_tonnage(tonnage_raw),
        "build_origin": build_origin,
        "build_origin_key": build_origin_key,
        "origin_place_id": origin_id,
        "destination_place_id": dest_id,
        "fleet_convoy_id": fleet_id,
        "source_citation": citation,
    }


def evaluate_vessel_pair(occ_a: Dict[str, Any], occ_b: Dict[str, Any]) -> Dict[str, Any]:
    """
    Compare two ship occurrences and return a structured Class D resolution dossier.
    """
    a = extract_occurrence_profile(occ_a)
    b = extract_occurrence_profile(occ_b)

    positive: List[str] = []
    contradictions: List[str] = []
    missing: List[str] = []

    # 1. Vessel name / alias comparison
    names_a = {k for k in (a["name_key"], a["alias_key"]) if k}
    names_b = {k for k in (b["name_key"], b["alias_key"]) if k}
    name_overlap = bool(names_a & names_b)
    if not name_overlap and names_a and names_b:
        for na in names_a:
            for nb in names_b:
                if (
                    na.startswith(nb + " of ")
                    or nb.startswith(na + " of ")
                    or na.startswith(nb + " de ")
                    or nb.startswith(na + " de ")
                ):
                    name_overlap = True
                    break
            if name_overlap:
                break
    if name_overlap:
        positive.append(f"Normalized vessel name match: '{a['raw_name']}' ↔ '{b['raw_name']}' (candidate signal only, not identity proof).")
    else:
        contradictions.append(f"Distinct vessel names with no attested alias overlap: '{a['raw_name']}' vs '{b['raw_name']}'.")

    # 2. Chronology & simultaneous route check
    chronology_note = "Chronology incomplete."
    year_gap: Optional[int] = None
    if a["year"] is not None and b["year"] is not None:
        year_gap = abs(a["year"] - b["year"])
        if year_gap == 0:
            route_a = (a["origin_place_id"], a["destination_place_id"])
            route_b = (b["origin_place_id"], b["destination_place_id"])
            is_return_leg = (
                a["origin_place_id"] is not None
                and a["destination_place_id"] is not None
                and a["origin_place_id"] == b["destination_place_id"]
                and a["destination_place_id"] == b["origin_place_id"]
            )
            if route_a != route_b and not is_return_leg and all(route_a) and all(route_b):
                if a["month"] is not None and b["month"] is not None and a["month"] == b["month"]:
                    contradictions.append(
                        f"Simultaneous incompatible voyages in {a['year']}-{a['month']:02d}: {route_a[0]}→{route_a[1]} vs {route_b[0]}→{route_b[1]}."
                    )
                    chronology_note = f"Incompatible same-month voyages ({a['year']}-{a['month']:02d})."
                else:
                    chronology_note = (
                        f"Unresolved same-year chronology ({a['year']}): distinct routes "
                        f"({route_a[0]}→{route_a[1]} vs {route_b[0]}→{route_b[1]}) without overlapping sub-year dates; "
                        "sequential legs remain possible."
                    )
                    missing.append("sub-year voyage dates missing to establish whether same-year routes overlapped")
            else:
                chronology_note = f"Same-year appearance ({a['year']}); route geometry compatible or return leg."
                positive.append(f"Compatible same-year chronology ({a['year']}).")
        elif year_gap > 25:
            contradictions.append(
                f"Implausible career span ({year_gap} years: {a['year']} vs {b['year']}) without intermediate continuity records."
            )
            chronology_note = f"Wide {year_gap}-year gap ({a['year']} vs {b['year']})."
        else:
            chronology_note = f"Plausible {year_gap}-year interval ({a['year']} vs {b['year']})."
    else:
        missing.append("recorded_year missing on one or both occurrences")

    # 3. Master / captain discriminator
    if a["master_key"] and b["master_key"]:
        if a["master_key"] == b["master_key"]:
            positive.append(f"Matching master: '{a['master']}' ↔ '{b['master']}'.")
        else:
            if year_gap is not None and year_gap <= 2:
                contradictions.append(
                    f"Conflicting masters within {year_gap} year(s): '{a['master']}' ({a['year']}) vs '{b['master']}' ({b['year']})."
                )
            else:
                contradictions.append(
                    f"Different recorded masters: '{a['master']}' ({a['year']}) vs '{b['master']}' ({b['year']})."
                )
    else:
        missing.append("master_name missing on one or both occurrences")

    # 4. Tonnage / burden discriminator
    if a["tonnage_num"] is not None and b["tonnage_num"] is not None:
        max_t = max(a["tonnage_num"], b["tonnage_num"])
        diff_ratio = abs(a["tonnage_num"] - b["tonnage_num"]) / max_t
        if diff_ratio <= 0.20:
            positive.append(
                f"Compatible tonnage within 20%: {a['tonnage_raw']} vs {b['tonnage_raw']}."
            )
        elif diff_ratio > 0.35:
            contradictions.append(
                f"Materially incompatible tonnage ({diff_ratio * 100:.1f}% divergence): {a['tonnage_raw']} vs {b['tonnage_raw']}."
            )
    else:
        missing.append("recorded_tonnage missing on one or both occurrences")

    # 5. Construction origin discriminator
    if a["build_origin_key"] and b["build_origin_key"]:
        if a["build_origin_key"] == b["build_origin_key"]:
            positive.append(f"Compatible construction origin: '{a['build_origin']}'.")
        else:
            contradictions.append(
                f"Conflicting construction origins: '{a['build_origin']}' vs '{b['build_origin']}'."
            )
    else:
        missing.append("construction_origin missing on one or both occurrences")

    # 6. Determine non-publishing proposed resolution state
    non_name_positives = [p for p in positive if not p.startswith("Normalized vessel name match")]
    if contradictions:
        proposed_state = "distinct_occurrence"
        alternative_resolution = "keep_separate_or_recheck_primary_manuscript"
    elif name_overlap and len(non_name_positives) >= 2:
        proposed_state = "probable_match_candidate"
        alternative_resolution = "distinct_occurrence_pending_archival_inspection"
    else:
        proposed_state = "possible_candidate"
        alternative_resolution = "distinct_occurrence"

    return {
        "occurrences_compared": [a["occurrence_id"], b["occurrence_id"]],
        "source_records": [r for r in (a["source_record_id"], b["source_record_id"]) if r],
        "raw_names": [a["raw_name"], b["raw_name"]],
        "positive_evidence": positive,
        "contradictory_evidence": contradictions,
        "missing_discriminators": missing,
        "chronology_compatibility": chronology_note,
        "proposed_resolution_state": proposed_state,
        "alternative_resolution": alternative_resolution,
        "human_review_required": True,
    }


def generate_candidate_dossiers(
    candidates: List[Dict[str, Any]],
    existing_occurrences: Optional[List[Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    """
    Find all same-name candidate pairs (within candidates and against existing occurrences)
    and generate structured Class D resolution dossiers for each pair.
    """
    dossiers: List[Dict[str, Any]] = []
    pool_existing = existing_occurrences or []

    def _names(profile: Dict[str, Any]) -> set:
        return {k for k in (profile["name_key"], profile["alias_key"]) if k}

    # Pairwise within new candidates
    for i in range(len(candidates)):
        pa = extract_occurrence_profile(candidates[i])
        na = _names(pa)
        if not na:
            continue
        for j in range(i + 1, len(candidates)):
            pb = extract_occurrence_profile(candidates[j])
            if na & _names(pb):
                dossiers.append(evaluate_vessel_pair(candidates[i], candidates[j]))

    # New candidates against existing occurrences
    for cand in candidates:
        pa = extract_occurrence_profile(cand)
        na = _names(pa)
        if not na:
            continue
        for ex in pool_existing:
            pb = extract_occurrence_profile(ex)
            if pa["occurrence_id"] == pb["occurrence_id"]:
                continue
            if na & _names(pb):
                dossiers.append(evaluate_vessel_pair(cand, ex))

    return dossiers
