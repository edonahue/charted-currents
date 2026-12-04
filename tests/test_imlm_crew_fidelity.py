import csv
import os
import re
import unittest
import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CORPUS_PATH = os.path.join(ROOT, "data", "reviewed_corpus.yml")
CREW_CSV_PATH = os.path.join(ROOT, "data", "raw", "imlm_ukda_852135", "Crew.csv")

# The 22 legacy Phase 1 IMLM crew IDs withdrawn and replaced in CORR-20261204-01
WITHDRAWN_LEGACY_CREW_IDS = {
    "5320", "5321", "5301", "5189", "5190", "5174",
    "3816", "3817", "3037", "3038", "4901", "4902",
    "3832", "3833", "3145", "3146", "4001", "4002",
    "4821", "4822", "4873", "4874",
}


class TestImlmCrewAndDateRangeFidelity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(CORPUS_PATH, "r", encoding="utf-8") as f:
            cls.corpus = yaml.safe_load(f)

    def test_withdrawn_legacy_crew_ids_removed(self):
        occ_ids = {c["id"] for c in self.corpus.get("crew_occurrences", [])}
        sr_ids = {s["id"] for s in self.corpus.get("source_records", [])}
        ast_ids = {a["id"] for a in self.corpus.get("assertions", [])}

        for cid in WITHDRAWN_LEGACY_CREW_IDS:
            self.assertNotIn(f"occ_crew_{cid}", occ_ids, f"Withdrawn legacy occ_crew_{cid} still present")
            self.assertNotIn(f"sr_imlm_crew_{cid}", sr_ids, f"Withdrawn legacy sr_imlm_crew_{cid} still present")
            self.assertNotIn(f"ast_crew_{cid}", ast_ids, f"Withdrawn legacy ast_crew_{cid} still present")

    def test_person_occurrence_date_ranges_preserved(self):
        ast_by_id = {a["id"]: a for a in self.corpus.get("assertions", [])}
        found_6087 = False
        for po in self.corpus.get("person_occurrences", []):
            if po["id"] == "occ_person_crespo_6087_master":
                found_6087 = True
                self.assertEqual(po.get("year_as_recorded"), 1674)
                self.assertEqual(po.get("year_end_as_recorded"), 1675)

            for aid in po.get("assertion_ids", []):
                ast = ast_by_id.get(aid, {})
                if ast.get("field") == "year" and isinstance(ast.get("raw_value"), str):
                    m = re.match(r"^(\d{4})\s*[-–]\s*(\d{4})$", ast["raw_value"].strip())
                    if m:
                        self.assertEqual(
                            po.get("year_as_recorded"),
                            int(m.group(1)),
                            f"{po['id']} start year mismatch against {aid}",
                        )
                        self.assertEqual(
                            po.get("year_end_as_recorded"),
                            int(m.group(2)),
                            f"{po['id']} end year mismatch against {aid}",
                        )
        self.assertTrue(found_6087, "Expected occ_person_crespo_6087_master in reviewed_corpus.yml")

    @unittest.skipUnless(os.path.exists(CREW_CSV_PATH), "Local gitignored IMLM Crew.csv not present")
    def test_all_crew_occurrences_match_pinned_crew_csv(self):
        with open(CREW_CSV_PATH, "r", encoding="latin-1") as f:
            crew_by_id = {row["IdCrew"].strip(): row for row in csv.DictReader(f)}

        crew_occs = self.corpus.get("crew_occurrences", [])
        self.assertGreaterEqual(len(crew_occs), 63)

        for occ in crew_occs:
            cid = occ["id"].split("_")[-1]
            sid = occ["ship_occurrence_id"].split("_")[-1]
            self.assertIn(cid, crew_by_id, f"{occ['id']} IdCrew {cid} missing from pinned Crew.csv")
            row = crew_by_id[cid]

            self.assertEqual(
                sid,
                row["IdSchipVerwijzing"].strip(),
                f"{occ['id']} ship_occurrence_id {sid} != Crew.csv IdSchipVerwijzing {row['IdSchipVerwijzing']}",
            )
            corpus_name = f"{occ.get('first_name', '')} {occ.get('last_name', '')}".strip()
            csv_name = f"{row['CrewFirstName'].strip()} {row['CrewLastName'].strip()}".strip()
            self.assertEqual(corpus_name, csv_name, f"{occ['id']} name mismatch vs Crew.csv")

            csv_rank = (row.get("CrewRank") or "").strip()
            corpus_rank = (occ.get("rank_as_recorded") or "").strip()
            if csv_rank and csv_rank.lower() not in ("no data on form", "unknown", "?", "none", "na", "n/a"):
                self.assertEqual(corpus_rank, csv_rank, f"{occ['id']} rank mismatch vs Crew.csv")


if __name__ == "__main__":
    unittest.main()
