"""Unit tests for the static Entity-Resolution Workbench CLI."""

import copy
import os
import unittest

import yaml

from data.pipeline.resolution.workbench import DEFAULT_CORPUS_PATH, run_workbench


class TestResolutionWorkbench(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(DEFAULT_CORPUS_PATH, "r", encoding="utf-8") as f:
            cls.corpus = yaml.safe_load(f)

    def test_live_corpus_passes_workbench_with_zero_merged_contradictions(self):
        report = run_workbench(self.corpus)
        self.assertEqual(report["status"], "PASS")
        self.assertEqual(report["counts"]["merged_contradictions"], 0)
        self.assertEqual(report["counts"]["edge_integrity_errors"], 0)
        # Must detect both merged Nostra Seniora Concepcion pair AND distinct San Juan Bautista homonyms
        self.assertGreaterEqual(report["counts"]["exact_name_ship_pairs"], 2)

        by_pair = {
            tuple(sorted(p["occurrences_compared"])): p
            for p in report["exact_name_ship_pairs"]
        }
        estrella_key = tuple(sorted(["occ_crespo_6156", "occ_ship_crespo_5890"]))
        self.assertIn(estrella_key, by_pair)
        self.assertFalse(by_pair[estrella_key]["currently_merged"])
        self.assertGreaterEqual(len(by_pair[estrella_key]["contradictory_evidence"]), 1)

        sjb_key = tuple(sorted(["occ_crespo_5921", "occ_crespo_7113"]))
        self.assertIn(sjb_key, by_pair)
        self.assertFalse(by_pair[sjb_key]["currently_merged"])

        nsc_key = tuple(sorted(["occ_ship_nostra_seniora_380", "occ_ship_nostra_seniora_391"]))
        self.assertIn(nsc_key, by_pair)
        self.assertTrue(by_pair[nsc_key]["currently_merged"])
        self.assertEqual(len(by_pair[nsc_key]["contradictory_evidence"]), 0)

    def test_synthetic_contradictory_merge_fails_workbench(self):
        mutated = copy.deepcopy(self.corpus)
        # Erroneously merge contradictory Nuestra Señora de la Estrella occurrences into one ship
        for edge in mutated["entity_resolution_edges"]:
            if edge["occurrence_id"] == "occ_crespo_6156":
                edge["target_entity_id"] = "ship_crespo_5890"
        report = run_workbench(mutated)
        self.assertEqual(report["status"], "FAIL")
        self.assertGreaterEqual(report["counts"]["merged_contradictions"], 1)

    def test_dangling_canonical_occurrence_reference_fails_workbench(self):
        mutated = copy.deepcopy(self.corpus)
        mutated["ships"][0]["occurrence_ids"].append("nonexistent_occurrence")
        report = run_workbench(mutated)
        self.assertEqual(report["status"], "FAIL")
        self.assertGreaterEqual(report["counts"]["edge_integrity_errors"], 1)
        self.assertTrue(any("nonexistent_occurrence" in e for e in report["edge_integrity_errors"]))


if __name__ == "__main__":
    unittest.main()
