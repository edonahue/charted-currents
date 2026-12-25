import type { PublishedRouteFeatureCollection } from "../domain/types";

export type RouteGeometryMode = "sea_lanes" | "direct_chords";

export type LonLat = [number, number];

interface WaypointNode {
  id: string;
  coord: LonLat;
}

interface WaypointEdge {
  to: string;
  costFactor?: number;
}

const SEA_NODES: WaypointNode[] = [
  // North Sea & English Channel
  { id: "heligoland_s", coord: [7.85, 54.0] },
  { id: "cuxhaven_off", coord: [8.65, 53.92] },
  { id: "elbe_brunsbuttel", coord: [9.14, 53.88] },
  { id: "elbe_gluckstadt", coord: [9.4, 53.76] },
  { id: "elbe_wedel", coord: [9.68, 53.57] },
  { id: "north_sea_ne", coord: [4.6, 53.35] },
  { id: "north_sea_dutch", coord: [3.7, 52.35] },
  { id: "maas_off", coord: [3.65, 52.05] },
  { id: "hook_of_holland", coord: [4.1, 51.98] },
  { id: "nieuwe_maas", coord: [4.26, 51.905] },
  { id: "dover_strait", coord: [1.55, 51.05] },
  { id: "chan_east", coord: [-0.85, 50.32] },
  { id: "spithead_e", coord: [-1.02, 50.73] },
  { id: "calshot_spit", coord: [-1.28, 50.79] },
  { id: "chan_mid", coord: [-3.25, 49.95] },
  { id: "exeter_off", coord: [-3.40, 50.56] },
  { id: "falmouth_s", coord: [-5.02, 49.85] },
  { id: "bristol_chan", coord: [-5.05, 51.25] },
  { id: "st_georges_chan", coord: [-5.55, 52.2] },
  { id: "anglesey_nw", coord: [-4.75, 53.55] },
  { id: "liverpool_off", coord: [-3.65, 53.52] },
  { id: "lands_end_w", coord: [-6.05, 50.05] },
  { id: "ushant_nw", coord: [-5.65, 48.55] },
  { id: "casquets_n", coord: [-2.35, 49.92] },
  { id: "jersey_nw", coord: [-2.35, 49.36] },
  { id: "jersey_sw", coord: [-2.28, 49.14] },
  { id: "st_malo_off", coord: [-2.65, 48.95] },

  // Bay of Biscay, Iberia & Western Mediterranean
  { id: "nantes_off", coord: [-2.55, 47.05] },
  { id: "rochelle_off", coord: [-2.05, 46.05] },
  { id: "bordeaux_off", coord: [-1.85, 45.2] },
  { id: "biscay_se", coord: [-2.85, 44.15] },
  { id: "santona_n", coord: [-3.45, 43.75] },
  { id: "cantabrian_nw", coord: [-7.4, 44.45] },
  { id: "biscay_w", coord: [-5.85, 46.6] },
  { id: "finisterre_off", coord: [-9.95, 43.15] },
  { id: "cascais_sw", coord: [-9.52, 38.65] },
  { id: "tagus_mouth", coord: [-9.30, 38.68] },
  { id: "lisbon_off", coord: [-10.25, 38.65] },
  { id: "st_vincent_off", coord: [-9.75, 36.65] },
  { id: "guadalquivir_off", coord: [-6.55, 36.74] },
  { id: "cadiz_off", coord: [-6.85, 36.32] },
  { id: "gibraltar_bay_s", coord: [-5.39, 36.03] },
  { id: "gibraltar_strait", coord: [-5.55, 35.95] },
  { id: "malaga_s", coord: [-4.40, 36.45] },
  { id: "alboran_sea", coord: [-2.1, 36.45] },
  { id: "cabrera_s", coord: [3.15, 38.65] },
  { id: "menorca_e", coord: [5.15, 39.95] },
  { id: "lion_gulf", coord: [4.55, 42.35] },

  // Project-Selected Trans-Atlantic Corridor Heuristics (Westbound vs Eastbound Visual Separation)
  { id: "azores_n", coord: [-28.5, 39.4] },
  { id: "azores_w", coord: [-46.5, 38.2] },
  { id: "bermuda_nw", coord: [-64.5, 34.8] },
  { id: "azores_s", coord: [-23.5, 34.2] },
  { id: "madeira_w", coord: [-16.6, 32.3] },
  { id: "tenerife_ne", coord: [-15.98, 28.62] },
  { id: "tenerife_s", coord: [-16.35, 27.85] },
  { id: "canary_nw", coord: [-16.6, 29.2] },
  { id: "canary_w", coord: [-21.0, 26.8] },
  { id: "trade_e", coord: [-34.5, 22.0] },
  { id: "trade_w", coord: [-48.5, 18.4] },
  { id: "antilles_e", coord: [-58.2, 15.8] },

  // Western Atlantic & Gulf of Mexico Sea Nodes
  { id: "boston_off", coord: [-70.45, 42.42] },
  { id: "cape_cod_off", coord: [-69.55, 42.05] },
  { id: "new_york_off", coord: [-73.5, 40.3] },
  { id: "chesapeake_bay_s", coord: [-76.02, 37.02] },
  { id: "chesapeake_off", coord: [-75.2, 36.8] },
  { id: "hatteras_off", coord: [-74.8, 35.2] },
  { id: "carolina_off", coord: [-77.1, 32.4] },
  { id: "st_aug_off", coord: [-80.10, 29.90] },
  { id: "florida_straits_n", coord: [-79.35, 27.6] },
  { id: "florida_straits_w", coord: [-80.4, 24.35] },
  { id: "old_bahama_n", coord: [-77.2, 23.15] },
  { id: "havana_off", coord: [-82.55, 23.75] },
  { id: "yucatan_chan", coord: [-85.45, 21.75] },
  { id: "honduras_off", coord: [-86.8, 16.6] },
  { id: "gulf_center", coord: [-89.4, 22.7] },
  { id: "campeche_w", coord: [-91.35, 20.55] },

  // Caribbean Basins & Passages
  { id: "caicos_pass", coord: [-72.3, 21.75] },
  { id: "windward_pass", coord: [-73.75, 19.95] },
  { id: "windward_s", coord: [-74.35, 19.55] },
  { id: "santiago_cuba_s", coord: [-75.85, 19.72] },
  { id: "guacanayabo_w", coord: [-77.85, 20.32] },
  { id: "cabo_cruz_sw", coord: [-77.95, 19.65] },
  { id: "puerto_rico_n", coord: [-66.15, 19.2] },
  { id: "anegada_pass", coord: [-63.75, 18.95] },
  { id: "mona_pass", coord: [-67.85, 18.35] },
  { id: "saona_s", coord: [-68.45, 17.85] },
  { id: "jamaica_w", coord: [-78.8, 18.1] },
  { id: "jamaica_se", coord: [-76.25, 17.5] },
  { id: "carib_n_hisp", coord: [-70.2, 17.4] },
  { id: "carib_central", coord: [-71.5, 14.8] },
  { id: "carib_e", coord: [-65.2, 14.6] },
  { id: "barbados_se", coord: [-58.8, 12.9] },
  { id: "trinidad_n", coord: [-61.45, 11.25] },
  { id: "trinidad_e", coord: [-60.35, 10.65] },
  { id: "orinoco_off", coord: [-60.15, 9.45] },
  { id: "bocas_nw", coord: [-61.82, 10.88] },
  { id: "paria_w", coord: [-61.72, 10.66] },
  { id: "guianas_shelf", coord: [-55.0, 7.6] },
  { id: "margarita_e", coord: [-63.7, 11.0] },
  { id: "margarita_ne", coord: [-63.74, 11.24] },
  { id: "margarita_n", coord: [-63.95, 11.36] },
  { id: "macanao_nw", coord: [-64.55, 11.25] },
  { id: "cumana_off", coord: [-64.55, 10.95] },
  { id: "la_guaira_off", coord: [-66.93, 11.05] },
  { id: "curacao_off", coord: [-68.93, 12.65] },
  { id: "aruba_off", coord: [-70.4, 12.65] },
  { id: "maracaibo_mouth", coord: [-71.35, 11.7] },
  { id: "guajira_n", coord: [-71.6, 12.75] },
  { id: "guajira_nw", coord: [-72.95, 12.58] },
  { id: "rio_hacha_nw", coord: [-73.05, 12.05] },
  { id: "santa_marta_off", coord: [-74.35, 11.42] },
  { id: "cartagena_off", coord: [-75.75, 11.15] },
  { id: "morrosquillo_w", coord: [-75.85, 9.65] },
  { id: "panama_off", coord: [-79.1, 10.35] },
];

