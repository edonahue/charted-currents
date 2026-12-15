#!/usr/bin/env python3
"""
tests/test_packet42_basque_flota1717_azogues1728.py
Regression invariants for Packet 42 (Corpus 2.11.0):
1. Corpus 2.11.0 counts (163 ships, 171 ship_occurrences, 112 persons, 183 crew_occurrences,
   452 goods_occurrences, 18 convoys, 55 places, 136 routes) & full 1650-1730 span.
2. Canonical Basque places: place_bilbao (LUGARES 149, 17 baseline rows) and
   place_san_sebastian (LUGARES 841, 20 baseline rows).
3. convoy_crespo_flota_14 (Flota de 1717) & convoy_crespo_flota_22 (Azogues de 1728),
   zero fabricated individual Veracruz routes on Nueva España ships (6686, 6687),
   genuine Cádiz -> Veracruz routes on 6701 & 6706, raw 'Gabriel Sandoval ?' preserved.
4. Basque-Bristol (1549, 1539, 1540 reaching 1730) & Amsterdam-San Sebastián (4372, 1658)
   with 5 itemized MERCANCIAS rows, zero enslaved-person keys, and occurrence-scoped facets.
5. Five UKDA 852135 ships (928, 2972, 1909, 910, 1967) with exact 19-row Crew.csv fidelity,
   strict non-merge isolation on ship_imlm_2972 (St Peter 1706 Bilbao), and updated source_coverages.
"""

import json
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_DATA = os.path.join(ROOT, "public", "data")


