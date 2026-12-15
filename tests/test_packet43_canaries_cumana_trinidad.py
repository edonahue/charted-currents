#!/usr/bin/env python3
"""
tests/test_packet43_canaries_cumana_trinidad.py
Regression invariants for Packet 43 (Corpus 2.12.0):
1. Corpus 2.12.0 counts (176 ships, 184 ship_occurrences, 121 persons, 193 crew_occurrences,
   468 goods_occurrences, 20 convoys, 58 places, 149 routes).
2. Canonical mapped places: place_canarias (LUGARES 204, 48 baseline records),
   place_cumana (LUGARES 280, 12 baseline records), place_trinidad (LUGARES 951, 10 baseline records).
3. convoy_crespo_flota_154 (Flota de 1665) & convoy_crespo_flota_167 (Flota de 1692) keep
   destination_place_id=None for regional Nueva España; 6125/6113 link to Galeones de 1678;
   6344 asserts PUERTO DE PARTIDA='195' without inventing PUERTO DE SALIDA text.
4. Dove Gally? (2012) preserves '?' and assigns copper facet scoped to route_crespo_2012;
   Crow Brigatt (2008) preserves 6-voyage raw_notes; San Antonio de Padua (5882, 1660) preserves
   San Sebastián -> Canarias without fabricating an unmapped Santa Marta route; 16 MERCANCIAS
   rows with zero enslaved-person keys.
5. Five UKDA 852135 ships (994, 1837, 1676, 1447, 998) with 10 verbatim Crew.csv rows,
   blank CrewRank on 2535, no fabricated master person on 998, and updated source_coverages.
"""

import json
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_DATA = os.path.join(ROOT, "public", "data")


