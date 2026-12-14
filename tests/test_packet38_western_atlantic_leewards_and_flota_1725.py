#!/usr/bin/env python3
"""
tests/test_packet38_western_atlantic_leewards_and_flota_1725.py

Tests Packet 38 (corpus 2.7.0):
1. Corpus 2.7.0 counts (125 ships, 81 persons, 130 crew occurrences, 13 convoys,
   5 ship_loss_events, 48 places, 107 routes, 62 display edges).
2. Canonical place_boston (LUGARES 161, 0 integer-year baseline rows with explicit non-integer date caveat for 2519 '1675 (15 de julio)') & place_liverpool (LUGARES 551 mapped-zero baseline) in dataset_context.json.
3. Crespo 2519 (Dove of Boston 1675 -> Nicholas Skimer), Flota de 1725 (convoy_crespo_flota_21),
   and San Bartolomé (1725) cross-witness probable_match (occ_crespo_1622 + occ_crespo_784)
   with shipboard fire loss_san_bartolome_1725 and zero fabricated Veracruz ship route or wreck_site.
4. Five net-new UKDA 852135 ships (1271, 1231, 2009, 1645, 1387) with exact 10-row Crew.csv fidelity
   and strict non-promotion of 3501 Honere Journes ('nauta') to ship master.
"""

import json
import os
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PUBLIC_DATA = os.path.join(REPO_ROOT, "public", "data")


