#!/usr/bin/env python3
"""
tests/test_packet45_tenerife_malaga_southampton.py
Regression invariants for Packet 45 (Corpus 2.14.0):
1. Corpus 2.14.0 counts (206 ships, 217 ship_occurrences, 142 persons, 215 crew_occurrences,
   484 goods_occurrences, 24 convoys, 64 places, 182 routes, 107 display_edges).
2. Canonical mapped places: place_santa_cruz_de_tenerife (LUGARES 847, 6 baseline records),
   place_malaga (LUGARES 579, 5 baseline records), place_southampton (LUGARES 890, 11 baseline records).
3. convoy_crespo_flota_157 (Flota de 1670) & convoy_crespo_flota_162 (Flota de 1680)
   keep destination_place_id=None for regional Nueva España; FLOTA 82 remains carrier-only.
4. Sapha Gally (2009) preserves summary ('265 pieles') vs itemized 3676 (2650 Unidades) verbatim;
   La Fortuna (1661) links 3330 + 7863 via probable_match across Amsterdam -> Santa Cruz de Tenerife -> La Guaira;
   7 itemized MERCANCIAS rows use Class C relational assertions and zero enslaved keys.
5. Five UKDA 852135 ships (1353, 1599, 2022, 1832, 1658) preserve 10 verbatim Crew.csv rows
   and updated source_coverages (89 UKDA, 112 Crespo discrete records).
"""

import json
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_DATA = os.path.join(ROOT, "public", "data")


class TestPacket45TenerifeMalagaSouthampton(unittest.TestCase):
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

    def test_corpus_2_14_0_counts(self):
        v_tuple = tuple(int(x) for x in self.manifest["version"].split("."))
        self.assertGreaterEqual(v_tuple, (2, 14, 0))
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 206)
        self.assertGreaterEqual(c["ship_occurrences"], 217)
        self.assertGreaterEqual(c["persons"], 142)
        self.assertGreaterEqual(c["crew_occurrences"], 215)
        self.assertGreaterEqual(c["goods_occurrences"], 484)
        self.assertGreaterEqual(c["convoys"], 24)
        self.assertGreaterEqual(c["places"], 64)
        self.assertGreaterEqual(c["routes"], 182)
        self.assertGreaterEqual(c["display_edges"], 107)

    def test_three_places_dataset_context(self):
        ten = self.ds_ctx["places"]["place_santa_cruz_de_tenerife"]
        self.assertEqual(ten["status"], "mapped")
        self.assertEqual(ten["crespo_lugar_id"], 847)
        self.assertEqual(ten["periods"]["all"]["total_records"], 6)
        self.assertEqual(ten["periods"]["all"]["records_with_origin"], 4)
        self.assertEqual(ten["periods"]["all"]["records_with_destination"], 2)

        mal = self.ds_ctx["places"]["place_malaga"]
        self.assertEqual(mal["status"], "mapped")
        self.assertEqual(mal["crespo_lugar_id"], 579)
        self.assertEqual(mal["periods"]["all"]["total_records"], 5)
        self.assertEqual(mal["periods"]["all"]["records_with_origin"], 1)
        self.assertEqual(mal["periods"]["all"]["records_with_destination"], 4)

        sou = self.ds_ctx["places"]["place_southampton"]
        self.assertEqual(sou["status"], "mapped")
        self.assertEqual(sou["crespo_lugar_id"], 890)
        self.assertEqual(sou["periods"]["all"]["total_records"], 11)
        self.assertEqual(sou["periods"]["all"]["records_with_origin"], 0)
        self.assertEqual(sou["periods"]["all"]["records_with_destination"], 11)

    def test_convoys_la_fortuna_sapha_gally_and_goods_ethics(self):
        convoys_by_id = {cv["id"]: cv for cv in self.entities["convoys"]}
        self.assertNotIn("convoy_crespo_flota_82", convoys_by_id)

        fl157 = convoys_by_id["convoy_crespo_flota_157"]
        self.assertEqual(fl157["canonical_title"], "Flota de 1670")
        self.assertIsNone(fl157["destination_place_id"])

        fl162 = convoys_by_id["convoy_crespo_flota_162"]
        self.assertEqual(fl162["canonical_title"], "Flota de 1680")
        self.assertIsNone(fl162["destination_place_id"])

        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        self.assertIsNone(ships_by_id["ship_crespo_2009"]["capture_display"])
        self.assertIn("Safi", ships_by_id["ship_crespo_2009"]["notes"])
        fortuna = ships_by_id["ship_la_fortuna_1661"]
        self.assertEqual(fortuna["evidence_state"], "probable_match")
        self.assertEqual(fortuna["occurrence_ids"], ["occ_crespo_3330", "occ_crespo_7863"])

        occs_by_id = {o["id"]: o for o in self.entities["ship_occurrences"]}
        self.assertIn("265 pieles", occs_by_id["occ_crespo_2009"]["recorded_goods_summary"])

        p45_goods = [
            g for g in self.entities["goods_occurrences"]
            if g["ship_occurrence_id"] in ("occ_crespo_2009", "occ_crespo_1989", "occ_crespo_2016")
        ]
        self.assertEqual(len(p45_goods), 7)
        goods_by_id = {g["id"]: g for g in p45_goods}
        self.assertEqual(goods_by_id["occ_goods_crespo_3676"]["raw_quantity"], 2650)
        for g in p45_goods:
            self.assertNotIn(g["commodity_ref_key"], (11, 146))
            lbl = g["recorded_commodity_label"].lower()
            self.assertNotIn("esclav", lbl)
            self.assertNotIn("negro", lbl)

    def test_imlm_five_ships_and_crew_fidelity(self):
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        for sid in ("ship_imlm_1353", "ship_imlm_1599", "ship_imlm_2022", "ship_imlm_1832", "ship_imlm_1658"):
            self.assertIn(sid, ships_by_id)
            self.assertEqual(len(ships_by_id[sid]["occurrence_ids"]), 1)

        self.assertIn("ship_two_brothers_of_bordeaux_1702", ships_by_id)
        self.assertEqual(ships_by_id["ship_imlm_1353"]["master_display"], "Master unrecorded in Crew.csv")
        self.assertEqual(ships_by_id["ship_imlm_1599"]["master_display"], "Angelo Brugo")

        crew_by_id = {c["id"]: c for c in self.entities["crew_occurrences"]}
        p45_crew = [
            c for c in self.entities["crew_occurrences"]
            if c["ship_occurrence_id"] in {f"occ_ship_imlm_{i}" for i in ("1353", "1599", "2022", "1832", "1658")}
        ]
        self.assertEqual(len(p45_crew), 10)
        self.assertEqual(crew_by_id["occ_crew_3417"]["signature_recorded"], "Cross")
        self.assertEqual(crew_by_id["occ_crew_4175"]["signature_recorded"], "Mark")

    def test_source_coverages_updated(self):
        cov_by_src = {sc["source_id"]: sc for sc in self.coverage}
        self.assertGreaterEqual(cov_by_src["src_imlm_ukda_852135"]["project_reviewed_sample"]["record_count"], 89)
        crespo = cov_by_src["src_crespo_dyncoopnet"]["project_reviewed_sample"]
        self.assertGreaterEqual(crespo["record_count"], 112)
        for yr in (1661, 1670, 1680, 1709, 1712, 1719, 1720, 1723):
            self.assertIn(yr, crespo["discrete_years"])


if __name__ == "__main__":
    unittest.main()
