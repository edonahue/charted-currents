import json
import os
import unittest
import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CORPUS_PATH = os.path.join(ROOT, "data", "reviewed_corpus.yml")
ENTITIES_PATH = os.path.join(ROOT, "public", "data", "entities.json")


class TestPacket23LaGuairaTrade(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(CORPUS_PATH, "r", encoding="utf-8") as f:
            cls.corpus = yaml.safe_load(f)
        with open(ENTITIES_PATH, "r", encoding="utf-8") as f:
            cls.entities = json.load(f)

    def test_la_guaira_place_and_interimperial_routes(self):
        places_by_id = {p["id"]: p for p in self.corpus["places"]}
        self.assertIn("place_la_guaira", places_by_id)
        self.assertEqual(places_by_id["place_la_guaira"]["geographic_precision"], "port_city")

        routes_by_id = {r["id"]: r for r in self.entities["routes"]}
        expected_routes = {
            "route_crespo_4570": ("place_curacao", "place_la_guaira", 1724),
            "route_crespo_4577": ("place_curacao", "place_la_guaira", 1725),
            "route_crespo_4572": ("place_curacao", "place_la_guaira", 1724),
            "route_crespo_4579": ("place_barbados", "place_la_guaira", 1725),
        }
        for rid, (orig, dest, yr) in expected_routes.items():
            self.assertIn(rid, routes_by_id)
            self.assertEqual(routes_by_id[rid]["origin_place_id"], orig)
            self.assertEqual(routes_by_id[rid]["destination_place_id"], dest)
            self.assertEqual(routes_by_id[rid]["associated_record_year"], yr)

    def test_multi_voyage_probable_match_masters(self):
        persons_by_id = {p["id"]: p for p in self.entities["persons"]}
        for pid, expected_name, expected_occs in (
            ("person_joseph_weste_1724_1725", "Joseph Weste", ["occ_person_crespo_4570_master", "occ_person_crespo_4577_master"]),
            ("person_carlos_strahen_1724_1725", "Carlos Strahen", ["occ_person_crespo_4572_master", "occ_person_crespo_4579_master"]),
        ):
            self.assertIn(pid, persons_by_id)
            p = persons_by_id[pid]
            self.assertEqual(p["canonical_name"], expected_name)
            self.assertEqual(p["evidence_state"], "probable_match")
            self.assertEqual(p["occurrence_ids"], expected_occs)
            self.assertEqual(p["recorded_year_range"], [1724, 1725])

    def test_25_inbound_goods_occurrences_and_zero_capture_coercion(self):
        goods_by_ship = {}
        for g in self.entities["goods_occurrences"]:
            goods_by_ship.setdefault(g["ship_occurrence_id"], []).append(g)

        for occ_id, expected_cnt in (
            ("occ_ship_crespo_4570", 11),
            ("occ_ship_crespo_4577", 5),
            ("occ_ship_crespo_4572", 4),
            ("occ_ship_crespo_4579", 5),
        ):
            rows = goods_by_ship.get(occ_id, [])
            self.assertEqual(len(rows), expected_cnt)
            for g in rows:
                self.assertNotEqual(g["commodity_ref_key"], 11)
                self.assertIsNone(g["commodity_facet"])

        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        for sid in ("ship_crespo_4570", "ship_crespo_4577", "ship_crespo_4572", "ship_crespo_4579"):
            self.assertIsNone(ships_by_id[sid]["capture_display"])


if __name__ == "__main__":
    unittest.main()