class TestPacket38WesternAtlanticLeewardsAndFlota1725(unittest.TestCase):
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

    def test_corpus_2_7_0_counts(self):
        self.assertGreaterEqual(tuple(int(x) for x in self.manifest["version"].split(".")), (2, 7, 0))
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 125)
        self.assertGreaterEqual(c["persons"], 81)
        self.assertGreaterEqual(c["crew_occurrences"], 130)
        self.assertGreaterEqual(c["convoys"], 13)
        self.assertGreaterEqual(c["ship_loss_events"], 5)
        self.assertGreaterEqual(c["places"], 48)
        self.assertGreaterEqual(c["routes"], 107)
        self.assertGreaterEqual(c["display_edges"], 62)

    def test_boston_and_liverpool_dataset_context(self):
        boston = self.ds_ctx["places"]["place_boston"]
        liverpool = self.ds_ctx["places"]["place_liverpool"]
        self.assertEqual(boston["status"], "mapped")
        self.assertEqual(boston["crespo_lugar_id"], 161)
        # Baseline tries integer cast try_cast("AÑO" as INTEGER); ID 2519 uses compound year "1675 (15 de julio)"
        self.assertEqual(boston["periods"]["all"]["total_records"], 0)
        self.assertIn("non-integer date string", boston["coverage_caveat"])
        self.assertNotIn("No Crespo vessel records", boston["coverage_caveat"])
        self.assertEqual(liverpool["status"], "mapped")
        self.assertEqual(liverpool["crespo_lugar_id"], 551)
        self.assertEqual(liverpool["periods"]["all"]["total_records"], 0)
        self.assertIn("No Crespo vessel records", liverpool["coverage_caveat"])

    def test_dove_and_flota_1725_san_bartolome_loss(self):
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        convoys_by_id = {c["id"]: c for c in self.entities["convoys"]}
        losses_by_id = {l["id"]: l for l in self.entities["ship_loss_events"]}
        wreck_ships = {r["ship_id"] for r in self.entities["ship_wreck_resolutions"]}

        dove = ships_by_id["ship_dove_of_boston_1675"]
        self.assertEqual(dove["evidence_state"], "documented")
        self.assertEqual(dove["master_display"], "Nicholas Skimer")
        self.assertIn("Boston", dove["voyage_display"])

        fl25 = convoys_by_id["convoy_crespo_flota_21"]
        self.assertEqual(fl25["canonical_title"], "Flota de 1725")
        self.assertEqual(fl25["commander_display"], "Antonio Serrano")
        self.assertEqual(fl25["dataset_linked_navio_row_count"], 15)

        sb = ships_by_id["ship_san_bartolome_1725"]
        self.assertEqual(sb["evidence_state"], "probable_match")
        self.assertEqual(sb["occurrence_ids"], ["occ_crespo_1622", "occ_crespo_784"])
        self.assertEqual(sb["master_display"], "Martín de Agesta")
        self.assertNotIn("ship_san_bartolome_1725", wreck_ships)

        # No fabricated individual port route for regional 'Nueva España' on San Bartolomé
        for feat in self.routes_geo["features"]:
            for v in feat["properties"].get("vessels", []):
                self.assertNotEqual(v.get("id"), "ship_san_bartolome_1725")

        loss = losses_by_id["loss_san_bartolome_1725"]
        self.assertEqual(loss["ship_id"], "ship_san_bartolome_1725")
        self.assertEqual(loss["convoy_id"], "convoy_crespo_flota_21")
        self.assertEqual(loss["loss_kind"], "fire")
        self.assertEqual(loss["evidence_state"], "probable_match")
        self.assertIsNone(loss["reported_place_id"])
        self.assertEqual(loss["raw_incidence_text"], "Ardio en el seno mejicano.")
        self.assertIn("ast_crespo_784_inc_lugar", loss["assertion_ids"])
        self.assertIn("ast_crespo_flota_21_dest_fk", fl25["assertion_ids"])
        self.assertIsNone(fl25["notes_raw"])
        self.assertIn("498", fl25["editorial_note"])

    def test_five_new_imlm_vessels_and_crew_fidelity(self):
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        persons_by_name = {p["canonical_name"]: p for p in self.entities["persons"]}
        crew_by_id = {c["id"]: c for c in self.entities["crew_occurrences"]}

        fleece = ships_by_id["ship_imlm_1271"]
        self.assertEqual(fleece["master_display"], "Thomas Meneby")
        self.assertIn("Monteserrat", fleece["voyage_display"])
        self.assertIn("Leverpool", fleece["voyage_display"])

        hope = ships_by_id["ship_imlm_1387"]
        self.assertIn("Master unrecorded", hope["master_display"])
        self.assertNotIn("Honere Journes", persons_by_name)

        expected_crew = {
            "occ_crew_3126": ("Willis", "Webb", "magister navis", "Bristol"),
            "occ_crew_3204": ("Walter", "Welch", "Passenger and marriner", "Leverpool"),
            "occ_crew_3205": ("Thomas", "Meneby", "master", "Leverpool"),
            "occ_crew_3206": ("Robert", "Banks", "Foremastman", "Leverpool"),
            "occ_crew_3501": ("Honere", "Journes", "nauta", "Nantes"),
            "occ_crew_4135": ("Giles", "Kew de Lags", "master", "Brest"),
            "occ_crew_4136": ("Julian", "Rowland", "mate and supercargo", "Brest"),
            "occ_crew_4137": ("Lewis", "de Lewuns", "third mate", "Brest"),
            "occ_crew_4942": ("Pierre", "Suatt", "master", "Marenne in the province Xaintonge"),
            "occ_crew_4943": ("Pierre", "Rochett", "marriner", "Bordeaux"),
        }
        for occ_id, (fn, ln, rank, birth) in expected_crew.items():
            row = crew_by_id[occ_id]
            self.assertEqual(row["first_name"], fn)
            self.assertEqual(row["last_name"], ln)
            self.assertEqual(row["rank_as_recorded"], rank)
            self.assertEqual(row["birthplace_as_recorded"], birth)

    def test_source_coverages_updated(self):
        cov_by_src = {sc["source_id"]: sc for sc in self.coverage}
        self.assertGreaterEqual(cov_by_src["src_imlm_ukda_852135"]["project_reviewed_sample"]["record_count"], 55)
        self.assertGreaterEqual(cov_by_src["src_crespo_dyncoopnet"]["project_reviewed_sample"]["record_count"], 59)


if __name__ == "__main__":
    unittest.main()
