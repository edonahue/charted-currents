export const ENTITY_KINDS = ["ship", "port", "voyage", "person", "event", "convoy"] as const;
export type EntityKind = (typeof ENTITY_KINDS)[number];

export const EVIDENCE_STATES = [
  "documented",
  "probable_match",
  "reconstructed",
  "contextual",
] as const;
export type EvidenceState = (typeof EVIDENCE_STATES)[number];

export const GEOMETRY_KINDS = [
  "endpoints_only",
  "schematic",
  "observed_track",
  "reconstructed_route",
] as const;
export type GeometryKind = (typeof GEOMETRY_KINDS)[number];

export const GEOGRAPHIC_PRECISIONS = [
  "colony_or_island",
  "populated_place",
  "port_city",
  "port_town",
  "province_or_region",
] as const;
export type GeographicPrecision = (typeof GEOGRAPHIC_PRECISIONS)[number];

export const COMMODITY_FACETS = [
  "cacao",
  "tobacco",
  "specie",
  "indigo",
  "cotton",
  "sugar",
  "tortoiseshell",
  "copper",
] as const;
export type CommodityFacet = (typeof COMMODITY_FACETS)[number];

export const INSPECTION_STATES = [
  "dataset_record_inspected",
  "digital_content_inspected",
  "metadata_only",
  "upstream_cited_only",
] as const;
export type InspectionState = (typeof INSPECTION_STATES)[number];

export type EvidenceLayer =
  | "historical_document_text"
  | "archival_catalogue_metadata"
  | "scholarly_dataset_value"
  | "historical_map_label"
  | "modern_authority_label"
  | "project_editorial_label";

export type AttestationLanguage = "es" | "en" | "fr" | "nl" | "und";

export const ATTESTATION_RELATIONSHIPS = [
  "source_transcription",
  "historical_variant",
  "catalogue_title_variant",
  "editorial_normalization",
  "modern_preferred_label",
] as const;
export type AttestationRelationship = (typeof ATTESTATION_RELATIONSHIPS)[number];

export interface NameAttestation {
  raw_name: string;
  evidence_layer: EvidenceLayer;
  language: AttestationLanguage;
  attestation_relationship: AttestationRelationship;
  source_record_id: string;
  normalized_search_key?: string;
}

export type CoverageSampleType =
  | "continuous_chronological_sample"
  | "discrete_carrera_records"
  | "discrete_archival_metadata_sample";

export interface PublishedSourceCoverage {
  source_id: string;
  short_label: string;
  sample_type?: CoverageSampleType;
  source_declared_scope: {
    start_year: number;
    end_year: number;
    description: string;
  };
  local_database_scope?: {
    start_year: number;
    end_year: number;
    record_count: number;
    description: string;
  };
  project_reviewed_sample: {
    start_year: number;
    end_year: number;
    sample_type: CoverageSampleType;
    discrete_years?: number[];
    record_count: number;
    caveat: string;
  };
}

export interface EntitySelection {
  kind: EntityKind;
  id: string;
}

export type Selection = EntitySelection | null;

export interface PublishedPlace {
  id: string;
  canonical_name: string;
  raw_source_name: string;
  endonym?: string;
  attestations?: NameAttestation[];
  region: string;
  geographic_precision: GeographicPrecision;
  coordinates: [number, number];
  geometry_provenance: string;
  source_assertion_ids?: string[];
  notes?: string;
}

export interface PublishedPortFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  properties: {
    id: string;
    canonical_name: string;
    raw_source_name: string;
    region: string;
    geographic_precision: GeographicPrecision;
    geometry_provenance: string;
    commodity_facets?: CommodityFacet[];
    commodity_year_tokens?: string[];
    source_assertion_ids?: string[];
    notes?: string;
  };
}

export interface PublishedPortFeatureCollection {
  type: "FeatureCollection";
  features: PublishedPortFeature[];
}

export interface PublishedDisplayEdgeFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
  properties: {
    id: string;
    origin_place_id: string;
    destination_place_id: string;
    origin_name: string;
    destination_name: string;
    route_group_id: string;
    constituent_vessel_ids: string[];
    constituent_convoy_ids?: string[];
    constituent_person_ids?: string[];
    constituent_route_ids: string[];
    constituent_assertion_ids: string[];
    constituent_source_ids?: string[];
    commodity_facets?: CommodityFacet[];
    commodity_year_tokens?: string[];
    commodity_vessel_count?: number;
    record_count: number;
    member_years: number[];
    associated_record_year: number;
    temporal_extent: {
      start_year: number | null;
      end_year: number | null;
      temporal_basis: string;
    };
    geometry_kind: GeometryKind;
    evidence_state: EvidenceState;
    is_track_observed: boolean;
    geometry_provenance: string;
    notes?: string;
  };
}

export interface PublishedArchivalRoute {
  id: string;
  vessel_id: string;
  origin_place_id: string;
  destination_place_id: string;
  date_display: string;
  associated_record_year?: number | null;
  associated_record_year_end?: number | null;
  associated_record_month?: number | null;
  temporal_basis?: string;
  date_precision?: string;
  commodity_facets?: CommodityFacet[];
  geometry_kind: GeometryKind;
  evidence_state: EvidenceState;
  is_track_observed: boolean;
  geometry_provenance: string;
  source_assertion_ids: string[];
  notes?: string;
}

export type PublishedRouteFeature = PublishedDisplayEdgeFeature;

export interface PublishedRouteFeatureCollection {
  type: "FeatureCollection";
  features: PublishedDisplayEdgeFeature[];
  archival_routes?: PublishedArchivalRoute[];
}

export interface ComponentRightsEntry {
  component:
    | "finding_aid_metadata"
    | "dataset_factual_rows"
    | "digitized_scans"
    | "cartographic_raster"
    | "archival_manuscript"
    | "published_transcription"
    | "institutional_heritage_record";
  rights_state:
    | "cc0_public_domain"
    | "public_domain"
    | "open_data_commons_dbcl"
    | "open_access_research"
    | "non_commercial_link_only"
    | "restricted_upstream";
  hosting_policy:
    | "publish_derived"
    | "host_public_domain"
    | "link_only_do_not_host"
    | "upstream_reference_only";
  license_url?: string;
  notes?: string;
}

export interface PublishedSource {
  id: string;
  title: string;
  creator: string;
  holding_institution: string;
  stable_identifier: string;
  item_url?: string;
  rights_posture: string;
  public_use_basis: string;
  attribution_required: boolean;
  credit_line: string;
  component_rights?: ComponentRightsEntry[];
  notes?: string;
}

export interface PublishedSourceRecord {
  id: string;
  source_id: string;
  record_type: string;
  native_identifier: string;
  inspection_state: InspectionState;
  upstream_archive_source_id?: string;
  upstream_archive_reference?: string;
  parent_ship_record_id?: string;
  persistent_handle?: string;
  mets_manifest_url?: string;
  scan_count?: number;
  record_url?: string;
}

export interface PublishedAssertion {
  id: string;
  source_record_id: string;
  field: string;
  raw_value?: string;
  derived_value?: string;
  derivation_method?: string;
  source_assertion_id?: string;
  [key: string]: unknown;
}

export type OccurrenceContextKind =
  | "prize_capture"
  | "voyage_register"
  | "maritime_survey"
  | "institutional_heritage_interpretation";

export interface PublishedShipOccurrence {
  id: string;
  source_record_id: string;
  record_context?: OccurrenceContextKind;
  raw_name: string;
  attestations?: NameAttestation[];
  raw_tonnage?: string | null;
  raw_construction_place?: string | null;
  reported_age_years?: number;
  recorded_master?: string | null;
  recorded_year?: number;
  recorded_date?: string | null;
  date_precision?: "day" | "month" | "year" | "circa";
  recorded_origin_descriptor_raw?: string | null;
  recorded_origin_place_id?: string | null;
  recorded_voyage_origin?: string | null;
  recorded_muster_place?: string | null;
  recorded_voyage_destination?: string | null;
  reported_owner_residence?: string | null;
  recorded_capture_location?: string | null;
  recorded_capture_date?: string | null;
  fleet_convoy?: FleetConvoyContext;
  fleet_convoy_display?: string | null;
  archival_register_reference?: string | null;
  recorded_goods_summary?: string | null;
  recorded_goods_value_text?: string | null;
  goods_occurrence_ids?: string[];
  assertion_ids: string[];
}