const PLACE_GATEWAYS: Record<string, string[]> = {
  place_hamburg: ["elbe_wedel"],
  place_ameland: ["north_sea_ne"],
  place_texel: ["north_sea_ne", "north_sea_dutch"],
  place_amsterdam: ["north_sea_dutch", "north_sea_ne"],
  place_rotterdam: ["nieuwe_maas"],
  place_london: ["dover_strait", "north_sea_dutch"],
  place_dunkirk: ["dover_strait"],
  place_le_havre: ["chan_east", "dover_strait"],
  place_southampton: ["calshot_spit"],
  place_guernsey: ["chan_mid", "st_malo_off"],
  place_jersey: ["jersey_sw"],
  place_dartmouth: ["chan_mid", "chan_east"],
  place_exeter: ["exeter_off"],
  place_plymouth: ["chan_mid", "falmouth_s"],
  place_falmouth: ["falmouth_s"],
  place_biddeford: ["bristol_chan"],
  place_bristol: ["bristol_chan"],
  place_liverpool: ["liverpool_off"],
  place_st_malo: ["st_malo_off", "chan_mid"],
  place_brest: ["ushant_nw", "biscay_w"],
  place_nantes: ["nantes_off"],
  place_rochelle: ["rochelle_off"],
  place_bordeaux: ["bordeaux_off"],
  place_bilbao: ["biscay_se"],
  place_santona: ["santona_n"],
  place_san_sebastian: ["biscay_se"],
  place_seville: ["cadiz_off"],
  place_sanlucar_de_barrameda: ["guadalquivir_off"],
  place_cadiz: ["cadiz_off"],
  place_lisbon: ["tagus_mouth"],
  place_gibraltar: ["gibraltar_bay_s"],
  place_malaga: ["malaga_s"],
  place_port_mahon: ["menorca_e"],
  place_marseille: ["lion_gulf"],
  place_boston: ["boston_off"],
  place_new_york: ["new_york_off"],
  place_maryland: ["chesapeake_bay_s"],
  place_virginia: ["chesapeake_bay_s", "chesapeake_off"],
  place_south_carolina: ["carolina_off"],
  place_st_augustine: ["st_aug_off"],
  place_havana: ["havana_off", "florida_straits_w"],
  place_campeche: ["campeche_w"],
  place_honduras: ["honduras_off"],
  place_veracruz: ["gulf_center"],
  place_jamaica: ["jamaica_w", "jamaica_se"],
  place_port_royal: ["jamaica_se"],
  place_santiago_de_cuba: ["santiago_cuba_s"],
  place_bayamo: ["guacanayabo_w"],
  place_st_domingo: ["windward_pass", "jamaica_se"],
  place_santo_domingo: ["carib_n_hisp"],
  place_puerto_rico: ["puerto_rico_n", "mona_pass"],
  place_st_thomas: ["anegada_pass", "puerto_rico_n"],
  place_st_christopher: ["anegada_pass", "carib_e"],
  place_nevis: ["anegada_pass", "carib_e"],
  place_montserrat: ["antilles_e", "carib_e"],
  place_antigua: ["antilles_e", "carib_e"],
  place_guadeloupe: ["antilles_e", "carib_e"],
  place_martinique: ["antilles_e", "carib_e"],
  place_barbados: ["barbados_se", "antilles_e"],
  place_trinidad: ["paria_w"],
  place_orinoco: ["orinoco_off"],
  place_suriname: ["guianas_shelf"],
  place_margarita: ["margarita_e"],
  place_cumana: ["cumana_off"],
  place_la_guaira: ["la_guaira_off"],
  place_canarias: ["canary_nw", "canary_w"],
  place_santa_cruz_de_tenerife: ["tenerife_ne"],
  place_venezuela: ["la_guaira_off"],
  place_caracas: ["la_guaira_off"],
  place_curacao: ["curacao_off"],
  place_maracaibo: ["maracaibo_mouth"],
  place_rio_hacha: ["rio_hacha_nw"],
  place_santa_marta: ["santa_marta_off"],
  place_cartagena: ["cartagena_off"],
  place_tolu: ["morrosquillo_w"],
  place_portobelo: ["panama_off"],
};

