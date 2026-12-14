#!/usr/bin/env python3
"""
tests/test_packet36_hca32_80_honduras_and_cross_archive.py

Regression & invariant suite for Packet 36 (corpus 2.5.0):
1. Corpus totals (118 ships, 75 persons, 120 crew occurrences, 12 convoys, 46 places, 101 routes, 59 display edges).
2. Complete Greater Caribbean TNA HCA 32/80 prize cohort (2052, 2073, 2063, 2064, 2076) plus 1704 HCA 32/75
   Nostra Senora del Coro (1908) with verbatim Crew.csv fidelity across all 9 new crew rows.
3. Strict non-merge between ship_imlm_1908 and Crespo 6911 (Nuestra Señora del Coro), plus FLOTA 204 as
   carrier_classification rather than a historical convoy.
4. Canonical place_honduras (LUGARES 447 mapped in dataset_context.json) & place_brest (unmapped), plus all
   4 new display edges.
5. Multi-leg probable_match merge on ship_israel_1687 (occ_crespo_2524 + occ_crespo_7633) sharing Athur Huddy,
   with zero fabricated route for regional 'New England'.
"""

import json
import os
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PUBLIC_DATA = os.path.join(REPO_ROOT, "public", "data")


class TestPacket36Hca3280HondurasAndCrossArchive(unittest.TestCase):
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
        with open(os.path.join(PUBLIC_DATA, "dataset_context.json"), "r", encoding="utf-8") as f:
            cls.ds_ctx = json.load(f)

    def test_corpus_2_5_0_counts(self):
        self.assertGreaterEqual(tuple(int(x) for x in self.manifest["version"].split(".")), (2, 5, 0))
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 118)
        self.assertGreaterEqual(c["persons"], 75)
        self.assertGreaterEqual(c["crew_occurrences"], 120)
        self.assertGreaterEqual(c["convoys"], 12)
        self.assertGreaterEqual(c["places"], 46)
        self.assertGreaterEqual(c["routes"], 101)
        self.assertGreaterEqual(c["display_edges"], 59)

    def test_hca32_80_complete_and_crew_fidelity(self):
        sr_by_id = {sr["id"]: sr for sr in self.sources["source_records"]}
        for imlm_id in ("2052", "2073", "2063", "2064", "2076"):
            sr_id = f"sr_imlm_ship_{imlm_id}"
            self.assertIn(sr_id, sr_by_id)
            self.assertEqual(sr_by_id[sr_id]["upstream_archive_reference"], "TNA HCA 32/80")

        crew_by_id = {c["id"]: c for c in self.entities["crew_occurrences"]}
        expected_crew = {
            "occ_crew_4697": ("Isidoro", "De los Reyes", "mate", "Sevilla"),
            "occ_crew_4698": ("Cristobal", "de Castaneda", "boatswain", "Sevilla"),
            "occ_crew_4699": ("Juan", "Peres", "Boatswaine's mate", "Triana near Sevilla"),
            "occ_crew_5069": ("Ludovic", "Calvet", "magister navis", "St Christopher in the West Indies"),
            "occ_crew_5070": ("Mathurin", "Petit", "nauta", "Talmon near Bordeaux"),
            "occ_crew_5071": ("Daniel", "Dugua", "master", "Parish of Alaver in Provence"),
            "occ_crew_5072": ("Lawrence", "Rouengou", "mate", "Rochell"),
            "occ_crew_5106": ("Jean", "Faurlow", "captainus navis", "Havre de Grace"),
            "occ_crew_5107": ("Francois", "Bugott", "second captainus navis", "Havre de Grace"),
        }
        for cid, (fn, ln, rank, birth) in expected_crew.items():
            self.assertIn(cid, crew_by_id)
            self.assertEqual(crew_by_id[cid]["first_name"], fn)
            self.assertEqual(crew_by_id[cid]["last_name"], ln)
            self.assertEqual(crew_by_id[cid]["rank_as_recorded"], rank)
            self.assertEqual(crew_by_id[cid]["birthplace_as_recorded"], birth)

    def test_cross_archive_coro_separation_and_flota_204(self):
        ships = {s["id"]: s for s in self.entities["ships"]}
        self.assertIn("ship_imlm_1908", ships)
        self.assertIn("ship_crespo_6911", ships)
        self.assertNotEqual(ships["ship_imlm_1908"]["occurrence_ids"], ships["ship_crespo_6911"]["occurrence_ids"])

        # FLOTA 204 must remain carrier_classification on occ_crespo_6911, not in historical convoys
        occ_by_id = {o["id"]: o for o in self.entities["ship_occurrences"]}
        self.assertEqual(occ_by_id["occ_crespo_6911"]["fleet_convoy"]["convoy_kind"], "carrier_classification")
        self.assertEqual(occ_by_id["occ_crespo_6911"]["fleet_convoy"]["native_fleet_id"], 204)
        convoys = {c["native_fleet_id"]: c for c in self.entities["convoys"]}
        self.assertNotIn(204, convoys)
        for fid, cnt in ((136, 11), (140, 27), (160, 16)):
            self.assertIn(fid, convoys)
            self.assertEqual(convoys[fid]["dataset_linked_navio_row_count"], cnt)

        # No fabricated route for regional Nueva España on 6911; Sevilla -> Veracruz exists for 1908
        routes_by_ship = {r["vessel_id"]: r for r in self.entities["routes"]}
        self.assertNotIn("ship_crespo_6911", routes_by_ship)
        self.assertEqual(routes_by_ship["ship_imlm_1908"]["origin_place_id"], "place_seville")
        self.assertEqual(routes_by_ship["ship_imlm_1908"]["destination_place_id"], "place_veracruz")

    def test_honduras_brest_and_israel_multi_leg(self):
        places = {p["id"]: p for p in self.entities["places"]}
        self.assertIn("place_honduras", places)
        self.assertIn("place_brest", places)

        ctx_places = self.ds_ctx["places"]
        self.assertEqual(ctx_places["place_honduras"]["status"], "mapped")
        self.assertEqual(ctx_places["place_honduras"]["crespo_lugar_id"], 447)
        self.assertEqual(ctx_places["place_brest"]["status"], "unmapped")
        self.assertIsNone(ctx_places["place_brest"]["periods"])

        edges = {f["id"] for f in self.routes_geo["features"]}
        for eid in (
            "display_edge_place_cadiz_place_honduras",
            "display_edge_place_brest_place_martinique",
            "display_edge_place_seville_place_veracruz",
            "display_edge_place_suriname_place_barbados",
        ):
            self.assertIn(eid, edges)

        ships = {s["id"]: s for s in self.entities["ships"]}
        israel = ships["ship_israel_1687"]
        self.assertEqual(israel["evidence_state"], "probable_match")
        self.assertEqual(israel["occurrence_ids"], ["occ_crespo_2524", "occ_crespo_7633"])
        israel_routes = [r for r in self.entities["routes"] if r["vessel_id"] == "ship_israel_1687"]
        self.assertEqual(len(israel_routes), 1)
        self.assertEqual(israel_routes[0]["origin_place_id"], "place_suriname")
        self.assertEqual(israel_routes[0]["destination_place_id"], "place_barbados")

        # Coverage derivation alignment (audited Finding 1: 56 Crespo ship occurrences + 12 convoys, 34 years)
        with open(os.path.join(PUBLIC_DATA, "coverage.json"), "r", encoding="utf-8") as f:
            cov_by_id = {c["source_id"]: c for c in json.load(f)}
        crespo_cov = cov_by_id["src_crespo_dyncoopnet"]["project_reviewed_sample"]
        self.assertGreaterEqual(crespo_cov["record_count"], 56)
        self.assertGreaterEqual(len(crespo_cov["discrete_years"]), 34)
        self.assertIn(f"{crespo_cov['record_count']} reviewed ship occurrences", crespo_cov["caveat"])


if __name__ == "__main__":
    unittest.main()
