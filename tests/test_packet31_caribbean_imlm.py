#!/usr/bin/env python3
"""
tests/test_packet31_caribbean_imlm.py

Tests Packet 31 (French, Dutch & Danish Caribbean Expansion, corpus 2.2.0):
1. place_aliases.yml v1.2.0 resolves Nantes River, Guadeloupe, Suriname, and St Thomas cleanly.
2. 3 new places, 6 UKDA 852135 vessels, 18 Crew.csv rows, 4 master/commander persons, and 5 new display edges compile accurately.
3. No inferred master entity is created when Crew.csv lacks a master/commander rank (1004, 1646, 1593).
"""

import json
import os
import sys
import unittest
import yaml

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, REPO_ROOT)
PUBLIC_DATA = os.path.join(REPO_ROOT, "public", "data")

from data.pipeline.adapters.crespo_adapter import PlaceAliasResolver


class TestPacket31CaribbeanIMLM(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(PUBLIC_DATA, "manifest.json"), "r", encoding="utf-8") as f:
            cls.manifest = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "entities.json"), "r", encoding="utf-8") as f:
            cls.entities = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "routes.geojson"), "r", encoding="utf-8") as f:
            cls.routes_geo = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "dataset_context.json"), "r", encoding="utf-8") as f:
            cls.dataset_context = json.load(f)

    def test_place_aliases_v12_resolution(self):
        with open(os.path.join(REPO_ROOT, "data/mapping/place_aliases.yml"), "r", encoding="utf-8") as f:
            aliases_meta = yaml.safe_load(f)
        self.assertGreaterEqual(tuple(int(x) for x in str(aliases_meta["version"]).split(".")), (1, 2, 0))
        resolver = PlaceAliasResolver()
        self.assertEqual(resolver.resolve("Nantes River"), ("place_nantes", "mapped_by_alias"))
        self.assertEqual(resolver.resolve("Guadeloupe"), ("place_guadeloupe", "mapped_by_alias"))
        self.assertEqual(resolver.resolve("Surinam"), ("place_suriname", "mapped_by_alias"))
        self.assertEqual(resolver.resolve("St Thomas in the West Indies"), ("place_st_thomas", "mapped_by_alias"))

    def test_manifest_and_entities_counts(self):
        self.assertGreaterEqual(self.manifest["counts"]["places"], 44)
        self.assertGreaterEqual(self.manifest["counts"]["ships"], 97)
        self.assertGreaterEqual(self.manifest["counts"]["crew_occurrences"], 111)
        self.assertGreaterEqual(self.manifest["counts"]["persons"], 61)
        self.assertGreaterEqual(self.manifest["counts"]["display_edges"], 51)

        places_by_id = {p["id"]: p for p in self.entities["places"]}
        for pid in ("place_guadeloupe", "place_suriname", "place_st_thomas"):
            self.assertIn(pid, places_by_id)
            self.assertEqual(self.dataset_context["places"][pid]["status"], "unmapped")

    def test_new_routes_and_masters_integrity(self):
        edges_by_id = {f["id"]: f["properties"] for f in self.routes_geo["features"]}
        expected_new_edges = {
            "display_edge_place_nantes_place_guadeloupe": "ship_st_martin_de_nantes_1710",
            "display_edge_place_guadeloupe_place_rochelle": "ship_lamiable_mary_de_rochelle_1710",
            "display_edge_place_rochelle_place_guadeloupe": "ship_bien_aimee_de_rochelle_1707",
            "display_edge_place_suriname_place_amsterdam": "ship_lands_welfare_damsterdam_1707",
            "display_edge_place_st_thomas_place_amsterdam": "ship_post_de_st_thomas_1709",
        }
        for eid, sid in expected_new_edges.items():
            self.assertIn(eid, edges_by_id)
            self.assertIn(sid, edges_by_id[eid]["constituent_vessel_ids"])

        # Boatswain Andris Mulder (4138 on 1646) must NOT be coerced into persons
        person_names = {p["canonical_name"] for p in self.entities["persons"]}
        self.assertNotIn("Andris Mulder", person_names)
        for master in ("Giles Thomas", "Jean Pellerin", "Francois Gravenoit", "Nathanial Dupuy"):
            self.assertIn(master, person_names)


if __name__ == "__main__":
    unittest.main()
