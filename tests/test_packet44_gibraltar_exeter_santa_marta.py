#!/usr/bin/env python3
"""
tests/test_packet44_gibraltar_exeter_santa_marta.py
Regression invariants for Packet 44 (Corpus 2.13.0):
1. Corpus 2.13.0 counts (191 ships, 201 ship_occurrences, 132 persons, 205 crew_occurrences,
   477 goods_occurrences, 22 convoys, 61 places, 166 routes, 98 display_edges).
2. Canonical mapped places: place_gibraltar (LUGARES 397, 17 baseline records),
   place_exeter (LUGARES 352, 12 baseline records; Topsham excluded),
   place_santa_marta (LUGARES 851, 5 baseline records).
3. convoy_crespo_flota_143 (Galeones de 1695) & convoy_crespo_flota_156 (Flota de 1668)
   keep destination_place_id=None for regional Tierra Firme / Nueva España;
   6203, 6206, 6362, 6365 link to their convoys; FLOTA 82 remains carrier classification only.
4. San Antonio de Padua (1660) connects 5882 (documented_identity) + 7127 + 7128 (probable_match)
   across San Sebastián -> Canarias -> Santa Marta -> San Sebastián; Plimstock (1528) preserves
   summary ('1000 fanegas de Harina') vs itemized MERCANCIAS 3749 (100 Fanega) verbatim;
   9 itemized MERCANCIAS rows contain zero enslaved-person keys.
5. Five UKDA 852135 ships (1700, 2049, 1150, 1834, 2113) with 12 verbatim Crew.csv rows
   (preserving 4299 'Cross' signature, 5030/5032 prisoner ranks, 5029 CrewRelSkip='No data on form'),
   and updated source_coverages.
"""

import json
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_DATA = os.path.join(ROOT, "public", "data")