class TestPacket42BasqueFlota1717Azogues1728(unittest.TestCase):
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

    def test_corpus_2_11_0_counts_and_title(self):
        v_tuple = tuple(int(x) for x in self.manifest["version"].split("."))
        self.assertGreaterEqual(v_tuple, (2, 11, 0))
        self.assertIn("1650–1730", self.manifest["corpusTitle"])
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 163)
        self.assertGreaterEqual(c["ship_occurrences"], 171)
        self.assertGreaterEqual(c["persons"], 112)
        self.assertGreaterEqual(c["crew_occurrences"], 183)
        self.assertGreaterEqual(c["goods_occurrences"], 452)
        self.assertGreaterEqual(c["convoys"], 18)
        self.assertGreaterEqual(c["places"], 55)
        self.assertGreaterEqual(c["routes"], 136)

    def test_basque_dataset_context(self):
        bil = self.ds_ctx["places"]["place_bilbao"]
        self.assertEqual(bil["status"], "mapped")
        self.assertEqual(bil["crespo_lugar_id"], 149)
        self.assertEqual(bil["periods"]["all"]["total_records"], 17)

        ss = self.ds_ctx["places"]["place_san_sebastian"]
        self.assertEqual(ss["status"], "mapped")
        self.assertEqual(ss["crespo_lugar_id"], 841)
        self.assertEqual(ss["periods"]["all"]["total_records"], 20)

    def test_convoys_carrera_ships_and_goods_ethics(self):
        convoys_by_id = {cv["id"]: cv for cv in self.entities["convoys"]}
        fl14 = convoys_by_id["convoy_crespo_flota_14"]
        self.assertEqual(fl14["canonical_title"], "Flota de 1717")
        self.assertEqual(fl14["commander_display"], "Antonio Serrano")
        self.assertEqual(fl14["origin_place_id"], "place_cadiz")
        self.assertEqual(fl14["destination_place_id"], "place_veracruz")
        self.assertEqual(fl14["year"], 1717)

        az22 = convoys_by_id["convoy_crespo_flota_22"]
        self.assertEqual(az22["canonical_title"], "Azogues de 1728")
        self.assertEqual(az22["commander_display"], "Rodrigo de Torres")
        self.assertEqual(az22["origin_place_id"], "place_cadiz")
        self.assertEqual(az22["destination_place_id"], "place_veracruz")
        self.assertEqual(az22["year"], 1728)

        # Raw 'Gabriel Sandoval ?' preserved in master assertion & canonical person display
        asts_by_id = {a["id"]: a for a in self.sources["assertions"]}
        self.assertEqual(asts_by_id["ast_crespo_6701_master"]["raw_value"], "Gabriel Sandoval ?")
        persons_by_id = {p["id"]: p for p in self.entities["persons"]}
        self.assertEqual(persons_by_id["person_gabriel_sandoval_1728"]["canonical_name"], "Gabriel Sandoval ?")

        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        for sid in (
            "ship_nuestra_senora_de_begona_1717",
            "ship_nuestra_senora_de_guadalupe_1717",
            "ship_nuestro_senor_san_geronimo_1728",
            "ship_rosario_san_rafael_san_juan_1728",
            "ship_margarett_1725",
            "ship_mayflower_1723",
            "ship_dilligence_1730",
            "ship_walvish_vanger_1658",
        ):
            self.assertIn(sid, ships_by_id)

        # Regional Nueva España ships must not have fabricated Veracruz port routes
        archival_routes_by_id = {r["id"]: r for r in self.entities["routes"]}
        self.assertNotIn("route_crespo_6686", archival_routes_by_id)
        self.assertNotIn("route_crespo_6687", archival_routes_by_id)
        # Veracruz ships do have genuine routes
        self.assertEqual(archival_routes_by_id["route_crespo_6701"]["destination_place_id"], "place_veracruz")
        self.assertEqual(archival_routes_by_id["route_crespo_6706"]["destination_place_id"], "place_veracruz")
        self.assertEqual(archival_routes_by_id["route_crespo_1540"]["associated_record_year"], 1730)

        # Check 5 new itemized MERCANCIAS rows + ethics guard
        p42_goods = [
            g for g in self.entities["goods_occurrences"]
            if g["ship_occurrence_id"] in ("occ_crespo_6706", "occ_crespo_1549", "occ_crespo_1539", "occ_crespo_1540")
        ]
        self.assertEqual(len(p42_goods), 5)
        for g in p42_goods:
            self.assertNotIn(g["commodity_ref_key"], (11, 146))
            lbl = g["recorded_commodity_label"].lower()
            self.assertNotIn("esclav", lbl)
            self.assertNotIn("negro", lbl)

    def test_imlm_basque_and_western_europe_ships_and_st_peter_isolation(self):
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        for sid in ("ship_imlm_928", "ship_imlm_2972", "ship_imlm_1909", "ship_imlm_910", "ship_imlm_1967"):
            self.assertIn(sid, ships_by_id)
            self.assertEqual(len(ships_by_id[sid]["occurrence_ids"]), 1)

        # Ensure ship_imlm_2972 stays un-merged from 1664/1666 NA St Peter & 1711 St Peter Galley
        self.assertEqual(ships_by_id["ship_imlm_2972"]["canonical_name"], "St Peter (1706, Bilbao)")
        self.assertIn("ship_st_peter_amsterdam_1664", ships_by_id)
        self.assertIn("ship_st_peter_seville_1666", ships_by_id)
        self.assertIn("ship_st_peter_galley_1711", ships_by_id)

        crew_by_id = {c["id"]: c for c in self.entities["crew_occurrences"]}
        p42_crew = [
            c for c in self.entities["crew_occurrences"]
            if c["ship_occurrence_id"] in {f"occ_ship_imlm_{i}" for i in ("928", "2972", "1909", "910", "1967")}
        ]
        self.assertEqual(len(p42_crew), 19)
        expected = {
            "occ_crew_2352": ("Antoni", "Abelard", "master", "Porto Galletto"),
            "occ_crew_7341": ("Fernando", "Deygarda", "master", "Santuza [St Suza?]"),
            "occ_crew_4702": ("Carlos", "de Eslembarry", "second pillot", "assage near St Sebastian"),
            "occ_crew_2305": ("Bernardo", "Campos de dunser", None, "Najarra"),
            "occ_crew_4850": ("Jan", "Perier", "magister navis", "Nantes"),
        }
        for occ_id, (fn, ln, rank, birth) in expected.items():
            row = crew_by_id[occ_id]
            self.assertEqual(row["first_name"], fn)
            self.assertEqual(row["last_name"], ln)
            self.assertEqual(row["rank_as_recorded"], rank)
            self.assertEqual(row["birthplace_as_recorded"], birth)

    def test_source_coverages_full_1650_1730_span(self):
        cov_by_src = {sc["source_id"]: sc for sc in self.coverage}
        self.assertGreaterEqual(cov_by_src["src_imlm_ukda_852135"]["project_reviewed_sample"]["record_count"], 74)
        crespo = cov_by_src["src_crespo_dyncoopnet"]["project_reviewed_sample"]
        self.assertGreaterEqual(crespo["record_count"], 81)
        self.assertEqual(crespo["end_year"], 1730)
        self.assertGreaterEqual(len(crespo["discrete_years"]), 40)
        for yr in (1658, 1717, 1728, 1730):
            self.assertIn(yr, crespo["discrete_years"])


if __name__ == "__main__":
    unittest.main()
