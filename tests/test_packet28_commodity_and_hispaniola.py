import json
import math
import os
import unittest
import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CORPUS_PATH = os.path.join(ROOT, "data", "reviewed_corpus.yml")
ENTITIES_PATH = os.path.join(ROOT, "public", "data", "entities.json")
PORTS_GEOJSON_PATH = os.path.join(ROOT, "public", "data", "ports.geojson")
ROUTES_GEOJSON_PATH = os.path.join(ROOT, "public", "data", "routes.geojson")
MANIFEST_PATH = os.path.join(ROOT, "public", "data", "manifest.json")


def haversine_km(c1, c2):
    lon1, lat1 = map(math.radians, c1)
    lon2, lat2 = map(math.radians, c2)
    dlon = lon2 - lon1
    dlat = lat2 - lat1
    a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 6371.0 * 2 * math.asin(math.sqrt(a))


class TestPacket28CommodityAndHispaniola(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(CORPUS_PATH, "r", encoding="utf-8") as f:
            cls.corpus = yaml.safe_load(f)
        with open(ENTITIES_PATH, "r", encoding="utf-8") as f:
            cls.entities = json.load(f)
        with open(PORTS_GEOJSON_PATH, "r", encoding="utf-8") as f:
            cls.ports_geo = json.load(f)
        with open(ROUTES_GEOJSON_PATH, "r", encoding="utf-8") as f:
            cls.routes_geo = json.load(f)
        with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
            cls.manifest = json.load(f)

    def test_corpus_version_at_least_2_0_0(self):
        parts = tuple(int(x) for x in str(self.manifest["version"]).split("."))
        self.assertGreaterEqual(parts, (2, 0, 0))

    def test_hispaniola_spatial_separation(self):
        places_by_id = {p["id"]: p for p in self.entities["places"]}
        st_dom = places_by_id["place_st_domingo"]
        santo_dom = places_by_id["place_santo_domingo"]

        # French Saint-Domingue reference must sit on western Hispaniola (west of -71.5°)
        self.assertLess(st_dom["coordinates"][0], -71.5)
        self.assertEqual(st_dom["geographic_precision"], "colony_or_island")
        self.assertEqual(st_dom["geometry_provenance"], "modern_generalized_navigation_reference")

        # Spanish Santo Domingo remains at southeastern port coordinate
        self.assertAlmostEqual(santo_dom["coordinates"][0], -69.8833, places=3)
        self.assertEqual(santo_dom["geographic_precision"], "port_city")

        dist_km = haversine_km(st_dom["coordinates"], santo_dom["coordinates"])
        self.assertGreater(
            dist_km,
            200.0,
            f"Expected >200 km separation between French Saint-Domingue and Spanish Santo Domingo; got {dist_km:.1f} km",
        )

    def test_all_eight_commodity_facets_compiled_onto_routes_and_ports(self):
        expected_facets = {
            "cacao",
            "tobacco",
            "specie",
            "indigo",
            "cotton",
            "sugar",
            "tortoiseshell",
            "copper",
        }
        route_facets = set()
        for f in self.routes_geo["features"]:
            facets = f["properties"].get("commodity_facets")
            self.assertIsInstance(facets, list)
            route_facets.update(facets)
        self.assertEqual(route_facets, expected_facets)

        port_facets = set()
        for f in self.ports_geo["features"]:
            facets = f["properties"].get("commodity_facets")
            self.assertIsInstance(facets, list)
            port_facets.update(facets)
        self.assertEqual(port_facets, expected_facets)

    def test_year_range_voyages_include_end_year_in_display_edge_member_years(self):
        edges_by_id = {f["id"]: f for f in self.routes_geo["features"]}
        # Ship 6087 (1674–1675) on Cádiz -> Santo Domingo must expose both 1674 and 1675 in member_years
        edge = edges_by_id["display_edge_place_cadiz_place_santo_domingo"]
        self.assertIn(1674, edge["properties"]["member_years"])
        self.assertIn(1675, edge["properties"]["member_years"])

    def test_constituent_paired_commodity_year_tokens_prevent_cross_voyage_false_match(self):
        edges_by_id = {f["id"]: f for f in self.routes_geo["features"]}
        # Curaçao -> Amsterdam has a 1706 voyage (no indigo) and 1700/1716/1727 indigo voyages.
        # Edge-level commodity_facets has 'indigo' and member_years has 1706,
        # but commodity_year_tokens must NOT pair indigo with any 1702–1712 year.
        cur_ams = edges_by_id["display_edge_place_curacao_place_amsterdam"]["properties"]
        self.assertIn("indigo", cur_ams["commodity_facets"])
        self.assertIn(1706, cur_ams["member_years"])
        tokens = set(cur_ams["commodity_year_tokens"])
        self.assertIn("indigo:1716", tokens)
        for yr in range(1702, 1713):
            self.assertNotIn(f"indigo:{yr}", tokens)


if __name__ == "__main__":
    unittest.main()