const NODE_COORDS = new Map<string, LonLat>(SEA_NODES.map((n) => [n.id, n.coord]));
const GRAPH = new Map<string, WaypointEdge[]>(SEA_NODES.map((n) => [n.id, []]));

function linkBidirectional(a: string, b: string, factorAB = 1, factorBA = factorAB): void {
  GRAPH.get(a)?.push({ to: b, costFactor: factorAB });
  GRAPH.get(b)?.push({ to: a, costFactor: factorBA });
}

function linkDirected(a: string, b: string, costFactor = 1): void {
  GRAPH.get(a)?.push({ to: b, costFactor });
}

// Build maritime topology (zero land intersections between linked sea nodes)
linkBidirectional("elbe_wedel", "elbe_gluckstadt", 0.92);
linkBidirectional("elbe_gluckstadt", "elbe_brunsbuttel", 0.92);
linkBidirectional("elbe_brunsbuttel", "cuxhaven_off", 0.92);
linkBidirectional("cuxhaven_off", "heligoland_s", 0.92);
linkBidirectional("heligoland_s", "north_sea_ne", 0.94);
linkBidirectional("north_sea_ne", "north_sea_dutch");
linkBidirectional("north_sea_dutch", "maas_off", 0.92);
linkBidirectional("maas_off", "hook_of_holland", 0.92);
linkBidirectional("hook_of_holland", "nieuwe_maas", 0.92);
linkBidirectional("maas_off", "dover_strait", 0.94);
linkBidirectional("north_sea_dutch", "dover_strait");
linkBidirectional("dover_strait", "chan_east");
linkBidirectional("chan_east", "spithead_e", 0.92);
linkBidirectional("spithead_e", "calshot_spit", 0.92);
linkBidirectional("chan_east", "chan_mid");
linkBidirectional("exeter_off", "chan_mid", 0.92);
linkBidirectional("chan_mid", "falmouth_s");
linkBidirectional("falmouth_s", "lands_end_w");
linkBidirectional("falmouth_s", "ushant_nw");
linkBidirectional("chan_mid", "st_malo_off");
linkBidirectional("jersey_sw", "jersey_nw", 0.92);
linkBidirectional("jersey_nw", "casquets_n", 0.92);
linkBidirectional("casquets_n", "chan_east", 0.92);
linkBidirectional("casquets_n", "chan_mid", 0.92);
linkBidirectional("chan_mid", "ushant_nw");
linkBidirectional("st_malo_off", "ushant_nw");
linkBidirectional("bristol_chan", "lands_end_w");
linkBidirectional("lands_end_w", "st_georges_chan");
linkBidirectional("st_georges_chan", "bristol_chan");
linkBidirectional("st_georges_chan", "anglesey_nw");
linkBidirectional("anglesey_nw", "liverpool_off");
linkBidirectional("lands_end_w", "ushant_nw");
linkBidirectional("ushant_nw", "biscay_w");
linkBidirectional("nantes_off", "biscay_w");
linkBidirectional("rochelle_off", "biscay_w");
linkBidirectional("bordeaux_off", "biscay_w");
linkBidirectional("biscay_se", "biscay_w");
linkBidirectional("biscay_se", "bordeaux_off");
linkBidirectional("biscay_se", "cantabrian_nw");
linkBidirectional("santona_n", "biscay_se", 0.92);
linkBidirectional("santona_n", "cantabrian_nw", 0.94);
linkBidirectional("cantabrian_nw", "finisterre_off");
linkBidirectional("nantes_off", "rochelle_off");
linkBidirectional("rochelle_off", "bordeaux_off");
linkBidirectional("biscay_w", "finisterre_off");
linkBidirectional("finisterre_off", "lisbon_off");
linkBidirectional("tagus_mouth", "cascais_sw", 0.92);
linkBidirectional("cascais_sw", "lisbon_off", 0.92);
linkBidirectional("lisbon_off", "st_vincent_off");
linkBidirectional("st_vincent_off", "cadiz_off");
linkBidirectional("guadalquivir_off", "cadiz_off", 0.92);
linkBidirectional("cadiz_off", "gibraltar_strait");
linkBidirectional("gibraltar_bay_s", "gibraltar_strait", 0.92);
linkBidirectional("gibraltar_strait", "malaga_s", 0.94);
linkBidirectional("malaga_s", "alboran_sea", 0.94);
linkBidirectional("gibraltar_strait", "alboran_sea");
linkBidirectional("alboran_sea", "cabrera_s");
linkBidirectional("cabrera_s", "menorca_e");
linkBidirectional("menorca_e", "lion_gulf");