export type ConvoyKind = "historical_convoy" | "carrier_classification";

export interface FleetConvoyContext {
  convoy_kind?: ConvoyKind;
  convoy_id?: string;
  native_fleet_id: number;
  source_record_id: string;
  assertion_ids: string[];
  fleet_title: string;
  raw_compound_description?: string;
  commander_display?: string;
  fleet_origin?: string;
  fleet_destination?: string;
  recorded_date_display?: string;
  year?: number;
  project_derived_linked_navio_row_count?: number;
  source_citation?: string;
}

export interface PublishedConvoy {
  id: string;
  native_fleet_id: number;
  canonical_title: string;
  raw_fleet_title?: string | null;
  raw_compound_description: string;
  commander_display: string;
  fleet_origin: string;
  fleet_destination: string;
  origin_place_id?: string | null;
  destination_place_id?: string | null;
  recorded_date_display: string;
  year: number;
  start_year: number;
  end_year: number;
  evidence_state: EvidenceState;
  source_id: string;
  source_record_id: string;
  source_citation?: string | null;
  notes_raw?: string | null;
  editorial_note?: string | null;
  dataset_linked_navio_row_count: number;
  ship_occurrence_ids: string[];
  vessel_ids: string[];
  route_ids: string[];
  display_edge_ids: string[];
  commodity_facets: CommodityFacet[];
  assertion_ids: string[];
}

export interface PublishedPersonOccurrence {
  id: string;
  source_record_id: string;
  raw_name: string;
  role: "master" | "commander" | "mariner" | "merchant";
  ship_occurrence_id?: string;
  vessel_name_raw?: string;
  year_as_recorded?: number;
  year_end_as_recorded?: number;
  departure_place_raw?: string;
  arrival_place_raw?: string;
  origin_descriptor_raw?: string;
  assertion_ids: string[];
}

export interface PublishedPerson {
  id: string;
  canonical_name: string;
  raw_source_name?: string;
  roles: string[];
  evidence_state: EvidenceState;
  recorded_year_range?: [number, number];
  occurrence_year_range?: [number, number];
  member_occurrence_years?: number[];
  active_year_range?: [number, number];
  occurrence_ids: string[];
  source_record_ids: string[];
  attestations?: NameAttestation[];
  notes?: string;
}

export interface PublishedCrewOccurrence {
  id: string;
  source_record_id: string;
  ship_occurrence_id: string;
  first_name: string;
  last_name: string;
  age_as_recorded?: number;
  rank_as_recorded: string;
  birthplace_as_recorded?: string;
  residence_as_recorded?: string;
  muster_place_as_recorded?: string;
  subject_of_as_recorded?: string;
  signature_recorded?: string;
  assertion_ids: string[];
}

export interface PublishedGoodsOccurrence {
  id: string;
  source_record_id: string;
  ship_occurrence_id: string;
  commodity_ref_key: number;
  recorded_commodity_label: string;
  commodity_facet?: string;
  raw_quantity: number;
  parsed_quantity: number | null;
  measure_ref_key: number;
  recorded_measure_label: string | null;
  recorded_consignee?: string | null;
  raw_notes?: string | null;
  goods_value_text?: string | null;
  assertion_ids: string[];
}

export interface PublishedShip {
  id: string;
  canonical_name: string;
  disambiguation_display?: string | null;
  attestations?: NameAttestation[];
  evidence_state: EvidenceState;
  occurrence_ids: string[];
  reported_burden_display: string;
  construction_display?: string | null;
  owner_display?: string | null;
  voyage_display: string;
  capture_display?: string | null;
  master_display?: string | null;
  fleet_display?: string | null;
  register_display?: string | null;
  recorded_goods_display?: string | null;
  goods_summary_display?: string | null;
  goods_value_display?: string | null;
  privateering_engagement?: PublishedPrivateeringEngagement | null;
}

