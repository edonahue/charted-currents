#!/usr/bin/env python3
"""
tests/test_packet49_orinoco_bayamo_santona.py
Regression invariants for Packet 49 (Corpus 2.18.0):
1. Corpus 2.18.0 counts (>=276 ships, 300 ship_occurrences, 194 persons, 269 crew_occurrences,
   495 goods_occurrences, 32 convoys, 76 places, 254 routes, 153 display_edges).
2. Canonical mapped places: place_orinoco (LUGARES 698, 4 baseline records),
   place_bayamo (LUGARES 121, 3 baseline records), place_santona (LUGARES 860, 3 baseline records).
3. convoy_crespo_flota_142 (Galeones de 1690, 1689–1690, 19 linked rows, destination_place_id=None)
   & convoy_crespo_flota_163 (Flota de 1683, 1682–1683, 14 linked rows, destination_place_id=None, DESTINO2='195').
4. Multi-leg probable_match ships: El Pabo (3370+7074, raw 'Margarota'), El Rey David ? (3371+7914),
   El Pavon (3369+7533, 1665 capture with Class C INCIDENCIA 2, route_crespo_7533 omitted for unmapped 1328).
5. Six itemized MERCANCIAS rows (3764–3766 on 3369 preserving raw 0 on 3765/3766 and specie facet on Plata;
   1457, 3794, 2715 on 1568–1570 with Class C commodity & measure assertions; 0 enslaved keys 11/146).
6. Homonym disambiguation: Juan Luis García de Villalobos (1690 vs 1695), San Ignacio y San Francisco Javier
   (1682 vs 1729), Jesús Nazareno (1689 vs 1706 & 1730), and verbatim 'N.S. de ?' (1569).
7. Five UKDA 852135 ships (907, 1050, 1040, 1126, 1121) + 17 Crew.csv rows + 5 masters;
   source_coverages (109 UKDA, 175 Crespo across 60 discrete years including 1682, 1689, 1690).
"""

import json
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_DATA = os.path.join(ROOT, "public", "data")