// Westbound Corridor Heuristics (Europe -> Caribbean display paths)
linkDirected("lands_end_w", "azores_s", 0.9);
linkDirected("ushant_nw", "azores_s", 0.85);
linkDirected("biscay_w", "azores_s", 1.0);
linkDirected("finisterre_off", "madeira_w", 0.96);
linkDirected("lisbon_off", "madeira_w", 0.92);
linkDirected("st_vincent_off", "madeira_w", 0.88);
linkDirected("cadiz_off", "madeira_w", 0.88);
linkDirected("azores_s", "madeira_w", 0.95);
linkDirected("azores_s", "bermuda_nw", 1.05);
linkDirected("azores_s", "trade_e", 0.92);
linkDirected("madeira_w", "canary_w", 0.88);
linkBidirectional("canary_nw", "madeira_w", 0.92);
linkBidirectional("tenerife_ne", "canary_nw", 0.92);
linkBidirectional("tenerife_ne", "tenerife_s", 0.92);
linkBidirectional("tenerife_s", "canary_w", 0.92);
linkBidirectional("canary_nw", "canary_w", 0.92);
linkBidirectional("madeira_w", "lisbon_off", 0.92);
linkDirected("madeira_w", "azores_n", 0.95);
linkDirected("canary_w", "trade_e", 0.86);
linkDirected("trade_e", "trade_w", 0.84);
linkDirected("trade_w", "antilles_e", 0.84);
linkDirected("trade_w", "anegada_pass", 0.9);
linkDirected("trade_w", "barbados_se", 0.9);

// Eastbound Return Corridor Heuristics (Caribbean/Americas -> Europe display paths)
linkDirected("florida_straits_w", "florida_straits_n", 0.82);
linkDirected("florida_straits_n", "carolina_off", 0.84);
linkDirected("carolina_off", "bermuda_nw", 0.84);
linkDirected("bermuda_nw", "azores_w", 0.85);
linkBidirectional("boston_off", "cape_cod_off", 0.9);
linkBidirectional("cape_cod_off", "new_york_off", 0.9);
linkBidirectional("bermuda_nw", "cape_cod_off", 0.92);
linkBidirectional("bermuda_nw", "new_york_off", 0.9);
linkBidirectional("carolina_off", "hatteras_off", 0.92);
linkBidirectional("hatteras_off", "chesapeake_off", 0.92);
linkBidirectional("chesapeake_bay_s", "chesapeake_off", 0.9);
linkBidirectional("chesapeake_off", "new_york_off", 0.92);
linkDirected("bermuda_nw", "chesapeake_off", 0.92);
linkDirected("chesapeake_off", "bermuda_nw", 0.9);
linkDirected("chesapeake_off", "azores_w", 0.88);
linkDirected("cape_cod_off", "azores_w", 0.88);
linkDirected("new_york_off", "azores_w", 0.88);
linkDirected("anegada_pass", "bermuda_nw", 0.92);
linkDirected("puerto_rico_n", "bermuda_nw", 0.92);
linkDirected("caicos_pass", "bermuda_nw", 0.9);
linkDirected("caicos_pass", "azores_w", 0.9);
linkDirected("anegada_pass", "azores_w", 0.92);
linkDirected("antilles_e", "azores_w", 1.02);
linkDirected("barbados_se", "azores_w", 1.06);
linkDirected("azores_w", "azores_n", 0.84);
linkDirected("azores_w", "azores_s", 0.96);
linkDirected("azores_n", "lands_end_w", 0.9);
linkDirected("azores_n", "ushant_nw", 0.88);
linkDirected("azores_n", "biscay_w", 0.88);
linkDirected("azores_n", "finisterre_off", 0.92);
linkDirected("azores_n", "lisbon_off", 0.92);
linkDirected("azores_s", "st_vincent_off", 0.95);
linkDirected("azores_s", "cadiz_off", 0.96);
// Fallback return connections so shortest-path always stays navigable
linkDirected("barbados_se", "trade_w", 1.35);
linkDirected("antilles_e", "trade_w", 1.35);
linkDirected("florida_straits_n", "florida_straits_w", 1.5);
linkDirected("carolina_off", "florida_straits_n", 1.1);
linkDirected("bermuda_nw", "caicos_pass", 1.3);
linkDirected("bermuda_nw", "anegada_pass", 1.3);

