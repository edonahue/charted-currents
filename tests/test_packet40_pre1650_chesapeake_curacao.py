#!/usr/bin/env python3
"""
tests/test_packet40_pre1650_chesapeake_curacao.py

Tests Packet 40 (corpus 2.9.0):
1. Pre-1650 Chronological Scope Study exists and retains locked 1650-1730 bounds.
2. Corpus 2.9.0 counts (141 ships, 149 ship_occurrences, 92 persons, 149 crew_occurrences,
   413 goods_occurrences, 14 convoys, 52 places, 120 routes).
3. Canonical place_maryland (LUGARES 598 -> 1 integer-year baseline row; 2520 '1677 (Julio)' non-integer) and place_virginia
   (LUGARES 1361 -> 0 mapped-zero baseline rows) in dataset_context.json.
4. Happy Return (1687, probable_match 2522+7597, zero Penrys route, tobacco facet),
   La Catalina + George Cunnighan (probable_match 4581+4597), Sara (1714 Curaçao Barco Holandés,
   9 textiles, zero destination route), La Flor de Mayo (4585, Thomas Porter, Barco Británico),
   and zero enslaved-person keys (11/146).
5. Five UKDA 852135 vessels (1981, 1589, 1586, 956, 949) with exact 9-row Crew.csv fidelity
   and updated source_coverages (64 IMLM, 69 Crespo across 35 discrete years).
"""

import json
import os
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PUBLIC_DATA = os.path.join(REPO_ROOT, "public", "data")


