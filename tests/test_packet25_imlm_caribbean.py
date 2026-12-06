import json
import os
import unittest
import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CORPUS_PATH = os.path.join(ROOT, "data", "reviewed_corpus.yml")
ENTITIES_PATH = os.path.join(ROOT, "public", "data", "entities.json")


class TestPacket25ImlmCaribbean(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(CORPUS_PATH, "r", encoding="utf-8") as f:
            cls.corpus = yaml.safe_load(f)
        with open(ENTITIES_PATH, "r", encoding="utf-8") as f:
            cls.entities = json.load(f)

    def test_st_malo_bordeaux_and_six_imlm_vessels(self):
        places_by_id = {p["id"]: p for p in self.corpus["places"]}
        self.assertIn("place_st_malo", places_by_id)
        self.assertIn("place_bordeaux", places_by_id)

        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        expected_ships = {
            "ship_victory_of_st_malo_1709",
            "ship_two_brothers_of_bordeaux_1702",
            "ship_st_mary_of_london_1703",
            "ship_welcome_1702",
            "ship_union_de_nantes_1710",
            "ship_providence_de_bordeuax_1711",
        }
        for sid in expected_ships:
            self.assertIn(sid, ships_by_id, f"Missing Packet 25 ship {sid}")
            self.assertEqual(ships_by_id[sid]["evidence_state"], "documented")

        # Raw orthography preserved on Providence de Bordeuax & Nicohlas French
        occ_by_id = {o["id"]: o for o in self.entities["ship_occurrences"]}
        self.assertEqual(occ_by_id["occ_ship_imlm_1997"]["raw_name"], "Providence de Bordeuax")

        persons_by_id = {p["id"]: p for p in self.entities["persons"]}
        for pid, expected_name, expected_role in (
            ("person_jean_esnoul_1709", "Jean Esnoul", "commander"),
            ("person_jean_gerans_1702", "Jean Gerans", "master"),
            ("person_nicohlas_french_1703", "Nicohlas French", "master"),
            ("person_pierre_pere_1702", "Pierre Pere", "master"),
            ("person_pierre_andre_1710", "Pierre Andre", "master"),
            ("person_jean_planeau_1711", "Jean Planeau", "master"),
        ):
            self.assertIn(pid, persons_by_id)
            self.assertEqual(persons_by_id[pid]["canonical_name"], expected_name)
            self.assertEqual(persons_by_id[pid]["roles"], [expected_role])

    def test_imlm_coverage_updated_to_35_vessels(self):
        sc = next(
            c for c in self.corpus["source_coverages"]
            if c["source_id"] == "src_imlm_ukda_852135"
        )
        self.assertGreaterEqual(sc["project_reviewed_sample"]["record_count"], 35)


if __name__ == "__main__":
    unittest.main()