export interface PublishedPrivateeringEngagement {
  cross_archive_resolution_state?: string;
  cross_archive_note?: string;
  engagement_display: string;
  resistance_display: string;
  plunder_display: string;
  petition_display: string;
  report_date: string;
  calendar_ref: string;
  upstream_ref: string;
  source_id: string;
  assertion_ids: string[];
}

export interface PublishedEntityResolutionEdge {
  occurrence_id: string;
  target_entity_id: string;
  resolution_state: string;
  resolver: string;
  evidence_assertions: string[];
}

export interface PublishedEvent {
  id: string;
  title: string;
  date: string;
  calendar_system?: string;
  place_id: string;
  vessel_id?: string;
  kind: string;
  evidence_state: EvidenceState;
  summary: string;
  sources: string[];
  assertion_ids: string[];
}

export interface PublishedVisualGeoreference {
  coordinates: [[number, number], [number, number], [number, number], [number, number]];
  projection: string;
  method: string;
  gcp_count: number;
  rmse_approx_km?: number;
  epistemic_disclaimer: string;
}

export interface PublishedVisual {
  id: string;
  title: string;
  creators: string[];
  date_display: string;
  year_recorded?: number;
  is_uncertain: boolean;
  source_id: string;
  holding_institution: string;
  call_number: string;
  digital_id: string;
  item_url: string;
  rights_state: string;
  credit_line: string;
  asset_path: string;
  rectified_asset_path?: string;
  georeference?: PublishedVisualGeoreference;
  assertion_ids: string[];
  notes?: string;
}

export const LOSS_KINDS = [
  "shipwreck",
  "grounding",
  "hurricane_loss",
  "fire",
  "sunk",
  "missing",
  "abandoned",
  "destroyed",
] as const;
export type LossKind = (typeof LOSS_KINDS)[number];

export const PUBLICATION_PRECISIONS = [
  "exact_public",
  "generalized_public",
  "named_area_only",
  "withheld_sensitive",
] as const;
export type PublicationPrecision = (typeof PUBLICATION_PRECISIONS)[number];

export const WRECK_RESOLUTION_STATES = [
  "documented_identity",
  "probable_match",
  "unresolved",
  "rejected_match",
] as const;
export type WreckResolutionState = (typeof WRECK_RESOLUTION_STATES)[number];

export const OBJECT_RELATION_KINDS = [
  "recovered_from_wreck_site",
  "associated_with_ship",
  "depicts_ship",
  "commemorates_ship",
  "document_from_or_about_ship",
] as const;
export type ObjectRelationKind = (typeof OBJECT_RELATION_KINDS)[number];

export interface PublishedShipLossEvent {
  id: string;
  ship_id: string;
  convoy_id?: string | null;
  reported_place_id?: string | null;
  loss_kind: LossKind;
  evidence_state: EvidenceState;
  recorded_date_display: string;
  start_year?: number | null;
  end_year?: number | null;
  reported_region_label: string;
  raw_incidence_text: string;
  summary?: string;
  source_record_id: string;
  assertion_ids: string[];
}

export interface PublishedWreckSite {
  id: string;
  site_name: string;
  site_authority_ids?: string[];
  discovery_date_display?: string | null;
  publication_precision: PublicationPrecision;
  publication_geometry: [number, number] | null;
  public_location_summary: string;
  location_policy: string;
  site_status?: string;
  managing_authority: string;
  source_record_id: string;
  assertion_ids: string[];
}

export interface PublishedShipWreckResolution {
  id: string;
  wreck_site_id: string;
  ship_id: string;
  resolution_state: WreckResolutionState;
  evidence_basis: string;
  resolver: string;
  reviewed_at: string;
  source_record_id: string;
  assertion_ids: string[];
}