// Gulf & Antilles Passages (clearing Cuba, Hispaniola, Jamaica, Puerto Rico)
linkBidirectional("florida_straits_n", "st_aug_off");
linkBidirectional("st_aug_off", "carolina_off");
linkBidirectional("campeche_w", "gulf_center");
linkBidirectional("gulf_center", "yucatan_chan");
linkBidirectional("gulf_center", "havana_off", 1.08);
linkBidirectional("havana_off", "florida_straits_w", 0.92);
linkBidirectional("havana_off", "yucatan_chan", 0.95);
linkBidirectional("florida_straits_w", "old_bahama_n", 0.92);
linkBidirectional("old_bahama_n", "caicos_pass", 0.94);
linkBidirectional("yucatan_chan", "jamaica_w", 0.95);
linkBidirectional("honduras_off", "jamaica_w", 0.95);
linkBidirectional("honduras_off", "yucatan_chan", 0.95);
linkBidirectional("jamaica_w", "jamaica_se", 0.95);
linkBidirectional("jamaica_se", "windward_pass", 0.95);
linkBidirectional("santiago_cuba_s", "windward_s", 0.92);
linkBidirectional("windward_s", "windward_pass", 0.92);
linkBidirectional("windward_s", "carib_central", 0.95);
linkBidirectional("santiago_cuba_s", "jamaica_se", 0.94);
linkBidirectional("guacanayabo_w", "cabo_cruz_sw", 0.92);
linkBidirectional("cabo_cruz_sw", "jamaica_w", 0.94);
linkBidirectional("cabo_cruz_sw", "santiago_cuba_s", 0.94);
linkBidirectional("windward_pass", "caicos_pass", 0.95);
linkBidirectional("caicos_pass", "puerto_rico_n", 0.95);
linkBidirectional("puerto_rico_n", "anegada_pass", 0.95);
linkBidirectional("anegada_pass", "antilles_e", 0.95);
linkBidirectional("anegada_pass", "mona_pass", 0.96);
linkBidirectional("mona_pass", "puerto_rico_n", 0.96);
linkBidirectional("mona_pass", "saona_s", 0.94);
linkBidirectional("saona_s", "carib_n_hisp", 0.94);
linkBidirectional("mona_pass", "carib_e", 0.96);
linkBidirectional("carib_n_hisp", "jamaica_se", 0.95);
linkBidirectional("carib_n_hisp", "carib_central", 0.95);
linkBidirectional("jamaica_se", "carib_central", 0.98);
linkBidirectional("carib_central", "carib_e", 0.95);
linkBidirectional("carib_e", "antilles_e", 0.95);
linkBidirectional("antilles_e", "barbados_se", 0.95);
linkBidirectional("barbados_se", "guianas_shelf", 0.95);
linkBidirectional("orinoco_off", "guianas_shelf", 0.94);
linkBidirectional("orinoco_off", "trinidad_e", 0.92);
linkBidirectional("trinidad_e", "trinidad_n", 0.92);
linkBidirectional("trinidad_e", "barbados_se", 0.95);
linkBidirectional("barbados_se", "carib_e", 0.96);
linkBidirectional("trinidad_n", "barbados_se", 0.94);
linkBidirectional("trinidad_n", "antilles_e", 0.96);
linkBidirectional("trinidad_n", "bocas_nw", 0.94);
linkBidirectional("bocas_nw", "paria_w", 0.92);
linkBidirectional("bocas_nw", "margarita_e", 0.94);
linkBidirectional("trinidad_n", "margarita_ne", 0.92);
linkBidirectional("margarita_e", "margarita_ne", 0.9);
linkBidirectional("margarita_ne", "margarita_n", 0.9);
linkBidirectional("margarita_n", "macanao_nw", 0.92);
linkBidirectional("macanao_nw", "cumana_off", 0.92);
linkBidirectional("macanao_nw", "la_guaira_off", 0.94);
linkBidirectional("margarita_n", "curacao_off", 0.95);
linkBidirectional("margarita_n", "carib_e", 0.95);
linkBidirectional("cumana_off", "la_guaira_off", 0.94);
linkBidirectional("cumana_off", "barbados_se", 0.96);
linkBidirectional("cumana_off", "carib_e", 0.95);

// Southern Caribbean & Tierra Firme
linkBidirectional("carib_e", "la_guaira_off", 0.95);
linkBidirectional("antilles_e", "la_guaira_off", 1.02);
linkBidirectional("barbados_se", "la_guaira_off", 0.98);
linkBidirectional("la_guaira_off", "curacao_off", 0.92);
linkBidirectional("curacao_off", "carib_central", 0.94);
linkBidirectional("curacao_off", "mona_pass", 0.96);
linkBidirectional("curacao_off", "aruba_off", 0.92);
linkBidirectional("aruba_off", "maracaibo_mouth", 0.92);
linkBidirectional("aruba_off", "carib_central", 0.95);
linkBidirectional("aruba_off", "guajira_n", 0.92);
linkBidirectional("guajira_n", "carib_central", 0.94);
linkBidirectional("guajira_n", "guajira_nw", 0.92);
linkBidirectional("guajira_nw", "rio_hacha_nw", 0.92);
linkBidirectional("guajira_nw", "carib_central", 0.95);
linkBidirectional("rio_hacha_nw", "santa_marta_off", 0.92);
linkBidirectional("santa_marta_off", "cartagena_off", 0.94);
linkBidirectional("santa_marta_off", "carib_central", 0.94);
linkBidirectional("santa_marta_off", "jamaica_se", 0.96);
linkBidirectional("cartagena_off", "carib_central", 0.96);
linkBidirectional("cartagena_off", "jamaica_se", 0.98);
linkBidirectional("cartagena_off", "jamaica_w", 0.98);
linkBidirectional("cartagena_off", "morrosquillo_w", 0.92);
linkBidirectional("morrosquillo_w", "panama_off", 0.92);
linkBidirectional("cartagena_off", "panama_off", 0.94);
linkBidirectional("panama_off", "jamaica_w", 0.98);

