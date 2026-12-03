#!/usr/bin/env python3
"""
tests/test_crespo_adapter.py

Unit tests for data-driven CrespoAdapter extraction and normalization logic.
"""

import os
import unittest
from data.pipeline.adapters.crespo_adapter import CrespoAdapter

class TestCrespoAdapter(unittest.TestCase):
    def test_load_and_transform_candidates(self):
        candidates = CrespoAdapter.load_and_transform_candidates()
        self.assertEqual(len(candidates), 21, "Should transform 21 source rows from candidate fixture (11 prior + 10 Packet 13)")

        ids = [c["candidate_id"] for c in candidates]
        for expected_id in [
            "occ_crespo_6156", "occ_crespo_6177", "occ_crespo_6587", "occ_crespo_6627",
            "occ_crespo_6825", "occ_crespo_6890", "occ_crespo_6906", "occ_crespo_6820",
            "occ_crespo_5890", "occ_crespo_4493", "occ_crespo_4501",
            "occ_crespo_2841", "occ_crespo_6951", "occ_crespo_6100", "occ_crespo_6949",
            "occ_crespo_6931", "occ_crespo_7113", "occ_crespo_6431", "occ_crespo_7488",
            "occ_crespo_5921", "occ_crespo_6087",
        ]:
            self.assertIn(expected_id, ids)

    def test_attestation_structure(self):
        candidates = CrespoAdapter.load_and_transform_candidates()
        c6156 = next(c for c in candidates if c["candidate_id"] == "occ_crespo_6156")

        self.assertIn("name_attestations", c6156)
        att = c6156["name_attestations"][0]
        self.assertEqual(att["raw_name"], "Nuestra Señora de la Estrella")
        self.assertEqual(att["language"], "es")
        self.assertEqual(att["evidence_layer"], "scholarly_dataset_value")
        self.assertEqual(att["normalized_search_key"], "nuestra senora de la estrella")

    def test_fleet_convoy_join(self):
        candidates = CrespoAdapter.load_and_transform_candidates()
        c6627 = next(c for c in candidates if c["candidate_id"] == "occ_crespo_6627")

        self.assertIsNotNone(c6627.get("fleet_convoy"))
        fc = c6627["fleet_convoy"]
        self.assertEqual(fc["native_fleet_id"], 4)
        self.assertEqual(fc["fleet_title"], "Flota a Nueva España de 1706")
        self.assertEqual(fc["commander_display"], "Diego Fernández Santillán")
        self.assertEqual(fc["year"], 1706)

    def test_no_fallback_defaults(self):
        candidates = CrespoAdapter.load_and_transform_candidates()
        c6825 = next(c for c in candidates if c["candidate_id"] == "occ_crespo_6825")
        # Burden was null in source row
        self.assertIsNone(c6825["normalized_fields"]["reported_burden_display"])
        self.assertIsNone(c6825["raw_record"]["recorded_tonnage"])

    def test_search_key_normalization_accent_folding(self):
        key = CrespoAdapter.normalize_search_key("Jesús, Nazareno y Nuestra Señora de Guadalupe")
        self.assertEqual(key, "jesus nazareno y nuestra senora de guadalupe")

        cadiz_key = CrespoAdapter.normalize_search_key("Cádiz")
        self.assertEqual(cadiz_key, "cadiz")

        habana_key = CrespoAdapter.normalize_search_key("La Habana")
        self.assertEqual(habana_key, "la habana")

if __name__ == "__main__":
    unittest.main()
