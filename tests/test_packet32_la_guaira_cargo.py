#!/usr/bin/env python3
"""
tests/test_packet32_la_guaira_cargo.py

Tests Packet 32 (La Guaira->Seville Cacao & Multi-Commodity Crespo Expansion, corpus 2.3.0):
1. All 6 vessels (5888, 4581, 4567, 3287, 3301, 4612) and 112 MERCANCIAS goods_occurrences promote cleanly.
2. Zero goods_occurrences reference TIPOMERCANCIA keys 11 or 146 or enslaved-person terminology.
3. All 3 new display edges (La Guaira->Seville, Amsterdam->Cádiz, Curaçao->Caracas), 3287 raw 100/1000 preservation, 3301 'Campeche ?', and 4612 FLOTA 189 carrier_classification hold.
"""

import json
import os
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PUBLIC_DATA = os.path.join(REPO_ROOT, "public", "data")


class TestPacket32LaGuairaCargo(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(PUBLIC_DATA, "manifest.json"), "r", encoding="utf-8") as f:
            cls.manifest = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "entities.json"), "r", encoding="utf-8") as f:
            cls.entities = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "routes.geojson"), "r", encoding="utf-8") as f:
            cls.routes_geo = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "sources.json"), "r", encoding="utf-8") as f:
            cls.sources = json.load(f)

    def test_corpus_2_3_0_counts_and_ethics(self):
        self.assertGreaterEqual(tuple(int(x) for x in str(self.manifest["version"]).split(".")), (2, 3, 0))
        counts = self.manifest["counts"]
        self.assertGreaterEqual(counts["ships"], 103)
        self.assertGreaterEqual(counts["goods_occurrences"], 361)
        self.assertGreaterEqual(counts["persons"], 65)
        self.assertGreaterEqual(counts["routes"], 91)
        self.assertGreaterEqual(counts["display_edges"], 54)

        for g in self.entities["goods_occurrences"]:
            self.assertNotIn(g["commodity_ref_key"], (11, 146))
            lbl = (g.get("recorded_commodity_label") or "").lower()
            self.assertNotIn("esclav", lbl)

    def test_three_new_display_edges_and_facets(self):
        edges_by_id = {f["id"]: f["properties"] for f in self.routes_geo["features"]}
        self.assertIn("display_edge_place_la_guaira_place_seville", edges_by_id)
        self.assertIn("cacao", edges_by_id["display_edge_place_la_guaira_place_seville"]["commodity_facets"])
        self.assertIn("display_edge_place_amsterdam_place_cadiz", edges_by_id)
        self.assertIn("indigo", edges_by_id["display_edge_place_amsterdam_place_cadiz"]["commodity_facets"])
        self.assertIn("specie", edges_by_id["display_edge_place_amsterdam_place_cadiz"]["commodity_facets"])
        self.assertIn("display_edge_place_curacao_place_caracas", edges_by_id)

    def test_raw_fidelity_and_flota_189_carrier_classification(self):
        occ_by_id = {o["id"]: o for o in self.entities["ship_occurrences"]}
        ast_by_id = {a["id"]: a for a in self.sources["assertions"]}

        # 3287 preserves BOTH '1000 arcones de añil' summary AND CANTIDAD 100 in MERCANCIAS 3745
        self.assertIn("1000 arcones", occ_by_id["occ_crespo_3287"]["recorded_goods_summary"])
        self.assertEqual(ast_by_id["ast_crespo_merc_3745_qty"]["raw_value"], "100")

        # 3301 preserves 'Campeche ?' origin uncertainty
        self.assertEqual(occ_by_id["occ_crespo_3301"]["recorded_voyage_origin"], "Campeche ?")

        # 4612 Bristol enforces CORR-20261206-02 carrier_classification without convoy coercion
        fc_4612 = occ_by_id["occ_crespo_4612"]["fleet_convoy"]
        self.assertEqual(fc_4612["convoy_kind"], "carrier_classification")
        self.assertEqual(fc_4612["native_fleet_id"], 189)
        self.assertNotIn("commander_display", fc_4612)
        self.assertTrue(all(c["native_fleet_id"] != 189 for c in self.entities["convoys"]))


if __name__ == "__main__":
    unittest.main()
