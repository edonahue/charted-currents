import json
import os
import unittest
import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CORPUS_PATH = os.path.join(ROOT, "data", "reviewed_corpus.yml")
ENTITIES_PATH = os.path.join(ROOT, "public", "data", "entities.json")

PACKET21_SHIP_IDS = {
    "ship_crespo_4494": ("occ_ship_crespo_4494", 20, "Elías Pietersz"),
    "ship_crespo_4495": ("occ_ship_crespo_4495", 14, "Steven van Lyst"),
    "ship_crespo_5007": ("occ_ship_crespo_5007", 8, "Juan Apkens"),
    "ship_crespo_4998": ("occ_ship_crespo_4998", 5, "Antonio Chávez"),
}

EXPECTED_ALL_FACETS = {
    "cacao",
    "indigo",
    "tobacco",
    "sugar",
    "cotton",
    "copper",
    "tortoiseshell",
    "specie",
}


class TestPacket21CrespoCommodities(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(CORPUS_PATH, "r", encoding="utf-8") as f:
            cls.corpus = yaml.safe_load(f)

    def test_packet21_ships_goods_and_masters_present(self):
        ships_by_id = {s["id"]: s for s in self.corpus["ships"]}
        occs_by_id = {o["id"]: o for o in self.corpus["ship_occurrences"]}
        persons_by_id = {p["id"]: p for p in self.corpus["persons"]}
        goods_by_ship = {}
        for g in self.corpus["goods_occurrences"]:
            goods_by_ship.setdefault(g["ship_occurrence_id"], []).append(g)

        p21_facets = set()
        total_p21_goods = 0

        for ship_id, (occ_id, expected_goods, expected_master) in PACKET21_SHIP_IDS.items():
            self.assertIn(ship_id, ships_by_id)
            self.assertIn(occ_id, occs_by_id)
            ship = ships_by_id[ship_id]
            self.assertEqual(ship["master_display"], expected_master)

            goods = goods_by_ship.get(occ_id, [])
            self.assertEqual(len(goods), expected_goods, f"{occ_id} expected {expected_goods} goods rows")
            total_p21_goods += len(goods)

            for g in goods:
                self.assertNotEqual(g["commodity_ref_key"], 11)
                self.assertNotIn("esclav", g["recorded_commodity_label"].lower())
                if g.get("commodity_facet"):
                    p21_facets.add(g["commodity_facet"])

            nid = ship_id.split("_")[-1]
            person_id = f"person_crespo_{nid}_master"
            self.assertIn(person_id, persons_by_id)
            self.assertEqual(persons_by_id[person_id]["canonical_name"], expected_master)

        self.assertEqual(total_p21_goods, 47)
        self.assertEqual(p21_facets, EXPECTED_ALL_FACETS)

    def test_crespo_coverage_updated_to_20_records(self):
        sc = next(
            c for c in self.corpus["source_coverages"]
            if c["source_id"] == "src_crespo_dyncoopnet"
        )
        prs = sc["project_reviewed_sample"]
        self.assertGreaterEqual(prs["record_count"], 20)
        for yr in (1716, 1718, 1725, 1727):
            self.assertIn(yr, prs["discrete_years"])

    def test_published_routes_preserve_years_and_caracas_origin(self):
        with open(ENTITIES_PATH, "r", encoding="utf-8") as f:
            entities = json.load(f)
        routes_by_id = {r["id"]: r for r in entities.get("routes", [])}
        for r in entities.get("routes", []):
            self.assertIsInstance(
                r.get("associated_record_year"),
                int,
                f"Route {r['id']} must have non-null integer associated_record_year",
            )
        self.assertEqual(routes_by_id["route_crespo_4494"]["associated_record_year"], 1716)
        self.assertEqual(routes_by_id["route_crespo_4495"]["associated_record_year"], 1727)
        self.assertEqual(routes_by_id["route_crespo_5007"]["associated_record_year"], 1718)
        self.assertEqual(routes_by_id["route_crespo_4998"]["associated_record_year"], 1725)
        self.assertEqual(routes_by_id["route_crespo_4998"]["origin_place_id"], "place_caracas")


if __name__ == "__main__":
    unittest.main()
