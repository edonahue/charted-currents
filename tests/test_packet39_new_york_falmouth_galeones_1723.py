#!/usr/bin/env python3
"""
tests/test_packet39_new_york_falmouth_galeones_1723.py

Tests Packet 39 (corpus 2.8.0):
1. Corpus 2.8.0 counts (132 ships, 87 persons, 140 crew_occurrences, 391 goods_occurrences,
   14 convoys, 50 places, 113 routes, 67 display_edges).
2. Canonical place_new_york (LUGARES 667 -> 5 baseline rows) and place_falmouth
   (LUGARES 1057 -> 6 baseline rows) in public/data/dataset_context.json.
3. convoy_crespo_flota_19 (Galeones de 1723), Hopewell of New York (1683, probable_match
   7631 + 2521 with 11 MERCANCIAS rows), and 1723 Carrera ships (1610 + 1659) carrying 19
   itemized MERCANCIAS rows with zero enslaved-person keys and zero fabricated individual
   port routes for regional 'Nueva España' / 'Tierra Firme'.
4. Four French Caribbean UKDA 852135 ships (1677, 2119, 1923, 2206) with exact 10-row Crew.csv
   fidelity and updated source_coverages (59 IMLM, 63 Crespo across 35 discrete years).
"""

import json
import os
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PUBLIC_DATA = os.path.join(REPO_ROOT, "public", "data")


class TestPacket39NewYorkFalmouthGaleones1723(unittest.TestCase):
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
        with open(os.path.join(PUBLIC_DATA, "coverage.json"), "r", encoding="utf-8") as f:
            cls.coverage = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "dataset_context.json"), "r", encoding="utf-8") as f:
            cls.ds_ctx = json.load(f)

    def test_corpus_2_8_0_counts(self):
        self.assertGreaterEqual(tuple(int(x) for x in self.manifest["version"].split(".")), (2, 8, 0))
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 132)
        self.assertGreaterEqual(c["ship_occurrences"], 138)
        self.assertGreaterEqual(c["persons"], 87)
        self.assertGreaterEqual(c["crew_occurrences"], 140)
        self.assertGreaterEqual(c["goods_occurrences"], 391)
        self.assertGreaterEqual(c["convoys"], 14)
        self.assertGreaterEqual(c["places"], 50)
        self.assertGreaterEqual(c["routes"], 113)
        self.assertGreaterEqual(c["display_edges"], 67)

    def test_new_york_and_falmouth_dataset_context(self):
        ny = self.ds_ctx["places"]["place_new_york"]
        fal = self.ds_ctx["places"]["place_falmouth"]
        self.assertEqual(ny["status"], "mapped")
        self.assertEqual(ny["crespo_lugar_id"], 667)
        self.assertEqual(ny["periods"]["all"]["total_records"], 5)
        self.assertEqual(fal["status"], "mapped")
        self.assertEqual(fal["crespo_lugar_id"], 1057)
        self.assertEqual(fal["periods"]["all"]["total_records"], 6)

    def test_hopewell_galeones_1723_and_goods_ethics(self):
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        convoys_by_id = {c["id"]: c for c in self.entities["convoys"]}

        hopewell = ships_by_id["ship_hopewell_of_new_york_1683"]
        self.assertEqual(hopewell["evidence_state"], "probable_match")
        self.assertEqual(hopewell["occurrence_ids"], ["occ_crespo_7631", "occ_crespo_2521"])

        gal19 = convoys_by_id["convoy_crespo_flota_19"]
        self.assertEqual(gal19["canonical_title"], "Galeones de 1723")
        self.assertEqual(gal19["commander_display"], "Carlos Grillo = Marqués de Grillo")
        self.assertEqual(gal19["dataset_linked_navio_row_count"], 18)
        self.assertIsNone(gal19["notes_raw"])

        # Zero fabricated port routes for regional 'Nueva España' (1610) & 'Tierra Firme' (1659)
        self.assertEqual(ships_by_id["ship_reina_de_los_angeles_1723"].get("route_ids", []), [])
        self.assertEqual(ships_by_id["ship_concepcion_san_antonio_abad_1723"].get("route_ids", []), [])
        for feat in self.routes_geo["features"]:
            constituent_ids = feat["properties"].get("constituent_vessel_ids", [])
            self.assertNotIn("ship_reina_de_los_angeles_1723", constituent_ids)
            self.assertNotIn("ship_concepcion_san_antonio_abad_1723", constituent_ids)

        goods = self.entities["goods_occurrences"]
        self.assertGreaterEqual(len(goods), 391)
        for g in goods:
            self.assertNotIn(g.get("commodity_ref_key"), (11, 146))
            self.assertNotIn("esclav", str(g.get("recorded_commodity_label", "")).lower())

        p39_occ_counts = {}
        for g in goods:
            if g["ship_occurrence_id"] in ("occ_crespo_2521", "occ_crespo_1610", "occ_crespo_1659"):
                p39_occ_counts[g["ship_occurrence_id"]] = p39_occ_counts.get(g["ship_occurrence_id"], 0) + 1
        self.assertEqual(p39_occ_counts, {"occ_crespo_2521": 11, "occ_crespo_1610": 10, "occ_crespo_1659": 9})

    def test_french_caribbean_imlm_and_crew_fidelity(self):
        crew_by_id = {c["id"]: c for c in self.entities["crew_occurrences"]}
        expected_crew = {
            "occ_crew_4228": ("Jacques", "Malhe", "Captainus navis", "France"),
            "occ_crew_4229": ("Pierre", "Baumond", "Secundus Captainus & magister navis", "France"),
            "occ_crew_4230": ("Jean", "Guinmare", "pilot navis", "France"),
            "occ_crew_5222": ("Jean", "Bloinchard", "captain & Commander", "Talmon"),
            "occ_crew_5223": ("Piere", "Sortan", "Lieftenant", "Martinique"),
            "occ_crew_5224": ("Victor", "Durand", "chirgueon", "Libourne"),
            "occ_crew_4732": ("Duchenes", "Battas", "master", "St Malo"),
            "occ_crew_4733": ("Julian", "Rennesse", "boat", "Pulrey"),
            "occ_crew_5435": ("Pierre", "Bouxane", "captain", "Nants"),
            "occ_crew_5436": ("Peter", "Morin", "second captain", "Nants"),
        }
        for occ_id, (fn, ln, rank, birth) in expected_crew.items():
            row = crew_by_id[occ_id]
            self.assertEqual(row["first_name"], fn)
            self.assertEqual(row["last_name"], ln)
            self.assertEqual(row["rank_as_recorded"], rank)
            self.assertEqual(row["birthplace_as_recorded"], birth)

    def test_source_coverages_updated(self):
        cov_by_src = {sc["source_id"]: sc for sc in self.coverage}
        self.assertGreaterEqual(cov_by_src["src_imlm_ukda_852135"]["project_reviewed_sample"]["record_count"], 59)
        crespo = cov_by_src["src_crespo_dyncoopnet"]["project_reviewed_sample"]
        self.assertGreaterEqual(crespo["record_count"], 63)
        self.assertGreaterEqual(len(crespo["discrete_years"]), 35)
        self.assertIn(1683, crespo["discrete_years"])


if __name__ == "__main__":
    unittest.main()
