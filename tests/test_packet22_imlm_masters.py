import json
import os
import unittest
import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CORPUS_PATH = os.path.join(ROOT, "data", "reviewed_corpus.yml")
ENTITIES_PATH = os.path.join(ROOT, "public", "data", "entities.json")

EXPECTED_PACKET22_MASTERS = {
    "person_henry_purser_1702": ("occ_person_occ_crew_5273", "Henry Purser", "master", 1702),
    "person_abraham_carou_1709": ("occ_person_occ_crew_3155", "Abraham Carou", "master", 1709),
    "person_jean_de_la_roche_1711": ("occ_person_occ_crew_4905", "Jean de la Roche", "master", 1711),
    "person_stephan_monsieur_1705": ("occ_person_occ_crew_3882", "Stephan Monsieur", "master", 1705),
    "person_allain_bredet_1710": ("occ_person_occ_crew_3222", "Allain Bredet", "master", 1710),
    "person_richard_pearle_1709": ("occ_person_occ_crew_4882", "Richard Pearle", "master", 1709),
    "person_jacques_laurnies_1703": ("occ_person_occ_crew_4077", "Jacques Laurnies", "master", 1703),
    "person_michel_richards_1707": ("occ_person_occ_crew_3542", "Michel Richards", "commander", 1707),
    "person_oliver_foray_1707": ("occ_person_occ_crew_3543", "Oliver Foray", "master", 1707),
    "person_jacques_cartier_1704": ("occ_person_occ_crew_4231", "Jacques Cartier", "master", 1704),
}


class TestPacket22ImlmMasters(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(CORPUS_PATH, "r", encoding="utf-8") as f:
            cls.corpus = yaml.safe_load(f)
        with open(ENTITIES_PATH, "r", encoding="utf-8") as f:
            cls.entities = json.load(f)

    def test_packet22_imlm_masters_in_published_corpus(self):
        persons_by_id = {p["id"]: p for p in self.entities["persons"]}
        pos_by_id = {po["id"]: po for po in self.entities["person_occurrences"]}
        edges_by_occ = {e["occurrence_id"]: e for e in self.corpus["entity_resolution_edges"]}

        for pid, (po_id, expected_name, expected_role, expected_year) in EXPECTED_PACKET22_MASTERS.items():
            self.assertIn(pid, persons_by_id, f"Missing Packet 22 person {pid}")
            self.assertIn(po_id, pos_by_id, f"Missing Packet 22 person_occurrence {po_id}")
            self.assertIn(po_id, edges_by_occ, f"Missing resolution edge for {po_id}")

            p = persons_by_id[pid]
            po = pos_by_id[po_id]
            self.assertEqual(p["canonical_name"], expected_name)
            self.assertEqual(p["evidence_state"], "documented")
            self.assertEqual(p["roles"], [expected_role])
            self.assertEqual(po["role"], expected_role)
            self.assertEqual(po["year_as_recorded"], expected_year)
            self.assertEqual(edges_by_occ[po_id]["target_entity_id"], pid)
            self.assertEqual(edges_by_occ[po_id]["resolution_state"], "documented_identity")


if __name__ == "__main__":
    unittest.main()