class TestPacket49OrinocoBayamoSantona(unittest.TestCase):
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

    def test_corpus_2_18_0_counts(self):
        v_tuple = tuple(int(x) for x in self.manifest["version"].split("."))
        self.assertGreaterEqual(v_tuple, (2, 18, 0))
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 276)
        self.assertGreaterEqual(c["ship_occurrences"], 300)
        self.assertGreaterEqual(c["persons"], 194)
        self.assertGreaterEqual(c["crew_occurrences"], 269)
        self.assertGreaterEqual(c["goods_occurrences"], 495)
        self.assertGreaterEqual(c["convoys"], 32)
        self.assertGreaterEqual(c["places"], 76)
        self.assertGreaterEqual(c["routes"], 254)
        self.assertGreaterEqual(c["display_edges"], 153)

    def test_three_places_dataset_context(self):
        ori = self.ds_ctx["places"]["place_orinoco"]
        self.assertEqual(ori["status"], "mapped")
        self.assertEqual(ori["crespo_lugar_id"], 698)
        self.assertEqual(ori["periods"]["all"]["total_records"], 4)
        self.assertEqual(ori["periods"]["all"]["records_with_origin"], 2)
        self.assertEqual(ori["periods"]["all"]["records_with_destination"], 2)

        bay = self.ds_ctx["places"]["place_bayamo"]
        self.assertEqual(bay["status"], "mapped")
        self.assertEqual(bay["crespo_lugar_id"], 121)
        self.assertEqual(bay["periods"]["all"]["total_records"], 3)
        self.assertEqual(bay["periods"]["all"]["records_with_origin"], 1)
        self.assertEqual(bay["periods"]["all"]["records_with_destination"], 2)

        san = self.ds_ctx["places"]["place_santona"]
        self.assertEqual(san["status"], "mapped")
        self.assertEqual(san["crespo_lugar_id"], 860)
        self.assertEqual(san["periods"]["all"]["total_records"], 3)
        self.assertEqual(san["periods"]["all"]["records_with_origin"], 3)
        self.assertEqual(san["periods"]["all"]["records_with_destination"], 0)

    def test_convoys_multi_leg_goods_and_disambiguation(self):
        convoys_by_id = {cv["id"]: cv for cv in self.entities["convoys"]}
        fl142 = convoys_by_id["convoy_crespo_flota_142"]
        self.assertEqual(fl142["canonical_title"], "Galeones de 1690")
        self.assertIsNone(fl142["destination_place_id"])
        self.assertEqual(fl142["dataset_linked_navio_row_count"], 19)

        fl163 = convoys_by_id["convoy_crespo_flota_163"]
        self.assertEqual(fl163["canonical_title"], "Flota de 1683")
        self.assertIsNone(fl163["destination_place_id"])
        self.assertEqual(fl163["dataset_linked_navio_row_count"], 14)
        self.assertIn("195", fl163["notes_raw"])

        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        pabo = ships_by_id["ship_el_pabo_1664"]
        self.assertEqual(pabo["evidence_state"], "probable_match")
        self.assertEqual(pabo["occurrence_ids"], ["occ_crespo_3370", "occ_crespo_7074"])
        self.assertIn("Margarota", pabo["notes"])

        rd = ships_by_id["ship_el_rey_david_1664"]
        self.assertEqual(rd["evidence_state"], "probable_match")
        self.assertEqual(rd["canonical_name"], "El Rey David ? (1664)")
        self.assertEqual(rd["occurrence_ids"], ["occ_crespo_3371", "occ_crespo_7914"])

        pav = ships_by_id["ship_el_pavon_1664"]
        self.assertEqual(pav["evidence_state"], "probable_match")
        self.assertEqual(pav["occurrence_ids"], ["occ_crespo_3369", "occ_crespo_7533"])
        self.assertEqual(pav["capture_display"], "Capturado por los ingleses en 1665.")

        self.assertEqual(ships_by_id["ship_crespo_1569"]["canonical_name"], "N.S. de ? (1712)")
        self.assertIn("ship_jesus_nazareno_guadalupe_1706", ships_by_id)
        self.assertIn("ship_crespo_1690", ships_by_id)
        self.assertIn("ship_san_ignacio_y_san_francisco_javier_1729", ships_by_id)

        persons_by_id = {p["id"]: p for p in self.entities["persons"]}
        self.assertIn("person_juan_luis_garcia_de_villalobos_1690", persons_by_id)
        self.assertIn("person_juan_garcia_de_villalobos_1695", persons_by_id)

        route_ids = {r["id"] for r in self.entities["routes"]}
        self.assertIn("route_crespo_3369", route_ids)
        self.assertNotIn("route_crespo_7533", route_ids)
        for rid in ("route_crespo_3370", "route_crespo_7074", "route_crespo_3371", "route_crespo_7914", "route_crespo_1568", "route_crespo_1569", "route_crespo_1570"):
            self.assertIn(rid, route_ids)

        goods_by_id = {g["id"]: g for g in self.entities["goods_occurrences"]}
        for gid in ("occ_goods_crespo_3764", "occ_goods_crespo_3765", "occ_goods_crespo_3766", "occ_goods_crespo_1457", "occ_goods_crespo_3794", "occ_goods_crespo_2715"):
            self.assertIn(gid, goods_by_id)
            self.assertNotIn(goods_by_id[gid]["commodity_ref_key"], (11, 146))
        self.assertEqual(goods_by_id["occ_goods_crespo_3764"]["raw_quantity"], 10000)
        self.assertEqual(goods_by_id["occ_goods_crespo_3765"]["raw_quantity"], 0)
        self.assertIsNone(goods_by_id["occ_goods_crespo_3765"]["recorded_measure_label"])
        self.assertEqual(goods_by_id["occ_goods_crespo_3765"]["commodity_facet"], "specie")
        self.assertEqual(goods_by_id["occ_goods_crespo_3766"]["raw_quantity"], 0)
        self.assertIsNone(goods_by_id["occ_goods_crespo_3766"]["recorded_measure_label"])
        self.assertEqual(goods_by_id["occ_goods_crespo_1457"]["recorded_measure_label"], "Pieza")
        self.assertEqual(goods_by_id["occ_goods_crespo_3794"]["raw_quantity"], 103000)
        self.assertEqual(goods_by_id["occ_goods_crespo_2715"]["raw_quantity"], 30000)

    def test_imlm_five_ships_and_crew_fidelity(self):
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        for sid in ("ship_imlm_907", "ship_imlm_1050", "ship_imlm_1040", "ship_imlm_1126", "ship_imlm_1121"):
            self.assertIn(sid, ships_by_id)
            self.assertEqual(len(ships_by_id[sid]["occurrence_ids"]), 1)

        self.assertEqual(ships_by_id["ship_imlm_907"]["master_display"], "Antonio Ferro")
        self.assertEqual(ships_by_id["ship_imlm_1050"]["master_display"], "Flore Marce")
        self.assertEqual(ships_by_id["ship_imlm_1040"]["master_display"], "Joannye D'Yos")
        self.assertEqual(ships_by_id["ship_imlm_1126"]["master_display"], "Henry de Flair")
        self.assertEqual(ships_by_id["ship_imlm_1121"]["master_display"], "Hendrick Ovesen")

        p49_crew = [
            c for c in self.entities["crew_occurrences"]
            if c["ship_occurrence_id"] in {f"occ_ship_imlm_{i}" for i in ("907", "1050", "1040", "1126", "1121")}
        ]
        self.assertEqual(len(p49_crew), 17)

    def test_source_coverages_updated(self):
        cov_by_src = {sc["source_id"]: sc for sc in self.coverage}
        self.assertGreaterEqual(cov_by_src["src_imlm_ukda_852135"]["project_reviewed_sample"]["record_count"], 109)
        crespo = cov_by_src["src_crespo_dyncoopnet"]["project_reviewed_sample"]
        self.assertGreaterEqual(crespo["record_count"], 175)
        self.assertGreaterEqual(len(crespo["discrete_years"]), 60)
        for yr in (1682, 1689, 1690):
            self.assertIn(yr, crespo["discrete_years"])


if __name__ == "__main__":
    unittest.main()
