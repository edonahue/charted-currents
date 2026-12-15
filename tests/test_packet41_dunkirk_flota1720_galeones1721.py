#!/usr/bin/env python3
"""
tests/test_packet41_dunkirk_flota1720_galeones1721.py

Tests Packet 41 (corpus 2.10.0):
1. Corpus 2.10.0 counts (150 ships, 158 ship_occurrences, 99 persons, 164 crew_occurrences,
   447 goods_occurrences, 16 convoys, 53 places, 125 routes).
2. Canonical place_dunkirk (LUGARES 312 'Dunkerque' -> 3 integer-year baseline rows)
   in public/data/dataset_context.json.
3. convoy_crespo_flota_15 (Flota de 1720) & convoy_crespo_flota_87 (Galeones de 1721),
   plus 4 Carrera cargo ships (1602, 1593, 1648, 1638) carrying 34 itemized MERCANCIAS rows,
   zero enslaved-person keys (11/146), zero fabricated individual routes for regional
   'Nueva España' / 'Tierra Firme', and distinct separation of 1721 vs 1723 San Francisco Javier.
4. Five UKDA 852135 ships (988, 1655, 1319, 1163, 1388) with exact 15-row Crew.csv fidelity
   and updated source_coverages (69 IMLM, 73 Crespo across 36 discrete years including 1720).
"""

import json
import os
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PUBLIC_DATA = os.path.join(REPO_ROOT, "public", "data")


