#!/usr/bin/env python3
"""
tests/test_packet46_rio_hacha_margarita_rotterdam.py
Regression invariants for Packet 46 (Corpus 2.15.0):
1. Corpus 2.15.0 counts (222 ships, 238 ship_occurrences, 154 persons, 227 crew_occurrences,
   488 goods_occurrences, 26 convoys, 67 places, 202 routes, 121 display_edges).
2. Canonical mapped places: place_rio_hacha (LUGARES 797, 6 baseline records),
   place_margarita (LUGARES 592, 7 baseline records), place_rotterdam (LUGARES 809, 5 baseline records).
3. convoy_crespo_flota_131 (Galeones 1658) & convoy_crespo_flota_158 (Flota de 1671)
   preserve destination_place_id=None for regional Tierra Firme / Nueva España destinations.
4. Happy Return (1687) links 2522 + 7596 + 7597 via probable_match; Happy Return (1688) stays distinct
   with 7599 + 2523, no unmapped Penrys route line, and 4 MERCANCIAS rows (567–570) preserving raw '0' values
   and Class C commodity assertions without synthetic TIPOMEDIDA labels or enslaved keys.
5. Non-capture INCIDENCIAS 'Galeones de Azogue' (5959, 5960) leaves capture_display=None;
   San Diego (1663) preserves 7126 seizure capture_display and honest 5883-only FUENTE attribution;
   Andrés de Arroyo (1671) remains distinct from 1665 homonym.
6. Five UKDA 852135 Rotterdam-linked ships (973, 1122, 1186, 1265, 1417) preserve 12 verbatim Crew.csv rows
   and updated source_coverages (94 UKDA, 128 Crespo discrete records, 51 discrete years).
"""

import json
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_DATA = os.path.join(ROOT, "public", "data")


