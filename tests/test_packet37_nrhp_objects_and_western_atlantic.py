#!/usr/bin/env python3
"""
tests/test_packet37_nrhp_objects_and_western_atlantic.py

Tests Packet 37 (corpus 2.6.0):
1. NRHP 01000529 (FMSF 8SL00024) Urca de Lima acquisition, coordinate-free extraction, 1985 survey,
   2 museum_objects + 2 object_relations promote cleanly with zero UTM/GPS coordinate leaks and zero
   monetary valuation keys.
2. Corpus 2.6.0 counts and non-merge invariance between ship_santisima_trinidad_1712 (6666) and
   ship_urca_de_lima_1715.
3. docs/WESTERN_ATLANTIC_COVERAGE_RESEARCH.md covers current MapLibre/Moll limits, coastal corridor
   extensions, Whydah Gally, Sea Venture, and Stephen Hopkins occurrence-level resolution rules.
"""

import json
import os
import re
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PUBLIC_DATA = os.path.join(REPO_ROOT, "public", "data")


class TestPacket37NrhpObjectsAndWesternAtlantic(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(PUBLIC_DATA, "manifest.json"), "r", encoding="utf-8") as f:
            cls.manifest = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "entities.json"), "r", encoding="utf-8") as f:
            cls.entities = json.load(f)
        with open(os.path.join(PUBLIC_DATA, "sources.json"), "r", encoding="utf-8") as f:
            cls.sources = json.load(f)

    def test_corpus_2_6_0_counts(self):
        self.assertGreaterEqual(tuple(int(x) for x in self.manifest["version"].split(".")), (2, 6, 0))
        c = self.manifest["counts"]
        self.assertGreaterEqual(c["sources"], 14)
        self.assertGreaterEqual(c["archaeological_investigations"], 2)
        self.assertGreaterEqual(c["museum_objects"], 2)
        self.assertGreaterEqual(c["object_relations"], 2)
        self.assertGreaterEqual(c["ships"], 118)
        self.assertGreaterEqual(c["places"], 46)
        self.assertGreaterEqual(c["convoys"], 12)
        self.assertGreaterEqual(c["display_edges"], 59)

    def test_nrhp_01000529_objects_and_coordinate_protection(self):
        sites = {w["id"]: w for w in self.entities["wreck_sites"]}
        urca_site = sites["wreck_site_urca_de_lima"]
        self.assertIn("NRIS 01000529", urca_site["site_authority_ids"])
        self.assertIn("Florida Master Site File 8SL00024 (Wedge Wreck / SL24)", urca_site["site_authority_ids"])
        self.assertEqual(urca_site["publication_precision"], "named_area_only")
        self.assertIsNone(urca_site["publication_geometry"])

        # Zero UTM/GPS coordinate values across candidate extract transcriptions & NRHP assertions
        ext_path = os.path.join(REPO_ROOT, "data/candidates/nps/nrhp_01000529_extract.json")
        with open(ext_path, "r", encoding="utf-8") as f:
            ext_data = json.load(f)
        tx_text = "\n".join(ext_data["verified_visual_transcriptions"].values())
        self.assertFalse(re.search(r"\bUTM\b|\bEasting\b|\bNorthing\b|\bZone\s+1[0-9]\b|\b\d{6,7}\b", tx_text, re.I))
        self.assertNotIn("27.49", tx_text)
        self.assertNotIn("-80.30", tx_text)
        nrhp_asts = [a for a in self.sources["assertions"] if a["source_record_id"] == "sr_nps_nrhp_01000529"]
        self.assertEqual(len(nrhp_asts), 5)
        for ast in nrhp_asts:
            self.assertEqual(ast["risk_class"], "A")
            self.assertFalse(re.search(r"\bUTM\b|\bEasting\b|\bNorthing\b|\b\d{6,7}\b", ast["raw_value"], re.I))

        # 2 investigations & 2 objects with explicit custody and zero valuation keys
        invs = {i["id"]: i for i in self.entities["archaeological_investigations"]}
        self.assertIn("inv_urca_de_lima_survey_1985", invs)
        self.assertEqual(invs["inv_urca_de_lima_survey_1985"]["date_range"], "1985")

        objs = {o["id"]: o for o in self.entities["museum_objects"]}
        self.assertEqual(set(objs.keys()), {"obj_urca_ft_pierce_ordnance", "obj_urca_1987_preserve_plaque"})
        for obj in objs.values():
            for vk in ("estimated_value", "treasure_value", "auction_value", "market_value"):
                self.assertNotIn(vk, obj)
            self.assertIn("npgallery.nps.gov", obj["object_url"])
            self.assertTrue(len(obj["custody_note"]) > 20)

        rels = {r["id"]: r for r in self.entities["object_relations"]}
        self.assertEqual(rels["objrel_urca_ordnance_site"]["relation_kind"], "recovered_from_wreck_site")
        self.assertEqual(rels["objrel_urca_ordnance_site"]["target_id"], "wreck_site_urca_de_lima")
        self.assertEqual(rels["objrel_urca_plaque_ship"]["relation_kind"], "commemorates_ship")
        self.assertEqual(rels["objrel_urca_plaque_ship"]["target_id"], "ship_urca_de_lima_1715")

        # Santísima Trinidad (6666) must remain separate from Urca de Lima
        ships = {s["id"]: s for s in self.entities["ships"]}
        self.assertNotEqual(
            ships["ship_santisima_trinidad_1712"]["occurrence_ids"],
            ships["ship_urca_de_lima_1715"]["occurrence_ids"],
        )

    def test_western_atlantic_research_study_exists_and_scoped(self):
        doc_path = os.path.join(REPO_ROOT, "docs/WESTERN_ATLANTIC_COVERAGE_RESEARCH.md")
        self.assertTrue(os.path.exists(doc_path))
        with open(doc_path, "r", encoding="utf-8") as f:
            doc = f.read()
        for term in ("INITIAL_MAP_VIEW", "Whydah Gally", "Sea Venture", "Stephen Hopkins", "34.00°N", "named_area_only"):
            self.assertIn(term, doc)


if __name__ == "__main__":
    unittest.main()
