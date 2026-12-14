#!/usr/bin/env python3
"""
tests/test_packet35_ship_loss_and_afterlife.py

Tests Packet 35 (Ship-Loss Events, Archaeological Wreck Sites & Material-Afterlife Model, corpus 2.4.0):
1. All 6 vessels, 2 convoys (FLOTA 10=8 rows, FLOTA 18=19 rows), 4 ship_loss_events, 1 wreck_site,
   1 ship_wreck_resolution, and 1 archaeological_investigation promote cleanly.
2. Dual spatial precision guarantees publication_geometry is null on named_area_only Urca de Lima
   with zero private coordinate leakage and zero monetary/treasure valuation fields.
3. FLOTA 189 stays carrier_classification on Charitas (De) (7897), Santísima Trinidad (6666) remains
   separate from Urca de Lima (1715), unmapped destinations omit fabricated port routes, and FLOTA 124 /
   7056 (Woodard) remain excluded.
"""

import json
import os
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PUBLIC_DATA = os.path.join(REPO_ROOT, "public", "data")


class TestPacket35ShipLossAndAfterlife(unittest.TestCase):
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

    def test_corpus_2_4_0_counts(self):
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 109)
        self.assertGreaterEqual(c["persons"], 68)
        self.assertGreaterEqual(c["convoys"], 9)
        self.assertGreaterEqual(c["ship_loss_events"], 4)
        self.assertGreaterEqual(c["wreck_sites"], 1)
        self.assertGreaterEqual(c["ship_wreck_resolutions"], 1)
        self.assertGreaterEqual(c["archaeological_investigations"], 1)
        self.assertGreaterEqual(c["museum_objects"], 0)
        self.assertGreaterEqual(c["object_relations"], 0)
        self.assertGreaterEqual(c["routes"], 93)
        self.assertGreaterEqual(c["display_edges"], 55)

    def test_urca_de_lima_afterlife_and_spatial_protection(self):
        ships = {s["id"]: s for s in self.entities["ships"]}
        self.assertIn("ship_urca_de_lima_1715", ships)
        self.assertIn("ship_santisima_trinidad_1712", ships)

        # Must remain distinct ships until primary nomination / AGI linkage is directly inspected
        self.assertNotEqual(
            ships["ship_urca_de_lima_1715"]["occurrence_ids"],
            ships["ship_santisima_trinidad_1712"]["occurrence_ids"],
        )

        # Unmapped destination ('Spain') omits fabricated destination port routes
        route_vessels = {r["vessel_id"] for r in self.entities.get("routes", [])}
        for sid in (
            "ship_urca_de_lima_1715",
            "ship_san_francisco_javier_1723",
            "ship_regla_ubilla_1712",
            "ship_santisima_trinidad_1712",
        ):
            self.assertNotIn(sid, route_vessels)

        # Wreck site privacy & non-valuation invariants
        sites = {w["id"]: w for w in self.entities["wreck_sites"]}
        urca_site = sites["wreck_site_urca_de_lima"]
        self.assertEqual(urca_site["publication_precision"], "named_area_only")
        self.assertIsNone(urca_site["publication_geometry"])
        for forbidden in (
            "observed_geometry_private_or_source",
            "private_coordinates",
            "estimated_value",
            "treasure_value",
        ):
            self.assertNotIn(forbidden, urca_site)

        res = self.entities["ship_wreck_resolutions"][0]
        self.assertEqual(res["ship_id"], "ship_urca_de_lima_1715")
        self.assertEqual(res["wreck_site_id"], "wreck_site_urca_de_lima")
        self.assertEqual(res["resolution_state"], "probable_match")

        # Findings #1-#3 regression proofs: verbatim preserve assertion, layer/context fidelity, and loss linkage
        occ_ul = next(o for o in self.entities["ship_occurrences"] if o["id"] == "occ_nps_urca_de_lima_1715")
        self.assertEqual(occ_ul["record_context"], "institutional_heritage_interpretation")
        self.assertEqual(occ_ul["attestations"][0]["evidence_layer"], "modern_authority_label")
        self.assertEqual(occ_ul["recorded_voyage_origin"], "Havana")
        self.assertNotIn("recorded_origin_place_id", occ_ul)

        asts = {a["id"]: a for a in self.sources["assertions"]}
        self.assertTrue(
            asts["ast_nps_urca_preserve"]["raw_value"].startswith("The Urca De Lima is located 200 yards offshore")
        )
        self.assertEqual(asts["ast_nps_urca_preserve_policy"]["source_assertion_id"], "ast_nps_urca_preserve")
        self.assertIn("derived_value", asts["ast_nps_urca_preserve_policy"])

        loss_ul = next(l for l in self.entities["ship_loss_events"] if l["id"] == "loss_urca_de_lima_1715")
        self.assertIn(" ... ", loss_ul["raw_incidence_text"])
        self.assertIn("ast_nps_urca_voyage", loss_ul["assertion_ids"])

    def test_crespo_losses_convoys_and_woodard_exclusion(self):
        convoys = {c["id"]: c for c in self.entities["convoys"]}
        self.assertEqual(convoys["convoy_crespo_flota_10"]["dataset_linked_navio_row_count"], 8)
        self.assertEqual(convoys["convoy_crespo_flota_18"]["dataset_linked_navio_row_count"], 19)
        self.assertTrue(all(c["native_fleet_id"] not in (124, 189) for c in convoys.values()))

        occ_by_id = {o["id"]: o for o in self.entities["ship_occurrences"]}
        self.assertEqual(occ_by_id["occ_crespo_7897"]["fleet_convoy"]["convoy_kind"], "carrier_classification")
        self.assertEqual(occ_by_id["occ_crespo_7897"]["fleet_convoy"]["native_fleet_id"], 189)

        # Woodard row 7056 must not be promoted
        self.assertNotIn("occ_crespo_7056", occ_by_id)
        self.assertTrue(
            all("17 de febrero de 1715" not in str(e.get("raw_incidence_text", "")) for e in self.entities["ship_loss_events"])
        )

        # New La Guaira -> Texel display edge compiled cleanly
        edges = {f["id"]: f for f in self.routes_geo["features"]}
        self.assertIn("display_edge_place_la_guaira_place_texel", edges)
        self.assertEqual(edges["display_edge_place_la_guaira_place_texel"]["properties"]["is_track_observed"], False)

        # Codex P2 regression proofs:
        # 1) El León Rojo (route_crespo_7791) publishes year_end=1661 and propagates 1661 into Cádiz-Campeche member_years
        archival_routes = {r["id"]: r for r in self.entities["routes"]}
        route_7791 = archival_routes["route_crespo_7791"]
        self.assertEqual(route_7791["associated_record_year"], 1660)
        self.assertEqual(route_7791["associated_record_year_end"], 1661)
        self.assertEqual(route_7791["date_precision"], "year_range")
        cadiz_campeche = edges["display_edge_place_cadiz_place_campeche"]["properties"]
        self.assertIn(1660, cadiz_campeche["member_years"])
        self.assertIn(1661, cadiz_campeche["member_years"])
        self.assertEqual(cadiz_campeche["temporal_extent"]["end_year"], 1706)

        # 2) Crespo losses publish raw TIPO DE INCIDENCIA FK + INCIDENCIA lookup derivation and attach them to loss assertion_ids
        losses = {l["id"]: l for l in self.entities["ship_loss_events"]}
        asts = {a["id"]: a for a in self.sources["assertions"]}
        for loss_id, fk_id, label_id, raw_code, label_text in (
            ("loss_san_francisco_javier_1723", "ast_crespo_1607_inc_fk", "ast_crespo_1607_inc_label", "26", "ENCALLADO"),
            ("loss_el_leon_rojo_1660", "ast_crespo_7791_inc_fk", "ast_crespo_7791_inc_label", "12", "INCENDIO"),
            ("loss_charitas_de_1660", "ast_crespo_7897_inc_fk", "ast_crespo_7897_inc_label", "20", "PERDIDO-EXTRAVIADO"),
        ):
            self.assertIn(fk_id, losses[loss_id]["assertion_ids"])
            self.assertIn(label_id, losses[loss_id]["assertion_ids"])
            self.assertEqual(asts[fk_id]["raw_value"], raw_code)
            self.assertEqual(asts[label_id]["derived_value"], label_text)
            self.assertEqual(asts[label_id]["derivation_method"], "relational_join_via_INCIDENCIA")
            self.assertEqual(asts[label_id]["source_assertion_id"], fk_id)


if __name__ == "__main__":
    unittest.main()
