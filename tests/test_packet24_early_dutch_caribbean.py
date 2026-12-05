import json
import os
import unittest
import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CORPUS_PATH = os.path.join(ROOT, "data", "reviewed_corpus.yml")
ENTITIES_PATH = os.path.join(ROOT, "public", "data", "entities.json")
ROUTES_GEOJSON_PATH = os.path.join(ROOT, "public", "data", "routes.geojson")


class TestPacket24EarlyDutchCaribbean(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(CORPUS_PATH, "r", encoding="utf-8") as f:
            cls.corpus = yaml.safe_load(f)
        with open(ENTITIES_PATH, "r", encoding="utf-8") as f:
            cls.entities = json.load(f)
        with open(ROUTES_GEOJSON_PATH, "r", encoding="utf-8") as f:
            cls.routes_geo = json.load(f)

    def test_four_new_places_and_1660s_routes(self):
        places_by_id = {p["id"]: p for p in self.corpus["places"]}
        for pid in ("place_campeche", "place_maracaibo", "place_texel", "place_ameland"):
            self.assertIn(pid, places_by_id)

        routes_by_id = {r["id"]: r for r in self.entities["routes"]}
        self.assertEqual(routes_by_id["route_crespo_3302"]["origin_place_id"], "place_campeche")
        self.assertEqual(routes_by_id["route_crespo_3302"]["destination_place_id"], "place_amsterdam")
        self.assertEqual(routes_by_id["route_crespo_3302"]["associated_record_year"], 1660)

        self.assertEqual(routes_by_id["route_crespo_7566"]["origin_place_id"], "place_caracas")
        self.assertEqual(routes_by_id["route_crespo_7566"]["destination_place_id"], "place_texel")
        self.assertEqual(routes_by_id["route_crespo_7566"]["associated_record_year"], 1660)

        self.assertEqual(routes_by_id["route_crespo_7862"]["origin_place_id"], "place_maracaibo")
        self.assertEqual(routes_by_id["route_crespo_7862"]["destination_place_id"], "place_ameland")
        self.assertEqual(routes_by_id["route_crespo_7862"]["associated_record_year"], 1664)
        self.assertEqual(routes_by_id["route_crespo_7862"]["associated_record_year_end"], 1665)

        self.assertEqual(routes_by_id["route_crespo_7782"]["origin_place_id"], "place_curacao")
        self.assertEqual(routes_by_id["route_crespo_7782"]["destination_place_id"], "place_amsterdam")
        self.assertEqual(routes_by_id["route_crespo_7782"]["associated_record_year"], 1665)

    def test_15_goods_occurrences_and_honest_missing_masters(self):
        goods_by_ship = {}
        for g in self.entities["goods_occurrences"]:
            goods_by_ship.setdefault(g["ship_occurrence_id"], []).append(g)

        for occ_id, expected_cnt in (
            ("occ_ship_crespo_3302", 3),
            ("occ_ship_crespo_7566", 3),
            ("occ_ship_crespo_7862", 5),
            ("occ_ship_crespo_7782", 4),
        ):
            rows = goods_by_ship.get(occ_id, [])
            self.assertEqual(len(rows), expected_cnt)
            for g in rows:
                self.assertNotEqual(g["commodity_ref_key"], 11)

        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        for sid in ("ship_crespo_3302", "ship_crespo_7566", "ship_crespo_7862", "ship_crespo_7782"):
            self.assertIsNone(ships_by_id[sid]["master_display"])
            self.assertIsNone(ships_by_id[sid]["capture_display"])

    def test_display_edges_use_neutral_maritime_wording(self):
        for feat in self.routes_geo["features"]:
            notes = feat["properties"].get("notes", "")
            self.assertNotIn("transatlantic", notes.lower(), f"Display edge {feat['id']} still hardcodes 'transatlantic'")
            self.assertIn("maritime", notes.lower())


if __name__ == "__main__":
    unittest.main()
