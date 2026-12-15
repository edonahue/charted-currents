#!/usr/bin/env python3
"""
tests/test_packet47_hamburg_jersey_santiago.py
Regression invariants for Packet 47 (Corpus 2.16.0):
1. Corpus 2.16.0 counts (241 ships, 259 ship_occurrences, 164 persons, 238 crew_occurrences,
   489 goods_occurrences, 28 convoys, 70 places, 223 routes, 134 display_edges).
2. Canonical mapped places: place_hamburg (LUGARES 431, 6 baseline records),
   place_jersey (LUGARES 489, 6 baseline records), place_santiago_de_cuba (LUGARES 855, 4 baseline records).
3. convoy_crespo_flota_152 (Flota de 1662) & convoy_crespo_flota_170 (Flota de 1699)
   preserve destination_place_id=None for regional Nueva España destinations.
4. El Siervo volante (1713) links 7 + 7172 via probable_match; Nuestra Señora de los Remedios (1660) links
   7617 + 7618 with confiscation capture_display; Spanish Merchant (2002) preserves summary ('120000 castañas')
   vs MERCANCIAS 3931 (12000 Unidades Castañas) verbatim with Class C commodity & measure assertions.
5. Non-capture INCIDENCIAS on 6310 leaves capture_display=None; homonyms Diego Díaz Cano (1662 vs 1671)
   and Antonio de Ocampo (1699 vs 1692) remain distinct.
6. Five UKDA 852135 ships (1192, 1662, 1340, 1691, 1861) preserve 11 verbatim Crew.csv rows, 5 masters,
   and updated source_coverages (99 UKDA, 144 Crespo discrete records, 57 discrete years).
"""

import json
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_DATA = os.path.join(ROOT, "public", "data")


