"""Packet 29 — First-Class Fleet & Convoy Explorer & Nationaal Archief 2.22.24 Expansion tests."""

import json
import os
import unittest
import yaml

from data.pipeline.adapters.crespo_adapter import CrespoAdapter
from data.pipeline.adapters.na_sailing_letters_adapter import NASailingLettersAdapter
from data.pipeline.resolution.ship_rubric import evaluate_vessel_pair

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CORPUS_PATH = os.path.join(ROOT, "data", "reviewed_corpus.yml")
ENTITIES_PATH = os.path.join(ROOT, "public", "data", "entities.json")
SOURCES_PATH = os.path.join(ROOT, "public", "data", "sources.json")
ROUTES_GEOJSON_PATH = os.path.join(ROOT, "public", "data", "routes.geojson")
MANIFEST_PATH = os.path.join(ROOT, "public", "data", "manifest.json")
P29_CRESPO_ROWS_PATH = os.path.join(
    ROOT, "data", "candidates", "crespo", "packet29_convoy_source_rows.json"
)


class TestPacket29ConvoysAndNA(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(CORPUS_PATH, "r", encoding="utf-8") as f:
            cls.corpus = yaml.safe_load(f)
        with open(ENTITIES_PATH, "r", encoding="utf-8") as f:
            cls.entities = json.load(f)
        with open(SOURCES_PATH, "r", encoding="utf-8") as f:
            cls.sources = json.load(f)
        with open(ROUTES_GEOJSON_PATH, "r", encoding="utf-8") as f:
            cls.routes_geo = json.load(f)
        with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
            cls.manifest = json.load(f)

    def test_corpus_2_1_0_counts(self):
        self.assertGreaterEqual(tuple(int(x) for x in str(self.manifest["version"]).split(".")), (2, 1, 0))
        counts = self.manifest["counts"]
        self.assertGreaterEqual(counts["ships"], 91)
        self.assertGreaterEqual(counts["persons"], 57)
        self.assertGreaterEqual(counts["convoys"], 7)
        self.assertGreaterEqual(counts["routes"], 79)
        self.assertGreaterEqual(counts["display_edges"], 46)
        self.assertGreaterEqual(counts["source_records"], 481)

    def test_six_new_na_2_22_24_threads_metadata_only_and_origin_only(self):
        expected = [
            ("sr_na_hca32_10_192", "ship_inclination_rochelle_1665", "place_rochelle", 1665, 4),
            ("sr_na_hca32_12_417", "ship_st_peter_seville_1666", "place_seville", 1666, 9),
            ("sr_na_hca32_9_74", "ship_mariana_le_havre_1673", "place_le_havre", 1673, 11),
            ("sr_na_hca32_9_116", "ship_st_michael_bordeaux_1674", "place_bordeaux", 1674, 9),
            ("sr_na_hca32_1827_71", "ship_greyhound_levrier_nantes_1693", "place_nantes", 1693, 5),
            ("sr_na_hca32_1827_8", "ship_aimable_st_malo_1695", "place_st_malo", 1695, 7),
        ]
        sr_by_id = {r["id"]: r for r in self.sources["source_records"]}
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        occ_by_id = {o["id"]: o for o in self.entities["ship_occurrences"]}
        route_vessels = {r["vessel_id"] for r in self.entities["routes"]}

        for sr_id, ship_id, place_id, yr, scans in expected:
            self.assertIn(sr_id, sr_by_id)
            sr = sr_by_id[sr_id]
            self.assertEqual(sr["inspection_state"], "metadata_only")
            self.assertEqual(sr["scan_count"], scans)
            self.assertTrue(str(sr["persistent_handle"]).startswith("http://hdl.handle.net/10648/"))

            self.assertIn(ship_id, ships_by_id)
            self.assertNotIn(ship_id, route_vessels, f"{ship_id} must not fabricate destination route")
            occ = occ_by_id[ships_by_id[ship_id]["occurrence_ids"][0]]
            self.assertEqual(occ["recorded_origin_place_id"], place_id)
            self.assertIsNone(occ["recorded_voyage_origin"])
            self.assertIsNone(occ["recorded_voyage_destination"])
            self.assertEqual(occ["recorded_year"], yr)

        # Verify St Peter Seville (1666) vs St Peter Amsterdam (1664) rubric non-merge
        occ_sev = occ_by_id[ships_by_id["ship_st_peter_seville_1666"]["occurrence_ids"][0]]
        occ_ams = occ_by_id[ships_by_id["ship_st_peter_amsterdam_1664"]["occurrence_ids"][0]]
        rubric = evaluate_vessel_pair(occ_sev, occ_ams)
        self.assertEqual(rubric["proposed_resolution_state"], "distinct_occurrence")

    def test_packet29_crespo_sister_convoy_adapter_fixture(self):
        candidates = CrespoAdapter.load_and_transform_candidates(P29_CRESPO_ROWS_PATH)
        self.assertEqual(len(candidates), 5)
        by_id = {c["candidate_id"]: c for c in candidates}
        self.assertEqual(by_id["occ_crespo_5915"]["normalized_fields"]["destination_place_id"], "place_jamaica")
        self.assertEqual(by_id["occ_crespo_5915"]["fleet_convoy"]["native_fleet_id"], 127)
        self.assertEqual(by_id["occ_crespo_6098"]["normalized_fields"]["destination_place_id"], "place_maracaibo")
        self.assertEqual(by_id["occ_crespo_6158"]["normalized_fields"]["destination_place_id"], "place_maracaibo")
        self.assertEqual(by_id["occ_crespo_6583"]["normalized_fields"]["destination_place_id"], "place_puerto_rico")
        self.assertEqual(by_id["occ_crespo_6629"]["normalized_fields"]["destination_place_id"], "place_campeche")

    def test_seven_historical_convoys_and_corr_20261206_02_carrier_separation(self):
        convoys = self.entities.get("convoys", [])
        self.assertGreaterEqual(len(convoys), 7)
        by_id = {c["id"]: c for c in convoys}

        expected_multi = {
            "convoy_crespo_flota_127": 2,
            "convoy_crespo_flota_159": 1,
            "convoy_crespo_flota_138": 1,
            "convoy_crespo_flota_139": 2,
            "convoy_crespo_flota_141": 2,
            "convoy_crespo_flota_168": 2,
            "convoy_crespo_flota_4": 2,
        }
        for cid, expected_vessels in expected_multi.items():
            self.assertIn(cid, by_id)
            c = by_id[cid]
            self.assertGreaterEqual(len(c["vessel_ids"]), expected_vessels)
            self.assertGreaterEqual(len(c["display_edge_ids"]), expected_vessels)
            self.assertGreaterEqual(c["dataset_linked_navio_row_count"], expected_vessels)
            self.assertEqual(c["origin_place_id"], "place_cadiz")

        # Raw verbatim spelling preserved on FLOTA 138 ("Galones a Tierra Fime (Diego de Ibarra)")
        self.assertEqual(
            by_id["convoy_crespo_flota_138"]["raw_compound_description"],
            "Galones a Tierra Fime (Diego de Ibarra)",
        )

        # CORR-20261206-02: FLOTA 189 (Barco Holandés) must never enter entities.convoys or coerce commander
        self.assertTrue(all(c["native_fleet_id"] != 189 for c in convoys))
        occ_by_id = {o["id"]: o for o in self.entities["ship_occurrences"]}
        for oid in ("occ_ship_crespo_4493", "occ_ship_crespo_4501", "occ_ship_crespo_4494", "occ_ship_crespo_4495"):
            fc = occ_by_id[oid]["fleet_convoy"]
            self.assertEqual(fc["convoy_kind"], "carrier_classification")
            self.assertNotIn("commander_display", fc)
            self.assertNotIn("convoy_id", fc)

        # Upstream contradictory FK row 7488 (1675 vs FLOTA 153 1664) must remain withheld from convoys & fleet_display
        self.assertIsNone(occ_by_id["occ_crespo_7488"].get("fleet_convoy"))
        self.assertIsNone(occ_by_id["occ_crespo_7488"].get("fleet_convoy_display"))
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        self.assertIsNone(ships_by_id["ship_el_santo_cristo_del_buen_viaje_1675"].get("fleet_display"))
        self.assertEqual(ships_by_id["ship_remedios_y_animas_1695"].get("fleet_display"), "Flota? de 1695")
        for oid in ("occ_ship_crespo_4493", "occ_ship_crespo_4501", "occ_ship_crespo_4494", "occ_ship_crespo_4495"):
            self.assertEqual(occ_by_id[oid].get("fleet_convoy_display"), "Barco Holandés")
        self.assertTrue(all(c["native_fleet_id"] != 153 for c in convoys))

        # Display edges carry constituent_convoy_ids for MapLibre convoy highlighting
        edges_by_id = {f["id"]: f["properties"] for f in self.routes_geo["features"]}
        self.assertIn("display_edge_place_cadiz_place_jamaica", edges_by_id)
        self.assertIn("convoy_crespo_flota_127", edges_by_id["display_edge_place_cadiz_place_jamaica"]["constituent_convoy_ids"])
        self.assertIn("display_edge_place_cadiz_place_maracaibo", edges_by_id)
        self.assertTrue(
            {"convoy_crespo_flota_139", "convoy_crespo_flota_141"}.issubset(
                set(edges_by_id["display_edge_place_cadiz_place_maracaibo"]["constituent_convoy_ids"])
            )
        )


if __name__ == "__main__":
    unittest.main()