function haversineKm(a: LonLat, b: LonLat): number {
  const toRad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * toRad;
  const dLon = (b[0] - a[0]) * toRad;
  const lat1 = a[1] * toRad;
  const lat2 = b[1] * toRad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function nearestGateways(coord: LonLat, count = 2): string[] {
  return [...SEA_NODES]
    .sort((a, b) => haversineKm(coord, a.coord) - haversineKm(coord, b.coord))
    .slice(0, count)
    .map((n) => n.id);
}

function findSeaPath(originId: string, originCoord: LonLat, destId: string, destCoord: LonLat): LonLat[] {
  const startGates = PLACE_GATEWAYS[originId] || nearestGateways(originCoord);
  const endGates = PLACE_GATEWAYS[destId] || nearestGateways(destCoord);
  const endSet = new Set(endGates);

  // Short adjacent harbor hop sharing a maritime gateway clears directly
  if (startGates.some((g) => endSet.has(g))) {
    const shared = startGates.find((g) => endSet.has(g))!;
    const gateCoord = NODE_COORDS.get(shared)!;
    return [originCoord, gateCoord, destCoord];
  }

  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const visited = new Set<string>();
  const queue: string[] = [];

  for (const g of startGates) {
    const c = haversineKm(originCoord, NODE_COORDS.get(g)!);
    dist.set(g, c);
    queue.push(g);
  }

  let bestGoal: { node: string; total: number } | null = null;
  while (queue.length > 0) {
    queue.sort((a, b) => (dist.get(a) ?? Infinity) - (dist.get(b) ?? Infinity));
    const u = queue.shift()!;
    if (visited.has(u)) continue;
    visited.add(u);
    const uDist = dist.get(u) ?? Infinity;
    if (bestGoal && uDist > bestGoal.total) break;

    if (endSet.has(u)) {
      const total = uDist + haversineKm(NODE_COORDS.get(u)!, destCoord);
      if (!bestGoal || total < bestGoal.total) bestGoal = { node: u, total };
    }

    const uCoord = NODE_COORDS.get(u)!;
    for (const edge of GRAPH.get(u) || []) {
      const vCoord = NODE_COORDS.get(edge.to)!;
      const alt = uDist + haversineKm(uCoord, vCoord) * (edge.costFactor ?? 1);
      if (alt < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, alt);
        prev.set(edge.to, u);
        queue.push(edge.to);
      }
    }
  }

  if (!bestGoal) return [originCoord, destCoord];

  const chain: LonLat[] = [];
  let cur: string | undefined = bestGoal.node;
  while (cur) {
    chain.unshift(NODE_COORDS.get(cur)!);
    cur = prev.get(cur);
  }
  return [originCoord, ...chain, destCoord];
}