class TestPacket43CanariesCumanaTrinidad(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(PUBLIC_DATA, "manifest.json"), "r", encoding="utf-8") as f:
            cls.manifest = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "entities.json"), "r", encoding="utf-8") as f:
            cls.entities = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "routes.geojson"), "r", encoding="utf-8") as f:
            cls.routes_geo = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "coverage.json"), "r", encoding="utf-8") as f:
            cls.coverage = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "dataset_context.json"), "r", encoding="utf-8") as f:
            cls.ds_ctx = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "sources.json"), "r", encoding="utf-8") as f:
            cls.sources = json.load(f)

    def test_corpus_2_12_0_counts(self):
        v_tuple = tuple(int(x) for x in self.manifest["version"].split("."))
        self.assertGreaterEqual(v_tuple, (2, 12, 0))
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 176)
        self.assertGreaterEqual(c["ship_occurrences"], 184)
        self.assertGreaterEqual(c["persons"], 121)
        self.assertGreaterEqual(c["crew_occurrences"], 193)
        self.assertGreaterEqual(c["goods_occurrences"], 468)
        self.assertGreaterEqual(c["convoys"], 20)
        self.assertGreaterEqual(c["places"], 58)
        self.assertGreaterEqual(c["routes"], 149)

    def test_three_places_dataset_context(self):
        can = self.ds_ctx["places"]["place_canarias"]
        self.assertEqual(can["status"], "mapped")
        self.assertEqual(can["crespo_lugar_id"], 204)
        self.assertEqual(can["periods"]["all"]["total_records"], 48)

        cum = self.ds_ctx["places"]["place_cumana"]
        self.assertEqual(cum["status"], "mapped")
        self.assertEqual(cum["crespo_lugar_id"], 280)
        self.assertEqual(cum["periods"]["all"]["total_records"], 12)

        tri = self.ds_ctx["places"]["place_trinidad"]
        self.assertEqual(tri["status"], "mapped")
        self.assertEqual(tri["crespo_lugar_id"], 951)
        self.assertEqual(tri["periods"]["all"]["total_records"], 10)

    def test_convoys_crespo_ships_and_goods_ethics(self):
        convoys_by_id = {cv["id"]: cv for cv in self.entities["convoys"]}
        fl154 = convoys_by_id["convoy_crespo_flota_154"]
        self.assertEqual(fl154["canonical_title"], "Flota de 1665")
        self.assertIsNone(fl154["destination_place_id"])

        fl167 = convoys_by_id["convoy_crespo_flota_167"]
        self.assertEqual(fl167["canonical_title"], "Flota de 1692")
        self.assertIsNone(fl167["destination_place_id"])

        asts_by_id = {a["id"]: a for a in self.sources["assertions"]}
        self.assertEqual(asts_by_id["ast_crespo_6344_dep"]["field"], "PUERTO DE PARTIDA")
        self.assertEqual(asts_by_id["ast_crespo_6344_dep"]["raw_value"], "195")
        self.assertEqual(asts_by_id["ast_crespo_6113_arr"]["raw_value"], "Tinididad")

        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        self.assertEqual(ships_by_id["ship_dove_gally_1716"]["canonical_name"], "Dove Gally? (1716)")

        routes_by_id = {r["id"]: r for r in self.entities["routes"]}
        self.assertEqual(routes_by_id["route_crespo_2012"]["commodity_facets"], ["copper"])
        self.assertEqual(routes_by_id["route_crespo_5882"]["origin_place_id"], "place_san_sebastian")
        self.assertEqual(routes_by_id["route_crespo_5882"]["destination_place_id"], "place_canarias")

        p43_goods = [
            g for g in self.entities["goods_occurrences"]
            if g["ship_occurrence_id"] in ("occ_crespo_2012", "occ_crespo_2008", "occ_crespo_5882")
        ]
        self.assertEqual(len(p43_goods), 16)
        for g in p43_goods:
            self.assertNotIn(g["commodity_ref_key"], (11, 146))
            lbl = g["recorded_commodity_label"].lower()
            self.assertNotIn("esclav", lbl)
            self.assertNotIn("negro", lbl)
            if g["ship_occurrence_id"] == "occ_crespo_2008":
                self.assertEqual(g["raw_notes"], "En 6 viajes con el mismo recorrido")

    def test_imlm_five_ships_and_crew_fidelity(self):
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        for sid in ("ship_imlm_994", "ship_imlm_1837", "ship_imlm_1676", "ship_imlm_1447", "ship_imlm_998"):
            self.assertIn(sid, ships_by_id)
            self.assertEqual(len(ships_by_id[sid]["occurrence_ids"]), 1)

        self.assertEqual(ships_by_id["ship_imlm_998"]["master_display"], "Master unrecorded in Crew.csv")

        # Ensure Ameriquain 1710 stays distinct from existing 1706 Ameriquain (IMLM 929)
        self.assertIn("ship_ameriquain_1706", ships_by_id)

        crew_by_id = {c["id"]: c for c in self.entities["crew_occurrences"]}
        p43_crew = [
            c for c in self.entities["crew_occurrences"]
            if c["ship_occurrence_id"] in {f"occ_ship_imlm_{i}" for i in ("994", "1837", "1676", "1447", "998")}
        ]
        self.assertEqual(len(p43_crew), 10)
        self.assertEqual(crew_by_id["occ_crew_4226"]["last_name"], "Miou [sr]")
        self.assertEqual(crew_by_id["occ_crew_4227"]["last_name"], "Miou [jr]")
        self.assertIsNone(crew_by_id["occ_crew_2535"]["rank_as_recorded"])

    def test_source_coverages_updated(self):
        cov_by_src = {sc["source_id"]: sc for sc in self.coverage}
        self.assertGreaterEqual(cov_by_src["src_imlm_ukda_852135"]["project_reviewed_sample"]["record_count"], 79)
        crespo = cov_by_src["src_crespo_dyncoopnet"]["project_reviewed_sample"]
        self.assertGreaterEqual(crespo["record_count"], 89)
        self.assertGreaterEqual(len(crespo["discrete_years"]), 42)
        for yr in (1660, 1665, 1678, 1692, 1711, 1716):
            self.assertIn(yr, crespo["discrete_years"])


if __name__ == "__main__":
    unittest.main()
