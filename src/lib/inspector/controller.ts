import type {
  PublishedDatasetContext,
  PublishedEntities,
  PublishedEvent,
  PublishedRouteFeatureCollection,
  PublishedSources,
  Selection,
} from "../domain/types";
import { loadPublishedEntities, loadPublishedEvents, loadPublishedJson, loadPublishedRoutes, loadPublishedSources } from "../data/loadPublished";
import { CURRENT_SELECTION_FOCUS_EVENT, consumeSelectionTrigger, recordSelectionTrigger } from "../map/interactionState";
import { commodityFilterStore, type CommodityFilterState } from "../state/commodityFilter";
import { selectionStore } from "../state/selection";
import { timeFilterStore } from "../state/timeFilter";
import { activateInspectorView } from "./formatters";
import { renderConvoyView } from "./renderConvoy";
import { renderEventView } from "./renderEvent";
import { renderPersonView } from "./renderPerson";
import { renderPlaceView } from "./renderPlace";
import { renderShipView } from "./renderShip";
import { renderVoyageView } from "./renderVoyage";
import type { InspectorContext, InspectorDom, ViewKey } from "./types";

function queryInspectorDom(): InspectorDom {
  const q = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector);
  return {
    kickerEl: q("[data-inspector-kicker]"),
    badgeWrap: q("[data-inspector-badge-wrap]"),
    badgeEl: q("[data-inspector-badge]"),
    titleEl: q("[data-inspector-title]"),
    subtitleEl: q("[data-inspector-subtitle]"),
    periodNotice: q("[data-period-notice]"),
    periodNoticeText: q("[data-period-notice-text]"),
    views: {
      place: q("[data-view-place]"),
      ship: q("[data-view-ship]"),
      event: q("[data-view-event]"),
      voyage: q("[data-view-voyage]"),
      person: q("[data-view-person]"),
      convoy: q("[data-view-convoy]"),
    },
    place: {
      rawName: q("[data-place-raw-name]"),
      precision: q("[data-place-precision]"),
      coords: q("[data-place-coords]"),
      geomProv: q("[data-place-geom-provenance]"),
      note: q("[data-place-note]"),
      visualWrap: q("[data-place-visual-wrap]"),
      visualDesc: q("[data-place-visual-desc]"),
      connectionsWrap: q("[data-place-connections-wrap]"),
      connectionsList: q("[data-place-connections-list]"),
      evidenceBtn: q<HTMLButtonElement>("[data-place-evidence-btn]"),
      datasetContextWrap: q("[data-place-dataset-context-wrap]"),
      contextSummary: q("[data-place-context-summary]"),
      contextRoles: q("[data-place-context-roles]"),
      contextOverlapNote: q("[data-place-context-overlap-note]"),
      contextBaselineNote: q("[data-place-context-baseline-note]"),
      contextCounterpartsWrap: q("[data-place-context-counterparts-wrap]"),
      contextPeriodLabel: q("[data-place-context-period-label]"),
      contextCounterpartsList: q("[data-place-context-counterparts-list]"),
      contextCaveat: q("[data-place-context-caveat]"),
    },
    ship: {
      rawName: q("[data-ship-raw-name]"),
      tonnage: q("[data-ship-tonnage]"),
      construction: q("[data-ship-construction]"),
      ownerRow: q("[data-ship-owner-row]"),
      owner: q("[data-ship-owner]"),
      masterRow: q("[data-ship-master-row]"),
      master: q("[data-ship-master]"),
      fleetRow: q("[data-ship-fleet-row]"),
      fleet: q("[data-ship-fleet]"),
      voyageLabel: q("[data-ship-voyage-label]"),
      voyage: q("[data-ship-voyage]"),
      captureRow: q("[data-ship-capture-row]"),
      capture: q("[data-ship-capture]"),
      registerRow: q("[data-ship-register-row]"),
      register: q("[data-ship-register]"),
      crewSection: q("[data-ship-crew-section]"),
      crewTbody: q("[data-ship-crew-tbody]"),
      provenanceTitle: q("[data-ship-provenance-title]"),
      upstreamRef: q("[data-ship-upstream-ref]"),
      fleetContext: q("[data-ship-fleet-context]"),
      fleetKicker: q("[data-fleet-kicker]"),
      fleetTitleLabel: q("[data-fleet-title-label]"),
      fleetTitle: q("[data-fleet-title]"),
      fleetCommanderRow: q("[data-fleet-commander-row]"),
      fleetCommander: q("[data-fleet-commander]"),
      fleetRouteRow: q("[data-fleet-route-row]"),
      fleetRoute: q("[data-fleet-route]"),
      fleetContextNote: q("[data-fleet-context-note]"),
      fleetInspectConvoyBtn: q<HTMLButtonElement>("[data-fleet-inspect-convoy-btn]"),
      fleetEvidenceBtn: q<HTMLButtonElement>("[data-fleet-evidence-btn]"),
      connectionsWrap: q("[data-ship-connections-wrap]"),
      connectionsList: q("[data-ship-connections-list]"),
      evidenceBtn: q<HTMLButtonElement>("[data-ship-evidence-btn]"),
      goodsSection: q("[data-ship-goods-section]"),
      goodsValueBanner: q("[data-ship-goods-value-banner]"),
      goodsTotalValue: q("[data-ship-goods-total-value]"),
      goodsSummaryBox: q("[data-ship-goods-summary-box]"),
      goodsSummaryText: q("[data-ship-goods-summary-text]"),
      goodsDiscrepancyNote: q("[data-ship-goods-discrepancy-note]"),
      goodsBadges: q("[data-ship-goods-badges]"),
      goodsConsigneesNote: q("[data-ship-goods-consignees-note]"),
      goodsConsigneesText: q("[data-ship-goods-consignees-text]"),
      goodsMeasureNote: q("[data-ship-goods-measure-note]"),
      goodsMeasureText: q("[data-ship-goods-measure-text]"),
      goodsEvidenceBtn: q<HTMLButtonElement>("[data-ship-goods-evidence-btn]"),
      privateeringSection: q("[data-ship-privateering-section]"),
      privateeringEngagement: q("[data-privateering-engagement]"),
      privateeringResistance: q("[data-privateering-resistance]"),
      privateeringPlunder: q("[data-privateering-plunder]"),
      privateeringLinkageWrap: q("[data-privateering-linkage-wrap]"),
      privateeringLinkageState: q("[data-privateering-linkage-state]"),
      privateeringLinkageNote: q("[data-privateering-linkage-note]"),
      privateeringPetition: q("[data-privateering-petition]"),
      privateeringUpstreamNote: q("[data-privateering-upstream-note]"),
      privateeringEvidenceBtn: q<HTMLButtonElement>("[data-privateering-evidence-btn]"),
      afterlifeSection: q("[data-ship-afterlife-section]"),
      lossList: q("[data-ship-loss-list]"),
      wreckList: q("[data-ship-wreck-list]"),
      objectsWrap: q("[data-ship-objects-wrap]"),
      objectsList: q("[data-ship-objects-list]"),
    },
    event: {
      date: q("[data-event-date]"),
      kind: q("[data-event-kind]"),
      place: q("[data-event-place]"),
      summary: q("[data-event-summary]"),
      connectionsWrap: q("[data-event-connections-wrap]"),
      connectionsList: q("[data-event-connections-list]"),
      evidenceBtn: q<HTMLButtonElement>("[data-event-evidence-btn]"),
    },
    voyage: {
      origin: q("[data-voyage-origin]"),
      dest: q("[data-voyage-destination]"),
      count: q("[data-voyage-count]"),
      vesselsList: q("[data-voyage-vessels-list]"),
      evidenceBtn: q<HTMLButtonElement>("[data-voyage-evidence-btn]"),
    },
    person: {
      role: q("[data-person-role]"),
      activeYears: q("[data-person-active-years]"),
      resolutionStatus: q("[data-person-resolution-status]"),
      notes: q("[data-person-notes]"),
      voyagesKicker: q("[data-person-voyages-kicker]"),
      voyagesList: q("[data-person-voyages-list]"),
      evidenceBtn: q<HTMLButtonElement>("[data-person-evidence-btn]"),
    },
    convoy: {
      rawCompound: q("[data-convoy-raw-compound]"),
      commander: q("[data-convoy-commander]"),
      trajectory: q("[data-convoy-trajectory]"),
      date: q("[data-convoy-date]"),
      sampleCoverage: q("[data-convoy-sample-coverage]"),
      notes: q("[data-convoy-notes]"),
      vesselsList: q("[data-convoy-vessels-list]"),
      lossesWrap: q("[data-convoy-losses-wrap]"),
      lossesList: q("[data-convoy-losses-list]"),
      portsWrap: q("[data-convoy-ports-wrap]"),
      portsList: q("[data-convoy-ports-list]"),
      citation: q("[data-convoy-citation]"),
      evidenceBtn: q<HTMLButtonElement>("[data-convoy-evidence-btn]"),
    },
  };
}