const COASTAL_EXCLUSION_ZONES: Array<[number, number, number, number]> = [
  [-4.80, 51.45, -3.10, 53.30], // Wales interior
  [-70.65, 41.55, -69.98, 42.10], // Cape Cod interior arm
  [-4.65, 50.35, -2.90, 51.00], // Devon & East Cornwall inland (south of Bideford harbor)
  [-5.68, 50.08, -4.65, 50.45], // West Cornwall peninsula interior
  [-4.60, 47.65, -1.60, 48.65], // Brittany
  [-9.25, 36.70, -5.55, 41.80], // SW Iberia / Portugal / Andalusia
  [-6.25, 36.40, -5.30, 37.20], // Cádiz inland east
  [-9.15, 41.80, -6.00, 43.55], // Galicia / NW Spain
  [-81.70, 25.30, -80.15, 29.80], // South & East Florida peninsula
  [-83.80, 20.45, -75.20, 22.35], // Cuba interior
  [-76.80, 20.08, -74.25, 21.10], // Eastern Cuba (Oriente north of Santiago bay)
  [-75.55, 19.95, -74.25, 21.10], // Eastern Cuba (Guantánamo / Cabo Maisí peninsula)
  [-72.80, 18.25, -68.45, 19.75], // Hispaniola interior
  [-78.15, 17.85, -76.35, 18.42], // Jamaica interior
  [-67.15, 18.05, -65.65, 18.42], // Puerto Rico interior
  [-90.20, 18.50, -87.10, 21.30], // Yucatán Peninsula
  [1.15, 38.65, 1.65, 39.15],     // Ibiza & Formentera
  [2.30, 39.20, 3.55, 40.00],     // Mallorca
  [3.78, 39.80, 4.24, 40.08],     // Menorca interior
  [-72.90, 11.30, -71.30, 12.46], // Guajira Peninsula
  [-74.15, 10.60, -72.90, 11.34], // Sierra Nevada de Santa Marta / Tayrona
  [-64.35, 10.97, -63.81, 11.17], // Isla de Margarita interior & eastern El Agua peninsula
  [-64.05, 10.52, -62.00, 10.74], // Araya / Paria Peninsulas
  [3.50, 51.40, 4.35, 51.85],     // Zeeland / Goeree-Overflakkee islands
  [4.20, 51.945, 4.46, 52.10],    // Midden-Delfland mainland north of Nieuwe Maas
  [4.05, 51.78, 4.45, 51.88],     // Voorne-Putten mainland south of Nieuwe Maas
  [8.60, 53.30, 9.85, 53.54],     // Altes Land / Niedersachsen mainland south of Elbe
  [8.60, 53.54, 9.25, 53.78],     // Hadeln / Kehdingen bank south of Lower Elbe
  [6.80, 53.30, 8.55, 53.68],     // East Frisian coast / islands
  [8.95, 53.92, 10.20, 54.40],    // Dithmarschen / Schleswig-Holstein mainland north of Elbe
  [-2.23, 49.19, -2.02, 49.26],   // Jersey island interior
  [-1.95, 49.15, -1.20, 49.72],   // Cotentin / Cherbourg Peninsula
  [-6.55, 36.82, -6.32, 37.10],   // Doñana north of Guadalquivir mouth
  [-6.42, 36.60, -6.28, 36.74],   // Chipiona / Rota south of Guadalquivir mouth
  [-9.46, 38.74, -9.12, 38.98],   // Lisbon / Sintra peninsula north of Tagus mouth
  [-9.24, 38.45, -8.90, 38.62],   // Almada / Setúbal peninsula south of Tagus mouth
  [-76.10, 9.10, -75.62, 9.48],   // Sinú delta south of Gulf of Morrosquillo
  [-75.60, 9.80, -75.40, 10.30],  // Isla Barú / Cartagena coast north of Morrosquillo
  [-61.55, 10.05, -60.95, 10.80], // Trinidad island interior
  [-77.72, 19.82, -77.18, 20.18], // Cabo Cruz / Granma peninsula south of Guacanayabo
  [-4.30, 43.10, -3.55, 43.42],   // Cantabrian coast west of Santoña
];

function isInCoastalExclusionZone([lon, lat]: LonLat): boolean {
  for (let i = 0; i < COASTAL_EXCLUSION_ZONES.length; i++) {
    const [minLon, minLat, maxLon, maxLat] = COASTAL_EXCLUSION_ZONES[i];
    if (lon >= minLon && lon <= maxLon && lat >= minLat && lat <= maxLat) return true;
  }
  return false;
}

function segmentHitsCoastalExclusion(a: LonLat, b: LonLat): boolean {
  for (let s = 0; s <= 4; s++) {
    const u = s / 4;
    if (isInCoastalExclusionZone([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u])) {
      return true;
    }
  }
  return false;
}

function interpolateLinearSegment(p1: LonLat, p2: LonLat, subdivisions: number): LonLat[] {
  const seg: LonLat[] = [];
  for (let step = 1; step <= subdivisions; step++) {
    if (step === subdivisions) {
      seg.push(p2);
    } else {
      const u = step / subdivisions;
      seg.push([
        Number((p1[0] + (p2[0] - p1[0]) * u).toFixed(4)),
        Number((p1[1] + (p2[1] - p1[1]) * u).toFixed(4)),
      ]);
    }
  }
  return seg;
}

function evaluateCentripetalCatmullRom(p0: LonLat, p1: LonLat, p2: LonLat, p3: LonLat, u: number): LonLat {
  const d01 = Math.max(1e-4, Math.sqrt(Math.hypot(p1[0] - p0[0], p1[1] - p0[1])));
  const d12 = Math.max(1e-4, Math.sqrt(Math.hypot(p2[0] - p1[0], p2[1] - p1[1])));
  const d23 = Math.max(1e-4, Math.sqrt(Math.hypot(p3[0] - p2[0], p3[1] - p2[1])));

  const t0 = 0;
  const t1 = t0 + d01;
  const t2 = t1 + d12;
  const t3 = t2 + d23;
  const t = t1 + (t2 - t1) * u;

  const lerp = (a: LonLat, b: LonLat, ta: number, tb: number): LonLat => {
    const w = (t - ta) / (tb - ta);
    return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
  };

  const A1 = lerp(p0, p1, t0, t1);
  const A2 = lerp(p1, p2, t1, t2);
  const A3 = lerp(p2, p3, t2, t3);
  const B1 = lerp(A1, A2, t0, t2);
  const B2 = lerp(A2, A3, t1, t3);
  const C = lerp(B1, B2, t1, t2);
  return [Number(C[0].toFixed(4)), Number(C[1].toFixed(4))];
}