class TestPacket46RioHachaMargaritaRotterdam(unittest.TestCase):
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
        with open(os.path.join(PUBLIC_DATA, "routes.geojson"), "r", encoding="utf-8") as f:
            cls.routes = json.load(f)

    def test_corpus_2_15_0_counts(self):
        v_tuple = tuple(int(x) for x in self.manifest["version"].split("."))
        self.assertGreaterEqual(v_tuple, (2, 15, 0))
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 222)
        self.assertGreaterEqual(c["ship_occurrences"], 238)
        self.assertGreaterEqual(c["persons"], 154)
        self.assertGreaterEqual(c["crew_occurrences"], 227)
        self.assertGreaterEqual(c["goods_occurrences"], 488)
        self.assertGreaterEqual(c["convoys"], 26)
        self.assertGreaterEqual(c["places"], 67)
        self.assertGreaterEqual(c["routes"], 202)
        self.assertGreaterEqual(c["display_edges"], 121)

    def test_three_places_dataset_context(self):
        rh = self.ds_ctx["places"]["place_rio_hacha"]
        self.assertEqual(rh["status"], "mapped")
        self.assertEqual(rh["crespo_lugar_id"], 797)
        self.assertEqual(rh["periods"]["all"]["total_records"], 6)
        self.assertEqual(rh["periods"]["all"]["records_with_origin"], 2)
        self.assertEqual(rh["periods"]["all"]["records_with_destination"], 4)

        marg = self.ds_ctx["places"]["place_margarita"]
        self.assertEqual(marg["status"], "mapped")
        self.assertEqual(marg["crespo_lugar_id"], 592)
        self.assertEqual(marg["periods"]["all"]["total_records"], 7)
        self.assertEqual(marg["periods"]["all"]["records_with_origin"], 3)
        self.assertEqual(marg["periods"]["all"]["records_with_destination"], 4)

        rot = self.ds_ctx["places"]["place_rotterdam"]
        self.assertEqual(rot["status"], "mapped")
        self.assertEqual(rot["crespo_lugar_id"], 809)
        self.assertEqual(rot["periods"]["all"]["total_records"], 5)
        self.assertEqual(rot["periods"]["all"]["records_with_origin"], 3)
        self.assertEqual(rot["periods"]["all"]["records_with_destination"], 2)

    def test_convoys_happy_return_san_diego_goods_and_disambiguation(self):
        convoys_by_id = {cv["id"]: cv for cv in self.entities["convoys"]}
        fl131 = convoys_by_id["convoy_crespo_flota_131"]
        self.assertEqual(fl131["canonical_title"], "Galeones 1658")
        self.assertIsNone(fl131["destination_place_id"])
        fl158 = convoys_by_id["convoy_crespo_flota_158"]
        self.assertEqual(fl158["canonical_title"], "Flota de 1671")
        self.assertIsNone(fl158["destination_place_id"])

        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        self.assertIsNone(ships_by_id["ship_crespo_5959"]["capture_display"])
        self.assertIn("Galeones de Azogue", ships_by_id["ship_crespo_5959"]["notes"])
        self.assertIsNone(ships_by_id["ship_crespo_5960"]["capture_display"])
        self.assertIn("Galeones de Azogue", ships_by_id["ship_crespo_5960"]["notes"])

        sd = ships_by_id["ship_san_diego_1663"]
        self.assertEqual(sd["evidence_state"], "probable_match")
        self.assertEqual(sd["occurrence_ids"], ["occ_crespo_5883", "occ_crespo_7126"])
        self.assertIn("Contrabando", sd["capture_display"])
        self.assertIn("7126 FUENTE blank", sd["register_display"])

        hr87 = ships_by_id["ship_happy_return_1687"]
        self.assertEqual(hr87["occurrence_ids"], ["occ_crespo_2522", "occ_crespo_7596", "occ_crespo_7597"])
        hr88 = ships_by_id["ship_happy_return_1688"]
        self.assertEqual(hr88["evidence_state"], "probable_match")
        self.assertEqual(hr88["occurrence_ids"], ["occ_crespo_7599", "occ_crespo_2523"])

        # Penrys remains unmapped so route_crespo_2523 is not emitted in display edges
        all_route_ids = {
            rid for f in self.routes["features"] for rid in f["properties"].get("constituent_route_ids", [])
        }
        self.assertIn("route_crespo_7596", all_route_ids)
        self.assertIn("route_crespo_7599", all_route_ids)
        self.assertNotIn("route_crespo_2523", all_route_ids)
        routes_by_id = {r["id"]: r for r in self.entities["routes"]}
        self.assertEqual(routes_by_id["route_crespo_7596"].get("commodity_facets", []), [])

        # Goods 567-570 on 2523
        p46_goods = [g for g in self.entities["goods_occurrences"] if g["ship_occurrence_id"] == "occ_crespo_2523"]
        self.assertEqual(len(p46_goods), 4)
        for g in p46_goods:
            self.assertEqual(g["raw_quantity"], 0)
            self.assertIsNone(g["parsed_quantity"])
            self.assertEqual(g["measure_ref_key"], 0)
            self.assertIsNone(g["recorded_measure_label"])
            self.assertNotIn(g["commodity_ref_key"], (11, 146))

        persons_by_id = {p["id"]: p for p in self.entities["persons"]}
        self.assertIn("person_andres_de_arroyo_1665", persons_by_id)
        self.assertIn("person_andres_de_arroyo_1671", persons_by_id)
        self.assertIn("person_william_measure_1687", persons_by_id)
        self.assertIn("person_william_measure_1688", persons_by_id)
        self.assertEqual(
            persons_by_id["person_william_measure_1687"]["occurrence_ids"],
            ["occ_person_crespo_2522_master", "occ_person_crespo_7596_master", "occ_person_crespo_7597_master"],
        )

    def test_imlm_five_rotterdam_ships_and_crew_fidelity(self):
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        for sid in ("ship_imlm_973", "ship_imlm_1122", "ship_imlm_1186", "ship_imlm_1265", "ship_imlm_1417"):
            self.assertIn(sid, ships_by_id)
            self.assertEqual(len(ships_by_id[sid]["occurrence_ids"]), 1)

        self.assertEqual(ships_by_id["ship_imlm_973"]["master_display"], "Master unrecorded in Crew.csv")
        self.assertEqual(ships_by_id["ship_imlm_1265"]["master_display"], "Job Vanderwarter")

        p46_crew = [
            c for c in self.entities["crew_occurrences"]
            if c["ship_occurrence_id"] in {f"occ_ship_imlm_{i}" for i in ("973", "1122", "1186", "1265", "1417")}
        ]
        self.assertEqual(len(p46_crew), 12)

    def test_source_coverages_updated(self):
        cov_by_src = {sc["source_id"]: sc for sc in self.coverage}
        self.assertGreaterEqual(cov_by_src["src_imlm_ukda_852135"]["project_reviewed_sample"]["record_count"], 94)
        crespo = cov_by_src["src_crespo_dyncoopnet"]["project_reviewed_sample"]
        self.assertGreaterEqual(crespo["record_count"], 128)
        self.assertGreaterEqual(len(crespo["discrete_years"]), 51)
        for yr in (1662, 1663, 1671, 1688):
            self.assertIn(yr, crespo["discrete_years"])


if __name__ == "__main__":
    unittest.main()
