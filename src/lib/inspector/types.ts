import type {
  EntityKind,
  PublishedDatasetContext,
  PublishedEntities,
  PublishedEvent,
  PublishedRouteFeatureCollection,
  PublishedSources,
  Selection,
} from "../domain/types";
import type { CommodityFilterState } from "../state/commodityFilter";
import type { TimeFilterState } from "../state/timeFilter";

export type RelationType = "LOCATION" | "VESSEL" | "EVENT" | "ROUTE" | "PERSON" | "CONVOY";

export type ViewKey = "place" | "ship" | "event" | "voyage" | "person" | "convoy";

export interface InspectorDom {
  kickerEl: HTMLElement | null;
  badgeWrap: HTMLElement | null;
  badgeEl: HTMLElement | null;
  titleEl: HTMLElement | null;
  subtitleEl: HTMLElement | null;
  periodNotice: HTMLElement | null;
  periodNoticeText: HTMLElement | null;
  views: Record<ViewKey, HTMLElement | null>;
  place: {
    rawName: HTMLElement | null;
    precision: HTMLElement | null;
    coords: HTMLElement | null;
    geomProv: HTMLElement | null;
    note: HTMLElement | null;
    visualWrap: HTMLElement | null;
    visualDesc: HTMLElement | null;
    connectionsWrap: HTMLElement | null;
    connectionsList: HTMLElement | null;
    evidenceBtn: HTMLButtonElement | null;
    datasetContextWrap: HTMLElement | null;
    contextSummary: HTMLElement | null;
    contextRoles: HTMLElement | null;
    contextOverlapNote: HTMLElement | null;
    contextBaselineNote: HTMLElement | null;
    contextCounterpartsWrap: HTMLElement | null;
    contextPeriodLabel: HTMLElement | null;
    contextCounterpartsList: HTMLElement | null;
    contextCaveat: HTMLElement | null;
  };
  ship: {
    rawName: HTMLElement | null;
    tonnage: HTMLElement | null;
    construction: HTMLElement | null;
    ownerRow: HTMLElement | null;
    owner: HTMLElement | null;
    masterRow: HTMLElement | null;
    master: HTMLElement | null;
    fleetRow: HTMLElement | null;
    fleet: HTMLElement | null;
    voyageLabel: HTMLElement | null;
    voyage: HTMLElement | null;
    captureRow: HTMLElement | null;
    capture: HTMLElement | null;
    registerRow: HTMLElement | null;
    register: HTMLElement | null;
    crewSection: HTMLElement | null;
    crewTbody: HTMLElement | null;
    provenanceTitle: HTMLElement | null;
    upstreamRef: HTMLElement | null;
    fleetContext: HTMLElement | null;
    fleetKicker: HTMLElement | null;
    fleetTitleLabel: HTMLElement | null;
    fleetTitle: HTMLElement | null;
    fleetCommanderRow: HTMLElement | null;
    fleetCommander: HTMLElement | null;
    fleetRouteRow: HTMLElement | null;
    fleetRoute: HTMLElement | null;
    fleetContextNote: HTMLElement | null;
    fleetInspectConvoyBtn: HTMLButtonElement | null;
    fleetEvidenceBtn: HTMLButtonElement | null;
    connectionsWrap: HTMLElement | null;
    connectionsList: HTMLElement | null;
    evidenceBtn: HTMLButtonElement | null;
    goodsSection: HTMLElement | null;
    goodsValueBanner: HTMLElement | null;
    goodsTotalValue: HTMLElement | null;
    goodsSummaryBox: HTMLElement | null;
    goodsSummaryText: HTMLElement | null;
    goodsDiscrepancyNote: HTMLElement | null;
    goodsBadges: HTMLElement | null;
    goodsConsigneesNote: HTMLElement | null;
    goodsConsigneesText: HTMLElement | null;
    goodsMeasureNote: HTMLElement | null;
    goodsMeasureText: HTMLElement | null;
    goodsEvidenceBtn: HTMLButtonElement | null;
    privateeringSection: HTMLElement | null;
    privateeringEngagement: HTMLElement | null;
    privateeringResistance: HTMLElement | null;
    privateeringPlunder: HTMLElement | null;
    privateeringLinkageWrap: HTMLElement | null;
    privateeringLinkageState: HTMLElement | null;
    privateeringLinkageNote: HTMLElement | null;
    privateeringPetition: HTMLElement | null;
    privateeringUpstreamNote: HTMLElement | null;
    privateeringEvidenceBtn: HTMLButtonElement | null;
    afterlifeSection: HTMLElement | null;
    lossList: HTMLElement | null;
    wreckList: HTMLElement | null;
    objectsWrap: HTMLElement | null;
    objectsList: HTMLElement | null;
  };
  event: {
    date: HTMLElement | null;
    kind: HTMLElement | null;
    place: HTMLElement | null;
    summary: HTMLElement | null;
    connectionsWrap: HTMLElement | null;
    connectionsList: HTMLElement | null;
    evidenceBtn: HTMLButtonElement | null;
  };
  voyage: {
    origin: HTMLElement | null;
    dest: HTMLElement | null;
    count: HTMLElement | null;
    vesselsList: HTMLElement | null;
    evidenceBtn: HTMLButtonElement | null;
  };
  person: {
    role: HTMLElement | null;
    activeYears: HTMLElement | null;
    resolutionStatus: HTMLElement | null;
    notes: HTMLElement | null;
    voyagesKicker: HTMLElement | null;
    voyagesList: HTMLElement | null;
    evidenceBtn: HTMLButtonElement | null;
  };
  convoy: {
    rawCompound: HTMLElement | null;
    commander: HTMLElement | null;
    trajectory: HTMLElement | null;
    date: HTMLElement | null;
    sampleCoverage: HTMLElement | null;
    notes: HTMLElement | null;
    vesselsList: HTMLElement | null;
    lossesWrap: HTMLElement | null;
    lossesList: HTMLElement | null;
    portsWrap: HTMLElement | null;
    portsList: HTMLElement | null;
    citation: HTMLElement | null;
    evidenceBtn: HTMLButtonElement | null;
  };
}

export interface InspectorContext {
  dom: InspectorDom;
  entities: PublishedEntities;
  routes: PublishedRouteFeatureCollection;
  events: PublishedEvent[];
  sources: PublishedSources | null;
  datasetContext: PublishedDatasetContext | null;
  activeTimeFilter: TimeFilterState;
  activeCommodityFilter: CommodityFilterState;
  selectConnection: (selection: NonNullable<Selection>, returnTarget: HTMLElement) => void;
  checkPeriodFocus: (
    years?: number | number[] | Array<[number, number]> | null,
    hasActiveCommodity?: boolean,
    customCombinedNotice?: string | null,
  ) => void;
  showView: (active: ViewKey) => void;
}

export type RelationBuilder = (
  type: RelationType,
  role: string,
  label: string,
  kind: EntityKind,
  id: string,
) => HTMLElement;