class TestPacket47HamburgJerseySantiago(unittest.TestCase):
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

    def test_corpus_2_16_0_counts(self):
        v_tuple = tuple(int(x) for x in self.manifest["version"].split("."))
        self.assertGreaterEqual(v_tuple, (2, 16, 0))
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 241)
        self.assertGreaterEqual(c["ship_occurrences"], 259)
        self.assertGreaterEqual(c["persons"], 164)
        self.assertGreaterEqual(c["crew_occurrences"], 238)
        self.assertGreaterEqual(c["goods_occurrences"], 489)
        self.assertGreaterEqual(c["convoys"], 28)
        self.assertGreaterEqual(c["places"], 70)
        self.assertGreaterEqual(c["routes"], 223)
        self.assertGreaterEqual(c["display_edges"], 134)

    def test_three_places_dataset_context(self):
        ham = self.ds_ctx["places"]["place_hamburg"]
        self.assertEqual(ham["status"], "mapped")
        self.assertEqual(ham["crespo_lugar_id"], 431)
        self.assertEqual(ham["periods"]["all"]["total_records"], 6)
        self.assertEqual(ham["periods"]["all"]["records_with_origin"], 3)
        self.assertEqual(ham["periods"]["all"]["records_with_destination"], 3)

        jer = self.ds_ctx["places"]["place_jersey"]
        self.assertEqual(jer["status"], "mapped")
        self.assertEqual(jer["crespo_lugar_id"], 489)
        self.assertEqual(jer["periods"]["all"]["total_records"], 6)
        self.assertEqual(jer["periods"]["all"]["records_with_origin"], 6)
        self.assertEqual(jer["periods"]["all"]["records_with_destination"], 0)

        sc = self.ds_ctx["places"]["place_santiago_de_cuba"]
        self.assertEqual(sc["status"], "mapped")
        self.assertEqual(sc["crespo_lugar_id"], 855)
        self.assertEqual(sc["periods"]["all"]["total_records"], 4)
        self.assertEqual(sc["periods"]["all"]["records_with_origin"], 1)
        self.assertEqual(sc["periods"]["all"]["records_with_destination"], 3)

    def test_convoys_vessels_chestnuts_and_disambiguation(self):
        convoys_by_id = {cv["id"]: cv for cv in self.entities["convoys"]}
        fl152 = convoys_by_id["convoy_crespo_flota_152"]
        self.assertEqual(fl152["canonical_title"], "Flota de 1662")
        self.assertIsNone(fl152["destination_place_id"])
        fl170 = convoys_by_id["convoy_crespo_flota_170"]
        self.assertEqual(fl170["canonical_title"], "Flota de 1699")
        self.assertIsNone(fl170["destination_place_id"])

        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        sv = ships_by_id["ship_el_siervo_volante_1713"]
        self.assertEqual(sv["evidence_state"], "probable_match")
        self.assertEqual(sv["occurrence_ids"], ["occ_crespo_7", "occ_crespo_7172"])

        rem = ships_by_id["ship_nuestra_senora_de_los_remedios_1660"]
        self.assertEqual(rem["evidence_state"], "probable_match")
        self.assertEqual(rem["occurrence_ids"], ["occ_crespo_7617", "occ_crespo_7618"])
        self.assertIn("confiscado", rem["capture_display"])

        self.assertIsNone(ships_by_id["ship_crespo_6310"]["capture_display"])
        self.assertIn("destino final es Venezuela", ships_by_id["ship_crespo_6310"]["notes"])

        sm = ships_by_id["ship_crespo_2002"]
        self.assertIn("120000", sm["goods_summary_display"])
        self.assertIn("12000", sm["goods_summary_display"])

        p47_goods = [g for g in self.entities["goods_occurrences"] if g["ship_occurrence_id"] == "occ_crespo_2002"]
        self.assertEqual(len(p47_goods), 1)
        g = p47_goods[0]
        self.assertEqual(g["raw_quantity"], 12000)
        self.assertEqual(g["recorded_commodity_label"], "Castañas")
        self.assertEqual(g["recorded_measure_label"], "Unidades")
        self.assertNotIn(g["commodity_ref_key"], (11, 146))

        persons_by_id = {p["id"]: p for p in self.entities["persons"]}
        self.assertIn("person_diego_diaz_cano_1662", persons_by_id)
        self.assertIn("person_diego_diaz_cano_1671", persons_by_id)
        self.assertIn("person_antonio_de_ocampo_1692", persons_by_id)
        self.assertIn("person_antonio_de_ocampo_1699", persons_by_id)

    def test_imlm_five_ships_and_crew_fidelity(self):
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        for sid in ("ship_imlm_1192", "ship_imlm_1662", "ship_imlm_1340", "ship_imlm_1691", "ship_imlm_1861"):
            self.assertIn(sid, ships_by_id)
            self.assertEqual(len(ships_by_id[sid]["occurrence_ids"]), 1)

        self.assertEqual(ships_by_id["ship_imlm_1192"]["master_display"], "Jacob Barry")
        self.assertEqual(ships_by_id["ship_imlm_1861"]["master_display"], "Francisco La Quadra")

        p47_crew = [
            c for c in self.entities["crew_occurrences"]
            if c["ship_occurrence_id"] in {f"occ_ship_imlm_{i}" for i in ("1192", "1662", "1340", "1691", "1861")}
        ]
        self.assertEqual(len(p47_crew), 11)

    def test_source_coverages_updated(self):
        cov_by_src = {sc["source_id"]: sc for sc in self.coverage}
        self.assertGreaterEqual(cov_by_src["src_imlm_ukda_852135"]["project_reviewed_sample"]["record_count"], 99)
        crespo = cov_by_src["src_crespo_dyncoopnet"]["project_reviewed_sample"]
        self.assertGreaterEqual(crespo["record_count"], 144)
        self.assertGreaterEqual(len(crespo["discrete_years"]), 57)
        for yr in (1699, 1702, 1703, 1705, 1713, 1722):
            self.assertIn(yr, crespo["discrete_years"])


if __name__ == "__main__":
    unittest.main()