/** Loaded only after a supported selection. Orchestrates lazy record fetching and view dispatch. */
export function initializeInspector(): void {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const inspector = document.getElementById("entity-inspector");
  const status = document.querySelector<HTMLElement>("[data-inspector-status]");
  const retry = document.querySelector<HTMLButtonElement>("[data-inspector-retry]");
  const content = document.getElementById("inspector-content");
  const dom = queryInspectorDom();

  let entitiesCache: PublishedEntities | null = null;
  let routesCache: PublishedRouteFeatureCollection | null = null;
  let eventsCache: PublishedEvent[] | null = null;
  let sourcesCache: PublishedSources | null = null;
  let datasetContextCache: PublishedDatasetContext | null = null;
  let currentReturnTarget: HTMLElement | null = null;
  let activeTimeFilter = timeFilterStore.get();
  let activeCommodityFilter: CommodityFilterState = commodityFilterStore.get();
  let lastInspectorModality: "pointer" | "keyboard" = "pointer";

  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter" || e.key === " ") lastInspectorModality = "keyboard";
    },
    { capture: true, signal },
  );
  window.addEventListener(
    "mousedown",
    () => {
      lastInspectorModality = "pointer";
    },
    { capture: true, signal },
  );

  let coreRequest: Promise<void> | null = null;
  let sourceRequest: Promise<void> | null = null;
  let datasetContextRequest: Promise<void> | null = null;

  function loadData(): Promise<void> {
    if (!coreRequest) {
      coreRequest = (async () => {
        const [entities, routes, events] = await Promise.all([
          loadPublishedEntities(),
          loadPublishedRoutes(),
          loadPublishedEvents(),
        ]);
        entitiesCache = entities;
        routesCache = routes;
        eventsCache = Array.isArray(events) ? events : events.events;
      })().catch((error) => {
        coreRequest = null;
        throw error;
      });
    }
    return coreRequest;
  }

  function loadSources(): Promise<void> {
    if (!sourceRequest) {
      sourceRequest = loadPublishedSources()
        .then((sources) => {
          sourcesCache = sources;
        })
        .catch((error) => {
          sourceRequest = null;
          throw error;
        });
    }
    return sourceRequest;
  }

  function loadDatasetContext(): Promise<void> {
    if (!datasetContextRequest) {
      datasetContextRequest = loadPublishedJson<PublishedDatasetContext>("dataset_context")
        .then((context) => {
          datasetContextCache = context;
        })
        .catch(() => {
          datasetContextCache = null;
        });
    }
    return datasetContextRequest;
  }

  function checkPeriodFocus(
    years?: number | number[] | Array<[number, number]> | null,
    hasActiveCommodity?: boolean,
    customCombinedNotice?: string | null,
  ): void {
    if (!dom.periodNotice || !dom.periodNoticeText) return;
    if (customCombinedNotice) {
      dom.periodNotice.hidden = false;
      dom.periodNoticeText.textContent = customCombinedNotice;
      return;
    }
    let outOfPeriod = false;
    if (activeTimeFilter.id !== "all" && years != null) {
      if (Array.isArray(years)) {
        if (years.length > 0) {
          const intervals: Array<[number, number]> =
            typeof years[0] === "number"
              ? (years as number[]).map((y) => [y, y])
              : (years as Array<[number, number]>);
          const hasMemberInFocus = intervals.some(
            ([yStart, yEnd]) => yEnd >= activeTimeFilter.startYear && yStart <= activeTimeFilter.endYear,
          );
          if (!hasMemberInFocus) outOfPeriod = true;
        }
      } else if (typeof years === "number") {
        if (years < activeTimeFilter.startYear || years > activeTimeFilter.endYear) outOfPeriod = true;
      }
    }

    const missingCommodity = activeCommodityFilter.id !== "all" && hasActiveCommodity === false;
    if (outOfPeriod && missingCommodity) {
      dom.periodNotice.hidden = false;
      dom.periodNoticeText.textContent = `Outside ${activeTimeFilter.label} · No reviewed ${activeCommodityFilter.shortLabel} manifest on this record`;
      return;
    }
    if (outOfPeriod) {
      dom.periodNotice.hidden = false;
      dom.periodNoticeText.textContent = `Outside current period focus (${activeTimeFilter.label})`;
      return;
    }
    if (missingCommodity) {
      dom.periodNotice.hidden = false;
      dom.periodNoticeText.textContent = `No reviewed ${activeCommodityFilter.shortLabel} manifest on this record (source may not itemize cargo)`;
      return;
    }
    dom.periodNotice.hidden = true;
  }

  function selectConnection(selection: NonNullable<Selection>, returnTarget: HTMLElement): void {
    const modality = lastInspectorModality;
    recordSelectionTrigger({ origin: "inspector_connection", modality, returnTarget });
    lastInspectorModality = "pointer";
    selectionStore.set(selection);
  }

  function showView(active: ViewKey): void {
    activateInspectorView(dom.views, active);
  }

  let renderGeneration = 0;
  let inspectedSelection: Selection = null;
  const resetInspectorScroll = () => {
    if (inspector) inspector.scrollTop = 0;
    if (content) content.scrollTop = 0;
  };

  function renderRecord(selection: NonNullable<Selection>): void {
    if (!entitiesCache || !routesCache || !eventsCache) return;
    const ctx: InspectorContext = {
      dom,
      entities: entitiesCache,
      routes: routesCache,
      events: eventsCache,
      sources: sourcesCache,
      datasetContext: datasetContextCache,
      activeTimeFilter,
      activeCommodityFilter,
      selectConnection,
      checkPeriodFocus,
      showView,
    };
    if (selection.kind === "port") renderPlaceView(selection.id, ctx);
    else if (selection.kind === "ship") renderShipView(selection.id, ctx);
    else if (selection.kind === "event") renderEventView(selection.id, ctx);
    else if (selection.kind === "voyage") renderVoyageView(selection.id, ctx);
    else if (selection.kind === "person") renderPersonView(selection.id, ctx);
    else if (selection.kind === "convoy") renderConvoyView(selection.id, ctx);
  }

  async function renderSelected(selection: NonNullable<Selection>, resetScroll = false) {
    const request = ++renderGeneration;
    const needsCore = !entitiesCache || !routesCache || !eventsCache;
    const needsSource = (selection.kind === "ship" || selection.kind === "person" || selection.kind === "convoy") && !sourcesCache;
    const needsDatasetContext = selection.kind === "port" && !datasetContextCache;

    if (!needsCore && !needsSource && !needsDatasetContext) {
      if (status) status.hidden = true;
      if (retry) retry.hidden = true;
      content?.removeAttribute("aria-busy");
      renderRecord(selection);
      if (resetScroll) resetInspectorScroll();
      return;
    }

    for (const view of Object.values(dom.views)) if (view) view.hidden = true;
    if (dom.titleEl) dom.titleEl.textContent = "Loading record…";
    if (dom.subtitleEl) dom.subtitleEl.textContent = "";
    if (dom.badgeWrap) dom.badgeWrap.hidden = true;
    if (dom.periodNotice) dom.periodNotice.hidden = true;
    if (status) {
      status.hidden = false;
      status.textContent = "Loading the published record…";
    }
    if (retry) retry.hidden = true;
    content?.setAttribute("aria-busy", "true");

    try {
      await Promise.all([
        loadData(),
        ...(needsDatasetContext ? [loadDatasetContext()] : []),
        ...(needsSource ? [loadSources()] : []),
      ]);
      if (request !== renderGeneration) return;
      const current = selectionStore.get();
      if (current?.kind !== selection.kind || current.id !== selection.id) return;
      if (status) status.hidden = true;
      if (retry) retry.hidden = true;
      content?.removeAttribute("aria-busy");
      renderRecord(selection);
      if (resetScroll) resetInspectorScroll();
    } catch {
      if (request !== renderGeneration || !selectionStore.get()) return;
      content?.removeAttribute("aria-busy");
      if (dom.titleEl) dom.titleEl.textContent = "Record unavailable";
      if (status) {
        status.hidden = false;
        status.textContent = "The published record could not be loaded. You can try again.";
      }
      if (retry) retry.hidden = false;
    }
  }

  function syncInspector(selection: Selection) {
    if (!inspector) return;
    const appShell = document.querySelector(".app-shell");
    if (!selection) {
      inspectedSelection = null;
      renderGeneration++;
      inspector.hidden = true;
      inspector.setAttribute("data-state", "closed");
      inspector.setAttribute("data-sheet-state", "closed");
      appShell?.setAttribute("data-inspector-open", "false");
      content?.removeAttribute("aria-busy");
      if (currentReturnTarget?.isConnected) currentReturnTarget.focus();
      currentReturnTarget = null;
      return;
    }
    const trigger = consumeSelectionTrigger();
    const resetScroll =
      Boolean(inspector.hidden) ||
      inspectedSelection?.kind !== selection.kind ||
      inspectedSelection?.id !== selection.id;
    inspectedSelection = selection;
    if (resetScroll) resetInspectorScroll();
    currentReturnTarget = trigger.returnTarget || null;
    inspector.hidden = false;
    inspector.setAttribute("data-state", "open");
    inspector.setAttribute("data-sheet-state", "open");
    appShell?.setAttribute("data-inspector-open", "true");
    void renderSelected(selection, resetScroll);
    if (trigger.modality === "keyboard") dom.titleEl?.focus();
  }

  const stopSelection = selectionStore.subscribe(syncInspector);
  window.addEventListener(CURRENT_SELECTION_FOCUS_EVENT, () => syncInspector(selectionStore.get()), { signal });
  let firstPeriodCallback = true;
  const stopTime = timeFilterStore.subscribe((filter) => {
    activeTimeFilter = filter;
    const selection = selectionStore.get();
    if (!firstPeriodCallback && selection) void renderSelected(selection);
    firstPeriodCallback = false;
  });
  let firstCommodityCallback = true;
  const stopCommodity = commodityFilterStore.subscribe((commodity) => {
    activeCommodityFilter = commodity;
    const selection = selectionStore.get();
    if (!firstCommodityCallback && selection) void renderSelected(selection);
    firstCommodityCallback = false;
  });
  retry?.addEventListener(
    "click",
    () => {
      const selection = selectionStore.get();
      if (selection) void renderSelected(selection);
    },
    { signal },
  );
  const cleanup = () => {
    lifecycle.abort();
    stopSelection();
    stopTime();
    stopCommodity();
    renderGeneration++;
  };
  document.addEventListener("astro:before-swap", cleanup, { once: true });
  window.addEventListener("pagehide", (event) => { if (!event.persisted) cleanup(); }, { signal });
  syncInspector(selectionStore.get());
}
