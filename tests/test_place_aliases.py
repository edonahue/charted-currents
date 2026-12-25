#!/usr/bin/env python3
"""
tests/test_place_aliases.py

Unit tests for data/mapping/place_aliases.yml and PlaceAliasResolver:
- Multilingual alias folding (NFKD accents, exonyms/endonyms)
- Source-native Crespo LUGARES ID precedence
- Explicit homonym exclusions (Cartagena Murcia, Santo Domingo La Rioja,
  Alajar FK corruption 217, Cabo de Corrientes 1657, Saint-Domingue vs Santo Domingo)
- Deterministic unmapped handling (no synthetic place_* fabrication)
"""

import os
import sys
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, REPO_ROOT)

from data.pipeline.adapters.crespo_adapter import CrespoAdapter, PlaceAliasResolver


class TestPlaceAliasAuthority(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.resolver = PlaceAliasResolver()

    def test_veracruz_portobelo_santo_domingo_source_ids(self):
        self.assertEqual(self.resolver.resolve("Veracruz", 990), ("place_veracruz", "mapped_by_source_id"))
        self.assertEqual(self.resolver.resolve("Portobelo", 751), ("place_portobelo", "mapped_by_source_id"))
        self.assertEqual(self.resolver.resolve("Santo Domingo", 858), ("place_santo_domingo", "mapped_by_source_id"))

    def test_multilingual_alias_folding(self):
        self.assertEqual(self.resolver.resolve("Vera Cruz"), ("place_veracruz", "mapped_by_alias"))
        self.assertEqual(self.resolver.resolve("Porto Belo"), ("place_portobelo", "mapped_by_alias"))
        self.assertEqual(self.resolver.resolve("La Habana"), ("place_havana", "mapped_by_alias"))
        self.assertEqual(self.resolver.resolve("Londres"), ("place_london", "mapped_by_alias"))
        self.assertEqual(self.resolver.resolve("Cádiz"), ("place_cadiz", "mapped_by_alias"))
        self.assertEqual(self.resolver.resolve("Cartagena de Indias"), ("place_cartagena", "mapped_by_alias"))

    def test_homonym_exclusions_blocked(self):
        # Cartagena (Murcia) LUGARES 218 must NOT resolve to Cartagena de Indias
        self.assertEqual(self.resolver.resolve("Cartagena (Murcia)", 218), (None, "excluded_homonym"))
        # Broken Crespo FK LUGARES 217 (Alajar) with text 'Cartagena' must be excluded
        self.assertEqual(self.resolver.resolve("Cartagena", 217), (None, "excluded_homonym"))
        # Santo Domingo (La Rioja) LUGARES 859 must NOT resolve to colonial Santo Domingo
        self.assertEqual(self.resolver.resolve("Santo Domingo (La Rioja)", 859), (None, "excluded_homonym"))
        # Cabo de Corrientes LUGARES 1657 must NOT resolve to Havana
        self.assertEqual(self.resolver.resolve("Cabo de Corrientes (Cuba-La Habana)", 1657), (None, "excluded_homonym"))

    def test_french_saint_domingue_distinct_from_spanish_santo_domingo(self):
        st_dom, _ = self.resolver.resolve("Saint-Domingue")
        santo_dom, _ = self.resolver.resolve("Santo Domingo", 858)
        self.assertEqual(st_dom, "place_st_domingo")
        self.assertEqual(santo_dom, "place_santo_domingo")
        self.assertNotEqual(st_dom, santo_dom)

    def test_bare_st_domingo_requires_french_context(self):
        # Bare 'St Domingo' without French voyage context must not silently merge into French Saint-Domingue
        self.assertEqual(self.resolver.resolve("St Domingo"), (None, "ambiguous_requires_context"))
        self.assertEqual(self.resolver.resolve("St Domingo", context="english_colonial"), (None, "ambiguous_requires_context"))
        # Explicit French Atlantic / IMLM French voyage context resolves deterministically to place_st_domingo
        self.assertEqual(
            self.resolver.resolve("St Domingo", context="imlm_french_voyage"),
            ("place_st_domingo", "mapped_by_context_alias"),
        )
        self.assertEqual(
            self.resolver.resolve("St Domingo", context="french_atlantic"),
            ("place_st_domingo", "mapped_by_context_alias"),
        )

    def test_unmapped_place_returns_none_not_fabricated_id(self):
        place_id, status = self.resolver.resolve("Puerto del Principe", 1328)
        self.assertIsNone(place_id)
        self.assertEqual(status, "unresolved_candidate")

    def test_crespo_adapter_preserves_raw_values_and_resolves_authority(self):
        row = {
            "ID": 2841,
            "ESPECTRO DEL NAVIO": "Nuestra Señora de la Buenadicha",
            "ALIAS": "La Ninfa",
            "AÑO": "1721",
            "TONELAJE": "116, 2/5",
            "FABRICA": "Inglaterra",
            "CAPITAN / MAESTRE": "Domingo de Eguía",
            "PUERTO DE SALIDA": "Cádiz",
            "PUERTO DE PARTIDA": 195,
            "PUERTO DE LLEGADA": "Veracruz",
            "PUERTO DE ARRIBADA": 990,
            "FUENTE": "A.G.I. CONTRATACION,2918, N.4, R.2",
        }
        env = CrespoAdapter.transform_source_row(row)
        self.assertEqual(env["normalized_fields"]["origin_place_id"], "place_cadiz")
        self.assertEqual(env["normalized_fields"]["destination_place_id"], "place_veracruz")
        self.assertEqual(env["normalized_fields"]["destination_resolution_status"], "mapped_by_source_id")
        self.assertEqual(env["raw_record"]["departure_place"], "Cádiz")
        self.assertEqual(env["raw_record"]["arrival_place"], "Veracruz")
        self.assertEqual(len(env["name_attestations"]), 2)


if __name__ == "__main__":
    unittest.main()
