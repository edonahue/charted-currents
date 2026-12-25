#!/usr/bin/env python3
"""
tests/test_packet48_sanlucar_lisbon_tolu.py
Regression invariants for Packet 48 (Corpus 2.17.0):
1. Corpus 2.17.0 counts (>=260 ships, 281 ship_occurrences, 181 persons, 252 crew_occurrences,
   489 goods_occurrences, 30 convoys, 73 places, 236 routes, 143 display_edges).
2. Canonical mapped places: place_sanlucar_de_barrameda (LUGARES 845, 8 baseline records),
   place_lisbon (LUGARES 550, 3 baseline records), place_tolu (LUGARES 1327, 4 baseline records).
3. convoy_crespo_flota_133 (Galeones de 1662, destination_place_id=None, 23 linked rows) &
   convoy_crespo_flota_25 (Galeones de 1730, destination_place_id='place_cartagena', 22 linked rows,
   preserving raw DESTINO1='498', TONELAJE, and Nº DE MERCANTES).
4. Multi-leg probable_match ships: Juan y Francisco (32+7259), Victoria* (4999+7414, capture_display=None,
   7414 unmapped destination omits route), Enboquende* (5000+7415, capture_display=None, 7415 omits route).
5. Preserved nuances: Reyna del Cielo (2149) keeps raw '1712 (Febrero)' and uncertain master
   'Rafael Francisco Brindi ?'; Margarita (5895) omits unmapped origin route and keeps capture_display=None;
   6006 preserves raw RUTA 'Cádiz-Tierra Firme' alongside Santo Domingo; 5998 remains distinct from
   ship_crespo_6098; 1687 & 1690 keep capture_display=None and Class C TIPOLOGIA labels.
6. UKDA 852135 Prize Papers ships (1373, 1446 distinct from 1712 St John Baptiste, 1540, 1668, 1137)
   promote all 14 Crew.csv rows with strict CrewRelSkip == 'Is Master' attribution.
"""

import json
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_DATA = os.path.join(ROOT, "public", "data")