function smoothCatmullRom(points: LonLat[], subdivisions = 4): LonLat[] {
  if (points.length <= 2) return points;
  const out: LonLat[] = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];

    // Keep port-to-gateway harbor approach chords linear so ports never hook overland
    if (i === 0 || i === points.length - 2) {
      out.push(...interpolateLinearSegment(p1, p2, subdivisions));
      continue;
    }

    const p0 = points[i - 1];
    const p3 = points[i + 2];
    const seg: LonLat[] = [];
    for (let step = 1; step <= subdivisions; step++) {
      if (step === subdivisions) {
        seg.push(p2);
      } else {
        seg.push(evaluateCentripetalCatmullRom(p0, p1, p2, p3, step / subdivisions));
      }
    }

    // Fall back to direct open-water chord if interior curve intrudes into a coastal exclusion zone
    const rawHitsLand = segmentHitsCoastalExclusion(p1, p2);
    if (!rawHitsLand) {
      let splineHitsLand = false;
      let prev = p1;
      for (const next of seg) {
        if (segmentHitsCoastalExclusion(prev, next)) {
          splineHitsLand = true;
          break;
        }
        prev = next;
      }
      if (splineHitsLand) {
        out.push(...interpolateLinearSegment(p1, p2, subdivisions));
        continue;
      }
    }

    out.push(...seg);
  }
  // Exact pinning guarantees endpoint coincidence with ports.geojson coordinates
  out[0] = points[0];
  out[out.length - 1] = points[points.length - 1];
  return out;
}

function stableHash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function applyLateralCorridorOffset(
  coords: LonLat[],
  corridorRank: number,
  corridorSize: number,
  microOffset: number,
  canonicalDirection: boolean,
): LonLat[] {
  if (coords.length <= 2) return coords;
  const centeredIndex = corridorSize > 1 ? corridorRank - (corridorSize - 1) / 2 : 0;
  const chordKm = haversineKm(coords[0], coords[coords.length - 1]);
  const bandDeg = chordKm < 450 ? 0.18 : 0.28;
  const maxOffsetDeg = bandDeg * centeredIndex + microOffset;
  if (Math.abs(maxOffsetDeg) < 0.01) return coords;

  const first = canonicalDirection ? coords[0] : coords[coords.length - 1];
  const last = canonicalDirection ? coords[coords.length - 1] : coords[0];
  const dx = last[0] - first[0];
  const dy = last[1] - first[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const result: LonLat[] = [coords[0]];
  for (let idx = 1; idx < coords.length - 1; idx++) {
    const pt = coords[idx];
    const t = idx / (coords.length - 1);
    const weight = Math.sin(Math.PI * t);
    const candidate: LonLat = [
      Number((pt[0] + nx * maxOffsetDeg * weight).toFixed(4)),
      Number((pt[1] + ny * maxOffsetDeg * weight).toFixed(4)),
    ];
    const prevPt = result[result.length - 1];
    const hitsPoint = !isInCoastalExclusionZone(pt) && isInCoastalExclusionZone(candidate);
    const hitsSeg = !segmentHitsCoastalExclusion(prevPt, pt) && segmentHitsCoastalExclusion(prevPt, candidate);
    // Preserve coastal clearance: if shifting an offshore point or its connecting segment hits land, keep unshifted point
    if (hitsPoint || hitsSeg) {
      result.push(pt);
    } else {
      result.push(candidate);
    }
  }
  result.push(coords[coords.length - 1]);
  return result;
}

/**
 * Project direct archival endpoint chords (`geometry_kind: "endpoints_only"`, `is_track_observed: false`)
 * into clean land-avoiding schematic sea lanes or return raw 2-point chords when `"direct_chords"` is chosen.
 */
export function projectSeaLaneFeatureCollection(
  routes: PublishedRouteFeatureCollection,
  mode: RouteGeometryMode = "sea_lanes",
): PublishedRouteFeatureCollection {
  if (mode === "direct_chords") {
    return {
      ...routes,
      features: routes.features.map((f) => ({
        ...f,
        properties: {
          ...f.properties,
          is_track_observed: false,
          display_geometry_mode: "direct_chords",
        } as any,
      })),
    };
  }

  const rawPaths = routes.features.map((f) => {
    const coords = f.geometry.coordinates;
    const origin = coords[0];
    const dest = coords[coords.length - 1];
    return {
      feature: f,
      origin,
      dest,
      polyline: findSeaPath(f.properties.origin_place_id, origin, f.properties.destination_place_id, dest),
    };
  });

  // Group edges sharing unordered corridor pairs so bidirectional and parallel routes fan cleanly
  const corridorGroups = new Map<string, string[]>();
  for (const item of rawPaths) {
    const pairKey = [item.feature.properties.origin_place_id, item.feature.properties.destination_place_id]
      .sort()
      .join("::");
    const list = corridorGroups.get(pairKey) || [];
    list.push(item.feature.id);
    corridorGroups.set(pairKey, list);
  }
  for (const list of corridorGroups.values()) list.sort();

  const projected = rawPaths.map(({ feature, polyline }) => {
    const pairKey = [feature.properties.origin_place_id, feature.properties.destination_place_id].sort().join("::");
    const group = corridorGroups.get(pairKey) || [feature.id];
    const rank = group.indexOf(feature.id);
    const canonicalDirection = feature.properties.origin_place_id < feature.properties.destination_place_id;
    const microJitter = ((stableHash(feature.id) % 5) - 2) * 0.025;
    const smooth = smoothCatmullRom(polyline, 4);
    const dispersed = applyLateralCorridorOffset(
      smooth,
      rank,
      group.length,
      microJitter,
      canonicalDirection,
    );

    return {
      ...feature,
      geometry: {
        ...feature.geometry,
        coordinates: dispersed,
      },
      properties: {
        ...feature.properties,
        geometry_kind: "endpoints_only" as const,
        is_track_observed: false as const,
        display_geometry_mode: "sea_lanes",
      } as any,
    };
  });

  return {
    ...routes,
    features: projected,
  };
}