class TestPacket44GibraltarExeterSantaMarta(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(PUBLIC_DATA, "manifest.json"), "r", encoding="utf-8") as f:
            cls.manifest = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "entities.json"), "r", encoding="utf-8") as f:
            cls.entities = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "coverage.json"), "r", encoding="utf-8") as f:
            cls.coverage = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "dataset_context.json"), "r", encoding="utf-8") as f:
            cls.ds_ctx = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "sources.json"), "r", encoding="utf-8") as f:
            cls.sources = json.load(f)

    def test_corpus_2_13_0_counts(self):
        v_tuple = tuple(int(x) for x in self.manifest["version"].split("."))
        self.assertGreaterEqual(v_tuple, (2, 13, 0))
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 191)
        self.assertGreaterEqual(c["ship_occurrences"], 201)
        self.assertGreaterEqual(c["persons"], 132)
        self.assertGreaterEqual(c["crew_occurrences"], 205)
        self.assertGreaterEqual(c["goods_occurrences"], 477)
        self.assertGreaterEqual(c["convoys"], 22)
        self.assertGreaterEqual(c["places"], 61)
        self.assertGreaterEqual(c["routes"], 166)
        self.assertGreaterEqual(c["display_edges"], 98)

    def test_three_places_dataset_context(self):
        gib = self.ds_ctx["places"]["place_gibraltar"]
        self.assertEqual(gib["status"], "mapped")
        self.assertEqual(gib["crespo_lugar_id"], 397)
        self.assertEqual(gib["periods"]["all"]["total_records"], 17)
        self.assertEqual(gib["periods"]["all"]["records_with_origin"], 3)
        self.assertEqual(gib["periods"]["all"]["records_with_destination"], 14)

        ex = self.ds_ctx["places"]["place_exeter"]
        self.assertEqual(ex["status"], "mapped")
        self.assertEqual(ex["crespo_lugar_id"], 352)
        self.assertEqual(ex["periods"]["all"]["total_records"], 12)
        self.assertEqual(ex["periods"]["all"]["records_with_origin"], 3)
        self.assertEqual(ex["periods"]["all"]["records_with_destination"], 9)

        sm = self.ds_ctx["places"]["place_santa_marta"]
        self.assertEqual(sm["status"], "mapped")
        self.assertEqual(sm["crespo_lugar_id"], 851)
        self.assertEqual(sm["periods"]["all"]["total_records"], 5)
        self.assertEqual(sm["periods"]["all"]["records_with_origin"], 1)
        self.assertEqual(sm["periods"]["all"]["records_with_destination"], 4)

    def test_convoys_crespo_ships_san_antonio_and_goods_ethics(self):
        convoys_by_id = {cv["id"]: cv for cv in self.entities["convoys"]}
        self.assertNotIn("convoy_crespo_flota_82", convoys_by_id)

        fl143 = convoys_by_id["convoy_crespo_flota_143"]
        self.assertEqual(fl143["canonical_title"], "Galeones de 1695")
        self.assertEqual(fl143["origin_place_id"], "place_cadiz")
        self.assertIsNone(fl143["destination_place_id"])

        fl156 = convoys_by_id["convoy_crespo_flota_156"]
        self.assertEqual(fl156["canonical_title"], "Flota de 1668")
        self.assertEqual(fl156["origin_place_id"], "place_cadiz")
        self.assertIsNone(fl156["destination_place_id"])

        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        san = ships_by_id["ship_san_antonio_de_padua_1660"]
        self.assertEqual(san["evidence_state"], "probable_match")
        self.assertEqual(san["occurrence_ids"], ["occ_crespo_5882", "occ_crespo_7127", "occ_crespo_7128"])

        routes_by_id = {r["id"]: r for r in self.entities["routes"]}
        self.assertEqual(routes_by_id["route_crespo_7127"]["origin_place_id"], "place_canarias")
        self.assertEqual(routes_by_id["route_crespo_7127"]["destination_place_id"], "place_santa_marta")
        self.assertEqual(routes_by_id["route_crespo_7128"]["origin_place_id"], "place_santa_marta")
        self.assertEqual(routes_by_id["route_crespo_7128"]["destination_place_id"], "place_san_sebastian")

        occs_by_id = {o["id"]: o for o in self.entities["ship_occurrences"]}
        self.assertEqual(occs_by_id["occ_crespo_1528"]["recorded_goods_summary"], "1000 fanegas de Harina")
        self.assertEqual(occs_by_id["occ_crespo_6203"]["fleet_convoy"]["convoy_id"], "convoy_crespo_flota_143")
        self.assertEqual(occs_by_id["occ_crespo_6362"]["fleet_convoy"]["convoy_id"], "convoy_crespo_flota_156")

        p44_occs = {
            "occ_crespo_1528", "occ_crespo_1567", "occ_crespo_1912",
            "occ_crespo_2018", "occ_crespo_1535", "occ_crespo_1915", "occ_crespo_7127",
        }
        p44_goods = [g for g in self.entities["goods_occurrences"] if g["ship_occurrence_id"] in p44_occs]
        self.assertEqual(len(p44_goods), 9)
        goods_by_id = {g["id"]: g for g in p44_goods}
        self.assertEqual(goods_by_id["occ_goods_crespo_3749"]["raw_quantity"], 100)
        self.assertEqual(goods_by_id["occ_goods_crespo_1083"]["recorded_commodity_label"], "Cálicos procedentes de la India.")
        self.assertIsNone(goods_by_id["occ_goods_crespo_1083"]["commodity_facet"])
        self.assertEqual(goods_by_id["occ_goods_crespo_523"]["recorded_commodity_label"], "Caña (no de azúcar, caña normal)")

        for g in p44_goods:
            self.assertNotIn(g["commodity_ref_key"], (11, 146))
            lbl = g["recorded_commodity_label"].lower()
            self.assertNotIn("esclav", lbl)
            self.assertNotIn("negro", lbl)

    def test_imlm_five_ships_and_crew_fidelity(self):
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        for sid in ("ship_imlm_1700", "ship_imlm_2049", "ship_imlm_1150", "ship_imlm_1834", "ship_imlm_2113"):
            self.assertIn(sid, ships_by_id)
            self.assertEqual(len(ships_by_id[sid]["occurrence_ids"]), 1)

        self.assertEqual(ships_by_id["ship_imlm_1834"]["master_display"], "Gabriell Button")
        self.assertEqual(ships_by_id["ship_imlm_2113"]["master_display"], "Joseph Perdurand")
        self.assertEqual(ships_by_id["ship_imlm_2049"]["master_display"], "Master unrecorded in Crew.csv")

        crew_by_id = {c["id"]: c for c in self.entities["crew_occurrences"]}
        p44_crew = [
            c for c in self.entities["crew_occurrences"]
            if c["ship_occurrence_id"] in {f"occ_ship_imlm_{i}" for i in ("1700", "2049", "1150", "1834", "2113")}
        ]
        self.assertEqual(len(p44_crew), 12)
        self.assertEqual(crew_by_id["occ_crew_4298"]["rank_as_recorded"], "pillot")
        self.assertEqual(crew_by_id["occ_crew_4299"]["signature_recorded"], "Cross")
        self.assertEqual(crew_by_id["occ_crew_5030"]["rank_as_recorded"], "mate [prisoner]")
        self.assertEqual(crew_by_id["occ_crew_5032"]["rank_as_recorded"], "supercargo [Prisoner]")
        self.assertEqual(crew_by_id["occ_crew_5029"]["rank_as_recorded"], "master")

    def test_source_coverages_updated(self):
        cov_by_src = {sc["source_id"]: sc for sc in self.coverage}
        self.assertGreaterEqual(cov_by_src["src_imlm_ukda_852135"]["project_reviewed_sample"]["record_count"], 84)
        crespo = cov_by_src["src_crespo_dyncoopnet"]["project_reviewed_sample"]
        self.assertGreaterEqual(crespo["record_count"], 101)
        for yr in (1660, 1668, 1695, 1709, 1715, 1716, 1718, 1726, 1730):
            self.assertIn(yr, crespo["discrete_years"])


if __name__ == "__main__":
    unittest.main()
