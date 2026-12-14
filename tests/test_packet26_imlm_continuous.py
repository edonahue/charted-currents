import json
import os
import re
import unittest
import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CORPUS_PATH = os.path.join(ROOT, "data", "reviewed_corpus.yml")
ENTITIES_PATH = os.path.join(ROOT, "public", "data", "entities.json")


class TestPacket26ImlmContinuousCoverage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(CORPUS_PATH, "r", encoding="utf-8") as f:
            cls.corpus = yaml.safe_load(f)
        with open(ENTITIES_PATH, "r", encoding="utf-8") as f:
            cls.entities = json.load(f)

    def test_imlm_continuous_year_by_year_coverage_1702_to_1712(self):
        """Every single year 1702..1712 must have at least one reviewed IMLM vessel occurrence."""
        imlm_years = set()
        imlm_occs = [
            o for o in self.corpus["ship_occurrences"]
            if o["id"].startswith("occ_ship_imlm_")
        ]
        self.assertGreaterEqual(len(imlm_occs), 40)

        for occ in imlm_occs:
            raw_d = str(occ.get("recorded_capture_date") or occ.get("recorded_year") or "")
            m = re.match(r"^(\d{4})", raw_d)
            self.assertIsNotNone(m, f"IMLM occurrence {occ['id']} missing year")
            imlm_years.add(int(m.group(1)))

        expected_years = set(range(1702, 1713))
        missing = sorted(expected_years - imlm_years)
        self.assertEqual(missing, [], f"IMLM 1702–1712 sample still has missing years: {missing}")

        sc = next(
            c for c in self.corpus["source_coverages"]
            if c["source_id"] == "src_imlm_ukda_852135"
        )
        self.assertGreaterEqual(sc["project_reviewed_sample"]["record_count"], 40)

    def test_le_havre_and_honest_missing_fields(self):
        places_by_id = {p["id"]: p for p in self.corpus["places"]}
        self.assertIn("place_le_havre", places_by_id)

        occ_by_id = {o["id"]: o for o in self.entities["ship_occurrences"]}
        # IdShip 1847 had literal '[unknown]' ShipTakenLocation -> omitted on normalized occurrence, preserved on Class A assertion
        self.assertNotIn("recorded_capture_location", occ_by_id["occ_ship_imlm_1847"])
        ast_1847 = next(a for a in self.corpus["assertions"] if a["id"] == "ast_1847_capture")
        self.assertEqual(ast_1847["location_raw"], "[unknown]")
        # IdShip 1734 had blank tonnage & no examined captain
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        self.assertEqual(ships_by_id["ship_marquis_de_nantes_1708"]["reported_burden_display"], "Tonnage unrecorded")
        persons_on_1734 = [
            po for po in self.entities["person_occurrences"]
            if po.get("ship_occurrence_id") == "occ_ship_imlm_1734"
        ]
        self.assertEqual(persons_on_1734, [])


if __name__ == "__main__":
    unittest.main()