export interface PublishedArchaeologicalInvestigation {
  id: string;
  wreck_site_id: string;
  investigation_kind: string;
  date_range: string;
  institution_or_team: string;
  summary?: string;
  source_record_id: string;
  assertion_ids: string[];
}

export interface PublishedMuseumObject {
  id: string;
  holding_institution: string;
  custody_note: string;
  accession_or_catalog_id: string;
  title: string;
  object_type?: string;
  material?: string;
  object_url?: string | null;
  image_url?: string | null;
  image_rights?: string | null;
  source_record_id: string;
  assertion_ids: string[];
}

export interface PublishedObjectRelation {
  id: string;
  object_id: string;
  relation_kind: ObjectRelationKind;
  target_id: string;
  evidence_state: EvidenceState;
  source_record_id: string;
  assertion_ids: string[];
}

export interface PublishedEntities {
  ship_occurrences: PublishedShipOccurrence[];
  crew_occurrences: PublishedCrewOccurrence[];
  person_occurrences?: PublishedPersonOccurrence[];
  goods_occurrences?: PublishedGoodsOccurrence[];
  ships: PublishedShip[];
  persons?: PublishedPerson[];
  convoys?: PublishedConvoy[];
  ship_loss_events?: PublishedShipLossEvent[];
  wreck_sites?: PublishedWreckSite[];
  ship_wreck_resolutions?: PublishedShipWreckResolution[];
  archaeological_investigations?: PublishedArchaeologicalInvestigation[];
  museum_objects?: PublishedMuseumObject[];
  object_relations?: PublishedObjectRelation[];
  entity_resolution_edges: PublishedEntityResolutionEdge[];
  places: PublishedPlace[];
  routes?: PublishedArchivalRoute[];
  visuals: PublishedVisual[];
  source_coverages?: PublishedSourceCoverage[];
}

export interface PublishedEvents {
  events: PublishedEvent[];
}

export interface PublishedSources {
  sources: PublishedSource[];
  source_records: PublishedSourceRecord[];
  assertions: PublishedAssertion[];
}

export interface PublishedManifest {
  version: string;
  corpusId: string;
  corpusTitle: string;
  publishedAt: string;
  reviewStatus: string;
  counts: Record<string, number>;
}

export interface PublishedCorrectionEntry {
  id: string;
  date: string;
  status: string;
  first_corrected_version: string;
  category: string;
  summary: string;
  impacted_objects: string[];
}

export interface PublishedCorrections {
  log_doc: string;
  policy_doc: string;
  issue_report_url: string;
  corrections: PublishedCorrectionEntry[];
}

export interface DatasetContextCounterpart {
  crespo_lugar_id: number | null;
  source_label: string;
  total_records: number;
  recorded_as_destination: number;
  recorded_as_origin: number;
}

export interface DatasetContextPeriodData {
  period_id: "all" | "1684-1695" | "1702-1712";
  period_label: string;
  start_year: number;
  end_year: number;
  total_records: number;
  records_with_origin: number;
  records_with_destination: number;
  both_endpoint_records: number;
  departure_records?: number;
  arrival_records?: number;
  top_counterparts: DatasetContextCounterpart[];
}

export interface PublishedPlaceDatasetContext {
  canonical_place_id: string;
  canonical_name: string;
  status: "mapped" | "unmapped";
  crespo_lugar_id: number | null;
  source_native_label: string | null;
  geographic_precision?: string;
  coverage_caveat: string;
  periods: Record<string, DatasetContextPeriodData> | null;
}

export interface PublishedDatasetContext {
  metadata: {
    version: string;
    source_dataset: string;
    source_tables: string[];
    source_mdb_sha256: string;
    mapping_version: string;
    mapping_file_sha256: string;
    generator_version: string;
    generator_sha256: string;
    counting_unit: string;
    baseline_period: string;
    total_records_in_baseline: number;
    period_presets: string[];
    derivation_class: string;
    epistemic_disclaimer: string;
  };
  places: Record<string, PublishedPlaceDatasetContext>;
}

