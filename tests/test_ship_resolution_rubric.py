#!/usr/bin/env python3
"""
tests/test_ship_resolution_rubric.py

Unit tests for data/pipeline/resolution/ship_rubric.py:
- Name equality alone never yields 'documented' or auto-merge
- Simultaneous incompatible voyages trigger contradiction
- Conflicting masters trigger contradiction
- Materially incompatible tonnage (>35%) triggers contradiction
- Conflicting construction origin triggers contradiction
- Compatible multi-discriminator match produces 'probable_match_candidate' with human_review_required=True
"""

import os
import sys
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, REPO_ROOT)

from data.pipeline.resolution.ship_rubric import evaluate_vessel_pair, generate_candidate_dossiers


class TestShipResolutionRubric(unittest.TestCase):
    def test_name_only_match_is_possible_never_documented(self):
        a = {"id": "occ_a", "raw_name": "San Juan Bautista", "year": 1650}
        b = {"id": "occ_b", "raw_name": "San Juan Bautista", "year": 1653}
        dossier = evaluate_vessel_pair(a, b)
        self.assertEqual(dossier["proposed_resolution_state"], "possible_candidate")
        self.assertTrue(dossier["human_review_required"])
        self.assertEqual(dossier["contradictory_evidence"], [])

    def test_simultaneous_incompatible_voyages_flagged_when_dates_overlap(self):
        a = {
            "id": "occ_a",
            "raw_name": "San José",
            "year": 1678,
            "month": 5,
            "origin_place_id": "place_cadiz",
            "destination_place_id": "place_veracruz",
        }
        b = {
            "id": "occ_b",
            "raw_name": "San José",
            "year": 1678,
            "month": 5,
            "origin_place_id": "place_cadiz",
            "destination_place_id": "place_portobelo",
        }
        dossier = evaluate_vessel_pair(a, b)
        self.assertEqual(dossier["proposed_resolution_state"], "distinct_occurrence")
        self.assertTrue(any("Simultaneous incompatible voyages" in c for c in dossier["contradictory_evidence"]))

    def test_same_year_distinct_routes_without_subyear_dates_remain_unresolved(self):
        a = {
            "id": "occ_leg1",
            "raw_name": "San José",
            "year": 1678,
            "origin_place_id": "place_cadiz",
            "destination_place_id": "place_portobelo",
        }
        b = {
            "id": "occ_leg2",
            "raw_name": "San José",
            "year": 1678,
            "origin_place_id": "place_portobelo",
            "destination_place_id": "place_havana",
        }
        dossier = evaluate_vessel_pair(a, b)
        self.assertEqual(dossier["contradictory_evidence"], [])
        self.assertEqual(dossier["proposed_resolution_state"], "possible_candidate")
        self.assertIn("Unresolved same-year chronology", dossier["chronology_compatibility"])

    def test_unrecorded_construction_place_is_treated_as_missing_discriminator(self):
        a = {"id": "occ_a", "raw_name": "Stapleton", "year": 1703, "raw_construction_place": "Unrecorded"}
        b = {"id": "occ_b", "raw_name": "Stapleton", "year": 1703, "raw_construction_place": "Unrecorded"}
        dossier_same = evaluate_vessel_pair(a, b)
        self.assertEqual(dossier_same["proposed_resolution_state"], "possible_candidate")
        self.assertTrue(any("construction_origin missing" in m for m in dossier_same["missing_discriminators"]))

        c = {"id": "occ_c", "raw_name": "Stapleton", "year": 1703, "raw_construction_place": "English built"}
        dossier_vs_known = evaluate_vessel_pair(a, c)
        self.assertEqual(dossier_vs_known["contradictory_evidence"], [])
        self.assertTrue(any("construction_origin missing" in m for m in dossier_vs_known["missing_discriminators"]))

    def test_conflicting_masters_flagged(self):
        a = {"id": "occ_5921", "raw_name": "San Juan Bautista", "year": 1650, "master": "Fernando de Olivares Castillejo"}
        b = {"id": "occ_2743", "raw_name": "San Juan Bautista", "year": 1661, "master": "Juan de Ribadeo"}
        dossier = evaluate_vessel_pair(a, b)
        self.assertEqual(dossier["proposed_resolution_state"], "distinct_occurrence")
        self.assertTrue(any("Different recorded masters" in c for c in dossier["contradictory_evidence"]))

    def test_incompatible_tonnage_flagged(self):
        a = {"id": "occ_a", "raw_name": "Santa Rosa", "year": 1686, "tonnage": "120"}
        b = {"id": "occ_b", "raw_name": "Santa Rosa", "year": 1688, "tonnage": "350"}
        dossier = evaluate_vessel_pair(a, b)
        self.assertEqual(dossier["proposed_resolution_state"], "distinct_occurrence")
        self.assertTrue(any("Materially incompatible tonnage" in c for c in dossier["contradictory_evidence"]))

    def test_conflicting_build_origin_flagged(self):
        a = {"id": "occ_a", "raw_name": "La Ninfa", "year": 1721, "construction_place": "Inglaterra"}
        b = {"id": "occ_b", "raw_name": "La Ninfa", "year": 1722, "construction_place": "España"}
        dossier = evaluate_vessel_pair(a, b)
        self.assertEqual(dossier["proposed_resolution_state"], "distinct_occurrence")
        self.assertTrue(any("Conflicting construction origins" in c for c in dossier["contradictory_evidence"]))

    def test_compatible_multi_discriminator_is_probable_candidate_requiring_human_review(self):
        a = {
            "id": "occ_out",
            "raw_name": "Santa Rosa María Americana",
            "year": 1686,
            "master": "Pedro Toscano",
            "tonnage": "200",
            "origin_place_id": "place_cadiz",
            "destination_place_id": "place_veracruz",
        }
        b = {
            "id": "occ_ret",
            "raw_name": "Santa Rosa Maria Americana",
            "year": 1686,
            "master": "Pedro Toscano",
            "tonnage": "210",
            "origin_place_id": "place_veracruz",
            "destination_place_id": "place_cadiz",
        }
        dossier = evaluate_vessel_pair(a, b)
        self.assertEqual(dossier["proposed_resolution_state"], "probable_match_candidate")
        self.assertTrue(dossier["human_review_required"])
        self.assertEqual(dossier["contradictory_evidence"], [])

    def test_generate_candidate_dossiers_finds_homonyms(self):
        cands = [
            {"id": "occ_5921", "raw_name": "San Juan Bautista", "year": 1650, "master": "Fernando de Olivares Castillejo"},
            {"id": "occ_7113", "raw_name": "San Juan Bautista", "year": 1661},
            {"id": "occ_6100", "raw_name": "Nuestra Señora del rosario y San Miguel", "year": 1678},
        ]
        dossiers = generate_candidate_dossiers(cands)
        self.assertEqual(len(dossiers), 1)
        self.assertEqual(dossiers[0]["occurrences_compared"], ["occ_5921", "occ_7113"])

    def test_generate_candidate_dossiers_includes_attested_aliases(self):
        cands = [
            {
                "id": "occ_2841",
                "raw_name": "Nuestra Señora de la Buenadicha",
                "raw_alias": "La Ninfa",
                "year": 1721,
            },
        ]
        existing = [
            {"id": "occ_ninfa", "raw_name": "La Ninfa", "year": 1722},
        ]
        dossiers = generate_candidate_dossiers(cands, existing)
        self.assertEqual(len(dossiers), 1)
        self.assertEqual(dossiers[0]["occurrences_compared"], ["occ_2841", "occ_ninfa"])

    def test_year_range_string_does_not_fabricate_month(self):
        from data.pipeline.resolution.ship_rubric import extract_occurrence_profile

        prof_range = extract_occurrence_profile({
            "id": "occ_6087",
            "raw_record": {"raw_vessel_name": "Santo Cristo de Zalamea", "recorded_year": "1674-1675"},
            "normalized_fields": {"recorded_year": 1674},
        })
        self.assertEqual(prof_range["year"], 1674)
        self.assertIsNone(prof_range["month"])

        prof_ym = extract_occurrence_profile({
            "id": "occ_2052",
            "raw_name": "Richard & Sarah of London",
            "recorded_capture_date": "1705-05",
        })
        self.assertEqual(prof_ym["year"], 1705)
        self.assertEqual(prof_ym["month"], 5)


if __name__ == "__main__":
    unittest.main()