class TestPacket41DunkirkFlota1720Galeones1721(unittest.TestCase):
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

    def test_corpus_2_10_0_counts(self):
        v_tuple = tuple(int(x) for x in self.manifest["version"].split("."))
        self.assertGreaterEqual(v_tuple, (2, 10, 0))
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 150)
        self.assertGreaterEqual(c["ship_occurrences"], 158)
        self.assertGreaterEqual(c["persons"], 99)
        self.assertGreaterEqual(c["crew_occurrences"], 164)
        self.assertGreaterEqual(c["goods_occurrences"], 447)
        self.assertGreaterEqual(c["convoys"], 16)
        self.assertGreaterEqual(c["places"], 53)
        self.assertGreaterEqual(c["routes"], 125)

    def test_dunkirk_dataset_context(self):
        dk = self.ds_ctx["places"]["place_dunkirk"]
        self.assertEqual(dk["status"], "mapped")
        self.assertEqual(dk["crespo_lugar_id"], 312)
        self.assertEqual(dk["periods"]["all"]["total_records"], 3)

    def test_convoys_carrera_ships_and_goods_ethics(self):
        convoys_by_id = {c["id"]: c for c in self.entities["convoys"]}
        fl15 = convoys_by_id["convoy_crespo_flota_15"]
        self.assertEqual(fl15["canonical_title"], "Flota de 1720")
        self.assertEqual(fl15["commander_display"], "Fernando Chacón Medina y Salazar")
        self.assertEqual(fl15["dataset_linked_navio_row_count"], 20)
        self.assertEqual(fl15["notes_raw"], "Dependiendo de la fuente varia el tonelaje")

        gal87 = convoys_by_id["convoy_crespo_flota_87"]
        self.assertEqual(gal87["canonical_title"], "Galeones de 1721")
        self.assertEqual(gal87["commander_display"], "Baltasar de Guevara")
        self.assertEqual(gal87["dataset_linked_navio_row_count"], 13)
        self.assertEqual(gal87["notes_raw"], "Dependiendo de la fuente varia el tonelaje")
        self.assertIn("ast_crespo_flota_87_dest_fk", gal87["assertion_ids"])
        self.assertIn("DESTINO1", gal87.get("editorial_note", ""))
        self.assertIn("Alajar", gal87.get("editorial_note", ""))

        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        sfj_1721 = ships_by_id["ship_san_francisco_javier_1721"]
        sfj_1723 = ships_by_id["ship_san_francisco_javier_1723"]
        self.assertEqual(sfj_1721["occurrence_ids"], ["occ_crespo_1648"])
        self.assertEqual(sfj_1723["occurrence_ids"], ["occ_crespo_1607"])

        carrera_ids = {
            "ship_nuestra_senora_del_carmen_1720",
            "ship_carmen_san_francisco_paula_1720",
            "ship_san_francisco_javier_1721",
            "ship_nuestra_senora_de_begona_1721",
        }
        for r in self.entities["routes"]:
            self.assertNotIn(r["vessel_id"], carrera_ids)
        for feat in self.routes_geo["features"]:
            for vid in feat["properties"].get("constituent_vessel_ids", []):
                self.assertNotIn(vid, carrera_ids)

        goods = self.entities["goods_occurrences"]
        self.assertGreaterEqual(len(goods), 447)
        for g in goods:
            self.assertNotIn(g.get("commodity_ref_key"), (11, 146))
            self.assertNotIn("esclav", str(g.get("recorded_commodity_label", "")).lower())

        p41_counts = {}
        for g in goods:
            if g["ship_occurrence_id"] in ("occ_crespo_1602", "occ_crespo_1593", "occ_crespo_1648", "occ_crespo_1638"):
                p41_counts[g["ship_occurrence_id"]] = p41_counts.get(g["ship_occurrence_id"], 0) + 1
        self.assertEqual(p41_counts, {
            "occ_crespo_1602": 7,
            "occ_crespo_1593": 5,
            "occ_crespo_1648": 14,
            "occ_crespo_1638": 8,
        })

    def test_dunkirk_french_atlantic_imlm_and_crew_fidelity(self):
        occ_by_id = {o["id"]: o for o in self.entities["ship_occurrences"]}
        self.assertEqual(occ_by_id["occ_ship_imlm_1388"].get("raw_construction_place"), "Province of Carolina")

        crew_by_id = {c["id"]: c for c in self.entities["crew_occurrences"]}
        expected = {
            "occ_crew_2506": ("Robert", "Levinson", "Nauta statis", "Winburg"),
            "occ_crew_2507": ("Jean", "Le Roy", "Nauta Statio", "Brest"),
            "occ_crew_2508": ("Jean", "Micholas", "Nauta Statio", "Brest"),
            "occ_crew_2509": ("John", "Stillon", "Boatswain", "Norington in the county of Kent"),
            "occ_crew_2510": ("Gregorio", "di Calvo", "Nauta Statio", "Bilboa"),
            "occ_crew_2511": ("Domingo", "Bittereos", "Nauta", "Salhas Spain"),
            "occ_crew_2512": ("Jacob", "Livingstone", "Nauta Statio", "Edinburgh Scotland"),
            "occ_crew_4166": ("Malieret", "Herbonud", "leiventent", "Dunkirke"),
            "occ_crew_4167": ("Derrick", "Dunkin", "chirugion", "Guilderland"),
            "occ_crew_3329": ("Guillame", "Bertorcg", "Captainus navis", "Bayonne"),
            "occ_crew_3330": ("Fransisco", "Maberret", "Secundus Captainus", "Bayonne"),
            "occ_crew_2950": ("Chevalier", "Marveuf", "magister navis", "Floshier"),
            "occ_crew_2951": ("Elias", "Haille", "naut", "Maraine near Rochell"),
            "occ_crew_3502": ("Robert", "Joubert", "magister navis", "Nantes"),
            "occ_crew_3503": ("Gabriell", "Roguet", "nauta", "St Giles in France"),
        }
        for occ_id, (fn, ln, rank, birth) in expected.items():
            row = crew_by_id[occ_id]
            self.assertEqual(row["first_name"], fn)
            self.assertEqual(row["last_name"], ln)
            self.assertEqual(row["rank_as_recorded"], rank)
            self.assertEqual(row["birthplace_as_recorded"], birth)

    def test_source_coverages_updated(self):
        cov_by_src = {sc["source_id"]: sc for sc in self.coverage}
        self.assertGreaterEqual(cov_by_src["src_imlm_ukda_852135"]["project_reviewed_sample"]["record_count"], 69)
        crespo = cov_by_src["src_crespo_dyncoopnet"]["project_reviewed_sample"]
        self.assertGreaterEqual(crespo["record_count"], 73)
        self.assertGreaterEqual(len(crespo["discrete_years"]), 36)
        self.assertIn(1720, crespo["discrete_years"])


if __name__ == "__main__":
    unittest.main()
