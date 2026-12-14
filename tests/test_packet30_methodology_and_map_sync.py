#!/usr/bin/env python3
"""
tests/test_packet30_methodology_and_map_sync.py

Tests Packet 30 deliverables:
1. constituent_person_ids compiled accurately on routes.geojson display edges.
2. public/data/corrections.json & manifest.counts.corrections compiled with all 5 logged corrections.
3. MapViewport locator tablist + TimelineRail Methodology & Log trigger + SourceDrawer methodology mode wired cleanly.
"""

import json
import os
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PUBLIC_DATA = os.path.join(REPO_ROOT, "public", "data")


class TestPacket30MethodologyAndMapSync(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(PUBLIC_DATA, "manifest.json"), "r", encoding="utf-8") as f:
            cls.manifest = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "entities.json"), "r", encoding="utf-8") as f:
            cls.entities = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "routes.geojson"), "r", encoding="utf-8") as f:
            cls.routes_geo = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "corrections.json"), "r", encoding="utf-8") as f:
            cls.corrections = json.load(f)

    def test_corrections_artifact_and_manifest_count(self):
        corr_list = self.corrections.get("corrections", [])
        self.assertEqual(len(corr_list), 5)
        self.assertEqual(self.manifest["counts"].get("corrections"), 5)
        ids = [c["id"] for c in corr_list]
        self.assertEqual(
            ids,
            [
                "CORR-20260906-01",
                "CORR-20261117-01",
                "CORR-20261204-01",
                "CORR-20261206-01",
                "CORR-20261206-02",
            ],
        )
        self.assertIn("https://github.com/", self.corrections.get("issue_report_url", ""))

    def test_constituent_person_ids_on_display_edges(self):
        person_ids = {p["id"] for p in self.entities["persons"]}
        edges_with_persons = [
            f for f in self.routes_geo["features"]
            if len(f["properties"].get("constituent_person_ids", [])) > 0
        ]
        self.assertGreaterEqual(len(edges_with_persons), 20)
        for feat in self.routes_geo["features"]:
            cpids = feat["properties"].get("constituent_person_ids")
            self.assertIsInstance(cpids, list)
            for pid in cpids:
                self.assertIn(pid, person_ids)

        # Carlos Strahen (probable_match across Curaçao->La Guaira & Barbados->La Guaira) and Joseph Weste
        edges_by_id = {f["id"]: f["properties"] for f in self.routes_geo["features"]}
        self.assertIn("person_carlos_strahen_1724_1725", edges_by_id["display_edge_place_curacao_place_la_guaira"]["constituent_person_ids"])
        self.assertIn("person_carlos_strahen_1724_1725", edges_by_id["display_edge_place_barbados_place_la_guaira"]["constituent_person_ids"])
        self.assertIn("person_joseph_weste_1724_1725", edges_by_id["display_edge_place_curacao_place_la_guaira"]["constituent_person_ids"])

    def test_ui_components_wired(self):
        with open(os.path.join(REPO_ROOT, "src/components/map/MapViewport.astro"), "r", encoding="utf-8") as f:
            mv = f.read()
        with open(os.path.join(REPO_ROOT, "src/lib/map/routeStyle.ts"), "r", encoding="utf-8") as f:
            rs = f.read()
        self.assertIn('data-locator-tab="convoys"', mv)
        self.assertIn('data-convoy-item-wrap', mv)
        self.assertIn('buildRoutePaintStyle', mv)
        self.assertIn('selection?.kind === "person"', rs)

        with open(os.path.join(REPO_ROOT, "src/components/timeline/TimelineRail.astro"), "r", encoding="utf-8") as f:
            tr = f.read()
        self.assertIn('data-open-methodology', tr)
        self.assertIn('cc:open-methodology', tr)

        with open(os.path.join(REPO_ROOT, "src/components/evidence/SourceDrawer.astro"), "r", encoding="utf-8") as f:
            sd = f.read()
        self.assertIn('drawer.setAttribute("data-mode", "methodology")', sd)
        self.assertIn('renderMethodologyReport', sd)


if __name__ == "__main__":
    unittest.main()
