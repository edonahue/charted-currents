import json
import os
import unittest
import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CORPUS_PATH = os.path.join(ROOT, "data", "reviewed_corpus.yml")
ENTITIES_PATH = os.path.join(ROOT, "public", "data", "entities.json")
ROUTES_GEOJSON_PATH = os.path.join(ROOT, "public", "data", "routes.geojson")


class TestPacket27CarreraCircuits(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(CORPUS_PATH, "r", encoding="utf-8") as f:
            cls.corpus = yaml.safe_load(f)
        with open(ENTITIES_PATH, "r", encoding="utf-8") as f:
            cls.entities = json.load(f)
        with open(ROUTES_GEOJSON_PATH, "r", encoding="utf-8") as f:
            cls.routes_geo = json.load(f)

    def test_four_new_display_edges_including_bidirectional_la_guaira_curacao(self):
        edge_ids = {f["id"] for f in self.routes_geo["features"]}
        for eid in (
            "display_edge_place_la_guaira_place_curacao",
            "display_edge_place_curacao_place_la_guaira",
            "display_edge_place_havana_place_puerto_rico",
            "display_edge_place_cadiz_place_puerto_rico",
            "display_edge_place_cadiz_place_campeche",
        ):
            self.assertIn(eid, edge_ids, f"Missing display edge {eid}")

    def test_three_multi_voyage_probable_match_masters(self):
        persons_by_id = {p["id"]: p for p in self.entities["persons"]}
        for pid, expected_name, expected_occs, expected_range in (
            ("person_mateo_nunez_de_loarca_1678", "Mateo Núñez de Loarca", ["occ_person_crespo_6108_master", "occ_person_crespo_7159_master"], [1678, 1678]),
            ("person_jean_petti_1714_1715", "Jean Petti", ["occ_person_crespo_4540_master", "occ_person_crespo_4551_master"], [1714, 1715]),
            ("person_juan_de_gante_1701", "Juan de Gante", ["occ_person_crespo_2810_master", "occ_person_crespo_3010_master"], [1701, 1701]),
        ):
            self.assertIn(pid, persons_by_id)
            p = persons_by_id[pid]
            self.assertEqual(p["canonical_name"], expected_name)
            self.assertEqual(p["evidence_state"], "probable_match")
            self.assertEqual(p["occurrence_ids"], expected_occs)
            self.assertEqual(p["recorded_year_range"], expected_range)

    def test_la_real_cacao_goods_and_crespo_coverage_34(self):
        goods_by_id = {g["id"]: g for g in self.entities["goods_occurrences"]}
        self.assertEqual(goods_by_id["occ_goods_crespo_3738"]["raw_quantity"], 100)
        self.assertEqual(goods_by_id["occ_goods_crespo_3738"]["commodity_facet"], "cacao")
        self.assertEqual(goods_by_id["occ_goods_crespo_1376"]["raw_quantity"], 690)
        self.assertEqual(goods_by_id["occ_goods_crespo_1376"]["commodity_facet"], "cacao")

        sc = next(
            c for c in self.corpus["source_coverages"]
            if c["source_id"] == "src_crespo_dyncoopnet"
        )
        self.assertGreaterEqual(sc["project_reviewed_sample"]["record_count"], 34)
        for yr in (1701, 1714, 1715):
            self.assertIn(yr, sc["project_reviewed_sample"]["discrete_years"])


if __name__ == "__main__":
    unittest.main()
