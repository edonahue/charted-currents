"""Unit tests for the Nationaal Archief 2.22.24 (Sailing Letters) EAD XML adapter."""

import json
import os
import unittest

from data.pipeline.adapters.na_sailing_letters_adapter import (
    DEFAULT_SOURCE_ROWS_PATH,
    NASailingLettersAdapter,
    parse_dutch_ship_clauses,
)

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))


class TestNASailingLettersAdapter(unittest.TestCase):

    def test_single_ship_clause_with_origin_and_master(self):
        clauses = parse_dutch_ship_clauses(
            "Schip Endeavour van Barbados onder leiding van John Money;"
        )
        self.assertEqual(len(clauses), 1)
        self.assertEqual(clauses[0]["raw_vessel_name"], "Endeavour")
        self.assertEqual(clauses[0]["raw_origin_descriptor"], "Barbados")
        self.assertEqual(clauses[0]["raw_master_name"], "John Money")

    def test_single_ship_clause_without_origin(self):
        clauses = parse_dutch_ship_clauses(
            "Schip Nostra Seniora Concepcion y St Joseph onder leiding van Antonio de Witte;"
        )
        self.assertEqual(len(clauses), 1)
        self.assertEqual(
            clauses[0]["raw_vessel_name"], "Nostra Seniora Concepcion y St Joseph"
        )
        self.assertIsNone(clauses[0]["raw_origin_descriptor"])
        self.assertEqual(clauses[0]["raw_master_name"], "Antonio de Witte")

    def test_unknown_master_normalized_to_none(self):
        clauses = parse_dutch_ship_clauses(
            "Schip St Peter van Amsterdam onder leiding van onbekend;"
        )
        self.assertEqual(len(clauses), 1)
        self.assertEqual(clauses[0]["raw_vessel_name"], "St Peter")
        self.assertEqual(clauses[0]["raw_origin_descriptor"], "Amsterdam")
        self.assertIsNone(clauses[0]["raw_master_name"])

    def test_compound_multi_ship_semicolon_splitting(self):
        clauses = parse_dutch_ship_clauses(
            "Schip Elizabeth van Plymouth onder leiding van Thomas Parrett; "
            "Schip Mary van Nantes onder leiding van Stephen Destix;"
        )
        self.assertEqual(len(clauses), 2)
        self.assertEqual(clauses[0]["raw_vessel_name"], "Elizabeth")
        self.assertEqual(clauses[0]["raw_origin_descriptor"], "Plymouth")
        self.assertEqual(clauses[0]["raw_master_name"], "Thomas Parrett")
        self.assertEqual(clauses[1]["raw_vessel_name"], "Mary")
        self.assertEqual(clauses[1]["raw_origin_descriptor"], "Nantes")
        self.assertEqual(clauses[1]["raw_master_name"], "Stephen Destix")

    def test_committed_source_rows_transform_cleanly(self):
        self.assertTrue(
            os.path.exists(DEFAULT_SOURCE_ROWS_PATH),
            f"Missing derived fixture: {DEFAULT_SOURCE_ROWS_PATH}",
        )
        candidates = NASailingLettersAdapter.load_and_transform_candidates(
            DEFAULT_SOURCE_ROWS_PATH
        )
        self.assertEqual(len(candidates), 13)

        by_unitid = {c["raw_record"]["unitid"]: c for c in candidates}
        expected_origins = {
            "HCA32-11.380": "place_cadiz",
            "HCA32-11.391": None,
            "HCA32-8B.58": "place_barbados",
            "HCA32-9.46": "place_bristol",
            "HCA32-10.13": "place_amsterdam",
            "HCA32-8A.44": "place_plymouth",
            "HCA32-10.112": "place_nantes",
            "HCA32-10.192": "place_rochelle",
            "HCA32-12.417": "place_seville",
            "HCA32-9.74": "place_le_havre",
            "HCA32-9.116": "place_bordeaux",
            "HCA32-1827.71": "place_nantes",
            "HCA32-1827.8": "place_st_malo",
        }
        for unitid, expected_origin in expected_origins.items():
            self.assertIn(unitid, by_unitid)
            cand = by_unitid[unitid]
            self.assertEqual(
                cand["normalized_fields"]["recorded_origin_place_id"],
                expected_origin,
                f"Origin mismatch for {unitid}",
            )
            self.assertIsNone(
                cand["normalized_fields"]["destination_place_id"],
                f"NA metadata_only adapter must not fabricate destination for {unitid}",
            )
            self.assertEqual(cand["inspection_state"], "metadata_only")
            self.assertEqual(cand["source_id"], "src_na_2_22_24_sailing_letters")
            self.assertEqual(cand["upstream_archive_source_id"], "src_tna_hca_32")
            self.assertTrue(
                str(cand["persistent_handle"]).startswith("http://hdl.handle.net/10648/"),
                f"Expected persistent hdl.handle.net link for {unitid}",
            )
            self.assertGreater(cand["scan_count"], 0)
            self.assertEqual(
                cand["name_attestations"][0]["attestation_relationship"],
                "catalogue_title_variant",
            )

    def test_no_local_na_scan_images_hosted(self):
        acq_dir = os.path.join(
            REPO_ROOT, "data", "source_acquisitions", "na_2_22_24_sailing_letters"
        )
        image_exts = (".jpg", ".jpeg", ".png", ".tif", ".tiff", ".jp2", ".webp")
        for root, _, files in os.walk(acq_dir):
            for fname in files:
                self.assertFalse(
                    fname.lower().endswith(image_exts),
                    f"Non-commercial NA scan image must not be hosted locally: {fname}",
                )


if __name__ == "__main__":
    unittest.main()