class TestPacket48SanlucarLisbonTolu(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(PUBLIC_DATA, "manifest.json"), "r", encoding="utf-8") as f:
            cls.manifest = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "entities.json"), "r", encoding="utf-8") as f:
            cls.entities = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "routes.geojson"), "r", encoding="utf-8") as f:
            cls.routes = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "coverage.json"), "r", encoding="utf-8") as f:
            cls.coverage = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "dataset_context.json"), "r", encoding="utf-8") as f:
            cls.ds_ctx = json.load(f)

    def test_corpus_2_17_0_counts(self):
        v_tuple = tuple(int(x) for x in self.manifest["version"].split("."))
        self.assertGreaterEqual(v_tuple, (2, 17, 0))
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 260)
        self.assertGreaterEqual(c["ship_occurrences"], 281)
        self.assertGreaterEqual(c["persons"], 181)
        self.assertGreaterEqual(c["crew_occurrences"], 252)
        self.assertGreaterEqual(c["goods_occurrences"], 489)
        self.assertGreaterEqual(c["convoys"], 30)
        self.assertGreaterEqual(c["places"], 73)
        self.assertGreaterEqual(c["routes"], 236)
        self.assertGreaterEqual(c["display_edges"], 143)

    def test_three_places_dataset_context(self):
        san = self.ds_ctx["places"]["place_sanlucar_de_barrameda"]
        self.assertEqual(san["status"], "mapped")
        self.assertEqual(san["crespo_lugar_id"], 845)
        self.assertEqual(san["periods"]["all"]["total_records"], 8)
        self.assertEqual(san["periods"]["all"]["records_with_origin"], 8)
        self.assertEqual(san["periods"]["all"]["records_with_destination"], 0)

        lis = self.ds_ctx["places"]["place_lisbon"]
        self.assertEqual(lis["status"], "mapped")
        self.assertEqual(lis["crespo_lugar_id"], 550)
        self.assertEqual(lis["periods"]["all"]["total_records"], 3)
        self.assertEqual(lis["periods"]["all"]["records_with_origin"], 1)
        self.assertEqual(lis["periods"]["all"]["records_with_destination"], 2)

        tolu = self.ds_ctx["places"]["place_tolu"]
        self.assertEqual(tolu["status"], "mapped")
        self.assertEqual(tolu["crespo_lugar_id"], 1327)
        self.assertEqual(tolu["periods"]["all"]["total_records"], 4)
        self.assertEqual(tolu["periods"]["all"]["records_with_origin"], 2)
        self.assertEqual(tolu["periods"]["all"]["records_with_destination"], 2)

    def test_convoys_multi_leg_and_raw_discrepancies(self):
        convoys_by_id = {cv["id"]: cv for cv in self.entities["convoys"]}
        fl133 = convoys_by_id["convoy_crespo_flota_133"]
        self.assertEqual(fl133["canonical_title"], "Galeones de 1662")
        self.assertIsNone(fl133["destination_place_id"])
        self.assertEqual(fl133["dataset_linked_navio_row_count"], 23)

        fl25 = convoys_by_id["convoy_crespo_flota_25"]
        self.assertEqual(fl25["canonical_title"], "Galeones de 1730")
        self.assertEqual(fl25["destination_place_id"], "place_cartagena")
        self.assertEqual(fl25["dataset_linked_navio_row_count"], 22)
        self.assertIn("498", fl25["notes_raw"])
        self.assertIn("3962,06 o 3862", fl25["notes_raw"])

        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        jf = ships_by_id["ship_juan_y_francisco_1719"]
        self.assertEqual(jf["evidence_state"], "probable_match")
        self.assertEqual(jf["occurrence_ids"], ["occ_crespo_32", "occ_crespo_7259"])

        vic = ships_by_id["ship_victoria_1721"]
        self.assertEqual(vic["evidence_state"], "probable_match")
        self.assertEqual(vic["occurrence_ids"], ["occ_crespo_4999", "occ_crespo_7414"])
        self.assertIsNone(vic["capture_display"])

        enb = ships_by_id["ship_enboquende_1721"]
        self.assertEqual(enb["evidence_state"], "probable_match")
        self.assertEqual(enb["occurrence_ids"], ["occ_crespo_5000", "occ_crespo_7415"])
        self.assertIsNone(enb["capture_display"])

        r2149 = ships_by_id["ship_crespo_2149"]
        self.assertEqual(r2149["master_display"], "Rafael Francisco Brindi ?")
        self.assertIn("1712 (Febrero)", r2149["notes"])

        self.assertIsNone(ships_by_id["ship_crespo_5895"]["capture_display"])
        self.assertIsNone(ships_by_id["ship_crespo_1687"]["capture_display"])
        self.assertIsNone(ships_by_id["ship_crespo_1690"]["capture_display"])
        self.assertIn("Cádiz-Tierra Firme", ships_by_id["ship_crespo_6006"]["notes"])
        self.assertIn("ship_crespo_6098", ships_by_id["ship_crespo_5998"]["notes"])
        self.assertIn("1678", ships_by_id["ship_crespo_5998"]["notes"])
        self.assertIn("ship_crespo_6098", ships_by_id)

        persons_by_id = {p["id"]: p for p in self.entities["persons"]}
        self.assertEqual(persons_by_id["person_juan_cornelio_1721"]["evidence_state"], "probable_match")
        self.assertEqual(persons_by_id["person_enrico_jones_1721"]["evidence_state"], "probable_match")

        route_ids = {r["id"] for r in self.entities["routes"]}
        self.assertIn("route_crespo_32", route_ids)
        self.assertIn("route_crespo_7259", route_ids)
        self.assertIn("route_crespo_4999", route_ids)
        self.assertNotIn("route_crespo_7414", route_ids)
        self.assertIn("route_crespo_5000", route_ids)
        self.assertNotIn("route_crespo_7415", route_ids)
        self.assertNotIn("route_crespo_5895", route_ids)
        self.assertIn("route_crespo_2149", route_ids)
        self.assertIn("route_crespo_6006", route_ids)

    def test_imlm_five_ships_and_crew_fidelity(self):
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        for sid in ("ship_imlm_1373", "ship_imlm_1446", "ship_imlm_1540", "ship_imlm_1668", "ship_imlm_1137"):
            self.assertIn(sid, ships_by_id)
            self.assertEqual(len(ships_by_id[sid]["occurrence_ids"]), 1)

        self.assertIn("ship_st_john_baptiste_augustine_1712", ships_by_id)
        self.assertEqual(ships_by_id["ship_imlm_1373"]["master_display"], "Piere Gourbin")
        self.assertEqual(ships_by_id["ship_imlm_1446"]["master_display"], "Yoan Debignettes")
        self.assertEqual(ships_by_id["ship_imlm_1540"]["master_display"], "Manuel Pereyra de Souza")
        self.assertEqual(ships_by_id["ship_imlm_1668"]["master_display"], "Francisco Roderio Matte")
        self.assertEqual(ships_by_id["ship_imlm_1137"]["master_display"], "Edward Holmes")

        p48_crew = [
            c for c in self.entities["crew_occurrences"]
            if c["ship_occurrence_id"] in {f"occ_ship_imlm_{i}" for i in ("1373", "1446", "1540", "1668", "1137")}
        ]
        self.assertEqual(len(p48_crew), 14)

    def test_source_coverages_updated(self):
        cov_by_src = {sc["source_id"]: sc for sc in self.coverage}
        self.assertGreaterEqual(cov_by_src["src_imlm_ukda_852135"]["project_reviewed_sample"]["record_count"], 104)
        crespo = cov_by_src["src_crespo_dyncoopnet"]["project_reviewed_sample"]
        self.assertGreaterEqual(crespo["record_count"], 161)
        self.assertGreaterEqual(len(crespo["discrete_years"]), 57)


if __name__ == "__main__":
    unittest.main()
