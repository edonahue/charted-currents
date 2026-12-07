"""Unit tests for the IMLM UKDA 852135 reproducible source adapter."""

import os
import unittest

from data.pipeline.adapters.imlm_adapter import (
    DEFAULT_SOURCE_ROWS_PATH,
    IMLMAdapter,
)


class TestIMLMAdapter(unittest.TestCase):
    def test_committed_source_rows_transform_cleanly(self):
        self.assertTrue(
            os.path.exists(DEFAULT_SOURCE_ROWS_PATH),
            f"Missing derived fixture: {DEFAULT_SOURCE_ROWS_PATH}",
        )
        candidates = IMLMAdapter.load_and_transform_candidates(DEFAULT_SOURCE_ROWS_PATH)
        self.assertEqual(len(candidates), 14)

        by_id = {c["raw_record"]["IdShip"]: c for c in candidates}
        expected_routes = {
            "961": ("place_bristol", "place_antigua"),
            "1043": ("place_martinique", "place_nantes"),
            "1072": ("place_london", "place_antigua"),
            "1332": ("place_martinique", "place_nantes"),
            "1367": ("place_antigua", "place_london"),
            "1394": ("place_rochelle", "place_st_domingo"),
            "1407": ("place_st_domingo", "place_nantes"),
            "1612": ("place_martinique", "place_nantes"),
            "1678": ("place_st_domingo", "place_rochelle"),
            "1699": ("place_nantes", "place_martinique"),
            "1735": ("place_martinique", "place_rochelle"),
            "1942": ("place_martinique", "place_rochelle"),
            "2073": ("place_st_domingo", "place_nantes"),
            "2121": ("place_martinique", "place_rochelle"),
        }
        for sid, (exp_orig, exp_dest) in expected_routes.items():
            self.assertIn(sid, by_id)
            cand = by_id[sid]
            self.assertEqual(cand["source_id"], "src_imlm_ukda_852135")
            self.assertEqual(cand["upstream_archive_source_id"], "src_tna_hca_32")
            self.assertTrue(
                str(cand["upstream_archive_reference"]).startswith("TNA HCA 32/"),
                f"Expected TNA HCA 32/ upstream ref for IdShip {sid}",
            )
            self.assertEqual(cand["inspection_state"], "dataset_record_inspected")
            self.assertEqual(cand["normalized_fields"]["origin_place_id"], exp_orig)
            self.assertEqual(cand["normalized_fields"]["destination_place_id"], exp_dest)
            self.assertGreaterEqual(len(cand["crew_candidates"]), 2)

    def test_raw_orthography_and_missing_values_preserved_honestly(self):
        cand = IMLMAdapter.transform_source_row({
            "IdShip": "1072",
            "ShipSource": "53",
            "ShipName": "Carlisle Merhcant",
            "ShipDateYear": "1703",
            "ShipDateMonth": "10",
            "ShipTonnage": "150",
            "ShipJournBegin": "London",
            "ShipJournEnd": "Antego",
            "ShipConstrPlace": "No data on form",
            "crew_rows": [],
        })
        self.assertEqual(cand["raw_record"]["ShipName"], "Carlisle Merhcant")
        self.assertEqual(cand["name_attestations"][0]["raw_name"], "Carlisle Merhcant")
        self.assertEqual(cand["normalized_fields"]["destination_place_id"], "place_antigua")
        # Raw source literal preserved verbatim; missing-value normalization applied only to normalized_fields
        self.assertEqual(cand["raw_record"]["ShipConstrPlace"], "No data on form")
        self.assertIsNone(cand["normalized_fields"]["construction_origin"])

    def test_non_french_bare_st_domingo_remains_ambiguous(self):
        cand = IMLMAdapter.transform_source_row({
            "IdShip": "999999",
            "ShipSource": "1",
            "ShipName": "Test Vessel of London",
            "ShipDateYear": "1705",
            "ShipDateMonth": "6",
            "ShipTonnage": "100",
            "ShipOwnRes": "London",
            "ShipJournBegin": "London",
            "ShipJournEnd": "St Domingo",
            "ShipConstrPlace": "London",
            "crew_rows": [],
        })
        self.assertEqual(cand["normalized_fields"]["origin_place_id"], "place_london")
        self.assertIsNone(cand["normalized_fields"]["destination_place_id"])
        self.assertEqual(cand["normalized_fields"]["destination_resolution_status"], "ambiguous_requires_context")


if __name__ == "__main__":
    unittest.main()