class TestPacket40Pre1650ChesapeakeCuracao(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(PUBLIC_DATA, "manifest.json"), "r", encoding="utf-8") as f:
            cls.manifest = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "entities.json"), "r", encoding="utf-8") as f:
            cls.entities = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "routes.geojson"), "r", encoding="utf-8") as f:
            cls.routes_geo = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "ports.geojson"), "r", encoding="utf-8") as f:
            cls.ports_geo = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "sources.json"), "r", encoding="utf-8") as f:
            cls.sources = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "coverage.json"), "r", encoding="utf-8") as f:
            cls.coverage = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "dataset_context.json"), "r", encoding="utf-8") as f:
            cls.ds_ctx = json.load(f)

    def test_pre1650_study_and_scope_bounds(self):
        study_path = os.path.join(REPO_ROOT, "docs", "PRE_1650_CHRONOLOGICAL_SCOPE_STUDY.md")
        self.assertTrue(os.path.exists(study_path))
        with open(study_path, "r", encoding="utf-8") as f:
            txt = f.read()
        self.assertIn("3458", txt)
        self.assertIn("1515", txt)
        self.assertEqual(self.ds_ctx["metadata"]["baseline_period"], "1650-1730")

    def test_corpus_2_9_0_counts(self):
        self.assertGreaterEqual(tuple(int(x) for x in self.manifest["version"].split(".")), (2, 9, 0))
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["ships"], 141)
        self.assertGreaterEqual(c["ship_occurrences"], 149)
        self.assertGreaterEqual(c["persons"], 92)
        self.assertGreaterEqual(c["crew_occurrences"], 149)
        self.assertGreaterEqual(c["goods_occurrences"], 413)
        self.assertGreaterEqual(c["convoys"], 14)
        self.assertGreaterEqual(c["places"], 52)
        self.assertGreaterEqual(c["routes"], 120)

    def test_maryland_and_virginia_dataset_context(self):
        md = self.ds_ctx["places"]["place_maryland"]
        va = self.ds_ctx["places"]["place_virginia"]
        self.assertEqual(md["status"], "mapped")
        self.assertEqual(md["crespo_lugar_id"], 598)
        self.assertEqual(md["periods"]["all"]["total_records"], 1)
        self.assertEqual(va["status"], "mapped")
        self.assertEqual(va["crespo_lugar_id"], 1361)
        self.assertEqual(va["periods"]["all"]["total_records"], 0)

    def test_crespo_ships_resolutions_and_ethics(self):
        ships_by_id = {s["id"]: s for s in self.entities["ships"]}
        occ_by_id = {o["id"]: o for o in self.entities["ship_occurrences"]}
        persons_by_id = {p["id"]: p for p in self.entities["persons"]}
        routes_by_vessel = {}
        for r in self.entities["routes"]:
            routes_by_vessel.setdefault(r["vessel_id"], []).append(r["id"])

        hr = ships_by_id["ship_happy_return_1687"]
        self.assertEqual(hr["evidence_state"], "probable_match")
        self.assertTrue({"occ_crespo_2522", "occ_crespo_7597"}.issubset(set(hr["occurrence_ids"])))
        self.assertIn("route_crespo_7597", routes_by_vessel.get("ship_happy_return_1687", []))
        self.assertEqual(occ_by_id["occ_crespo_2522"]["recorded_origin_place_id"], "place_maryland")
        self.assertEqual(occ_by_id["occ_crespo_2522"]["recorded_voyage_destination"], "Penrys")

        # Codex P1 regression guard: route_crespo_7597 (Falmouth -> New York) must NOT borrow tobacco from occ_crespo_2522
        archival_by_id = {r["id"]: r for r in self.entities["routes"]}
        self.assertEqual(archival_by_id["route_crespo_7597"].get("commodity_facets", []), [])
        edges_by_id = {e["id"]: e["properties"] for e in self.routes_geo["features"]}
        self.assertNotIn("tobacco", edges_by_id["display_edge_place_falmouth_place_new_york"].get("commodity_facets", []))
        ports_by_id = {p["id"]: p["properties"] for p in self.ports_geo["features"]}
        self.assertIn("tobacco", ports_by_id["place_maryland"].get("commodity_facets", []))
        self.assertNotIn("tobacco", ports_by_id["place_falmouth"].get("commodity_facets", []))
        self.assertNotIn("tobacco", ports_by_id["place_new_york"].get("commodity_facets", []))

        cat = ships_by_id["ship_crespo_4581"]
        self.assertEqual(cat["evidence_state"], "probable_match")
        self.assertEqual(cat["occurrence_ids"], ["occ_crespo_4581", "occ_crespo_4597"])
        self.assertEqual(occ_by_id["occ_crespo_4597"]["fleet_convoy"]["convoy_kind"], "carrier_classification")
        self.assertEqual(occ_by_id["occ_crespo_4597"]["fleet_convoy"]["native_fleet_id"], 82)
        cun = persons_by_id["person_george_cunnighan_1725"]
        self.assertEqual(cun["evidence_state"], "probable_match")
        self.assertEqual(cun["occurrence_ids"], ["occ_person_crespo_4581_master", "occ_person_crespo_4597_master"])

        sara = ships_by_id["ship_sara_curacao_1714"]
        self.assertEqual(sara["canonical_name"], "Sara (1714)")
        self.assertEqual(routes_by_vessel.get("ship_sara_curacao_1714", []), [])
        self.assertEqual(occ_by_id["occ_crespo_2505"]["recorded_origin_place_id"], "place_curacao")
        self.assertEqual(occ_by_id["occ_crespo_2505"]["fleet_convoy"]["native_fleet_id"], 189)

        flm = ships_by_id["ship_la_flor_de_mayo_1724"]
        self.assertEqual(flm["canonical_name"], "La Flor de Mayo (1724)")
        self.assertEqual(routes_by_vessel.get("ship_la_flor_de_mayo_1724", []), [])
        self.assertEqual(occ_by_id["occ_crespo_4585"]["recorded_destination_place_id"], "place_curacao")
        for feat in self.routes_geo["features"]:
            cids = feat["properties"].get("constituent_vessel_ids", [])
            self.assertNotIn("ship_sara_curacao_1714", cids)
            self.assertNotIn("ship_la_flor_de_mayo_1724", cids)

        goods = self.entities["goods_occurrences"]
        self.assertGreaterEqual(len(goods), 413)
        for g in goods:
            self.assertNotIn(g.get("commodity_ref_key"), (11, 146))
            self.assertNotIn("esclav", str(g.get("recorded_commodity_label", "")).lower())
        p40_occ_counts = {}
        for g in goods:
            if g["ship_occurrence_id"] in ("occ_crespo_2518", "occ_crespo_2522", "occ_crespo_2505", "occ_crespo_4597", "occ_crespo_4585"):
                p40_occ_counts[g["ship_occurrence_id"]] = p40_occ_counts.get(g["ship_occurrence_id"], 0) + 1
        self.assertEqual(p40_occ_counts, {
            "occ_crespo_2518": 7,
            "occ_crespo_2522": 2,
            "occ_crespo_2505": 9,
            "occ_crespo_4597": 2,
            "occ_crespo_4585": 2,
        })

    def test_chesapeake_martinique_imlm_and_crew_fidelity(self):
        crew_by_id = {c["id"]: c for c in self.entities["crew_occurrences"]}
        expected_crew = {
            "occ_crew_4880": ("John", "Efford", "marriner", "Dartmouth"),
            "occ_crew_4881": ("John", "Russel", "marriner", "St Souscous"),
            "occ_crew_4009": ("Edward", "Sutton", "first mate", "Parish of Lower Litrhut in the County of Dorset"),
            "occ_crew_4010": ("George", "Davison", "boatswaine", "Scotland"),
            "occ_crew_4004": ("Jonni", "Stevens", "master", "parish of Wenbury in the county of Devon"),
            "occ_crew_2441": ("Claude", "de Prevot", "Captainus de Navis", "Havre de Gras"),
            "occ_crew_2442": ("Slephaund", "Douglas", "Secunda Captainus Navis", "Havre de Gras"),
            "occ_crew_2429": ("Charles", "Debaunde", "master", "st Malo"),
            "occ_crew_2430": ("Johan", "Floc", None, "Rolikow France"),
        }
        for occ_id, (fn, ln, rank, birth) in expected_crew.items():
            row = crew_by_id[occ_id]
            self.assertEqual(row["first_name"], fn)
            self.assertEqual(row["last_name"], ln)
            self.assertEqual(row["rank_as_recorded"], rank)
            self.assertEqual(row["birthplace_as_recorded"], birth)

    def test_source_coverages_updated(self):
        cov_by_src = {sc["source_id"]: sc for sc in self.coverage}
        self.assertGreaterEqual(cov_by_src["src_imlm_ukda_852135"]["project_reviewed_sample"]["record_count"], 64)
        crespo = cov_by_src["src_crespo_dyncoopnet"]["project_reviewed_sample"]
        self.assertGreaterEqual(crespo["record_count"], 69)
        self.assertGreaterEqual(len(crespo["discrete_years"]), 35)


if __name__ == "__main__":
    unittest.main()
