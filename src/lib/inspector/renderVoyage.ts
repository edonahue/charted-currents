import { bindEvidenceButton, createRelationshipRow } from "./formatters";
import type { InspectorContext } from "./types";

/** Populate the route/voyage display edge inspector view. */
export function renderVoyageView(routeGroupId: string, ctx: InspectorContext): void {
  const { dom, entities, routes, activeTimeFilter, activeCommodityFilter, selectConnection, checkPeriodFocus, showView } = ctx;
  const matchingRoutes = routes.features.filter(
    (r) => r.properties.route_group_id === routeGroupId || r.properties.id === routeGroupId,
  );
  if (matchingRoutes.length === 0) return;

  const firstRoute = matchingRoutes[0];
  const origin = entities.places.find((p) => p.id === firstRoute.properties.origin_place_id);
  const dest = entities.places.find((p) => p.id === firstRoute.properties.destination_place_id);

  const filterActive = activeTimeFilter.id !== "all";
  const commodityActive = activeCommodityFilter.id !== "all";
  const startY = activeTimeFilter.startYear;
  const endY = activeTimeFilter.endYear;

  const archivalRoutes = entities.routes || [];
  const constituentRouteObjs = archivalRoutes.filter((ar: any) =>
    firstRoute.properties.constituent_route_ids.includes(ar.id),
  );

  const activeMembers = constituentRouteObjs.filter((ar: any) => {
    if (filterActive) {
      const arStart = ar.associated_record_year;
      const arEnd = ar.associated_record_year_end ?? arStart;
      if (arStart == null || arEnd == null || arEnd < startY || arStart > endY) return false;
    }
    if (commodityActive) {
      const facets = ar.commodity_facets || [];
      if (!facets.includes(activeCommodityFilter.id)) return false;
    }
    return true;
  });

  const routeIntervals: Array<[number, number]> = constituentRouteObjs
    .filter((ar: any) => typeof ar.associated_record_year === "number")
    .map((ar: any) => [ar.associated_record_year, ar.associated_record_year_end ?? ar.associated_record_year]);
  const routeHasAnyCommodity =
    !commodityActive || (firstRoute.properties.commodity_facets || []).includes(activeCommodityFilter.id as any);
  const routeHasAnyInPeriod =
    !filterActive || routeIntervals.some(([s, e]) => e >= startY && s <= endY);
  const combinedDisjointNotice =
    filterActive && commodityActive && activeMembers.length === 0 && routeHasAnyCommodity && routeHasAnyInPeriod
      ? `No single voyage on this route combines reviewed ${activeCommodityFilter.shortLabel} manifest and ${startY}–${endY}`
      : null;

  checkPeriodFocus(
    routeIntervals.length ? routeIntervals : firstRoute.properties.member_years,
    routeHasAnyCommodity,
    combinedDisjointNotice,
  );

  if (dom.kickerEl) dom.kickerEl.textContent = "Route Connection";
  if (dom.badgeWrap && dom.badgeEl) {
    dom.badgeWrap.hidden = false;
    dom.badgeEl.textContent = "Documented";
    dom.badgeEl.setAttribute("data-evidence-state", "documented");
  }

  const originName = origin?.canonical_name || firstRoute.properties.origin_place_id;
  const destName = dest?.canonical_name || firstRoute.properties.destination_place_id;

  if (dom.titleEl) dom.titleEl.textContent = `${originName} → ${destName}`;
  if (dom.subtitleEl) {
    if (commodityActive) {
      const periodClause = filterActive ? ` in ${activeTimeFilter.startYear}–${activeTimeFilter.endYear}` : "";
      dom.subtitleEl.textContent = `${activeMembers.length} of ${firstRoute.properties.record_count} documented voyages carry reviewed ${activeCommodityFilter.shortLabel} manifests${periodClause}`;
    } else if (filterActive && firstRoute.properties.record_count > 1) {
      dom.subtitleEl.textContent = `${activeMembers.length} of ${firstRoute.properties.record_count} documented voyages in current period focus (${activeTimeFilter.label})`;
    } else {
      dom.subtitleEl.textContent = `${firstRoute.properties.record_count} documented vessel voyage${firstRoute.properties.record_count > 1 ? "s" : ""} in current corpus`;
    }
  }

  const createPlaceLink = (placeObj: typeof origin, fallbackName: string) => {
    if (!placeObj) return document.createTextNode(fallbackName);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "inspector-link-btn";
    btn.textContent = `${placeObj.canonical_name} ↗`;
    btn.addEventListener("click", () => selectConnection({ kind: "port", id: placeObj.id }, btn));
    return btn;
  };

  if (dom.voyage.origin) dom.voyage.origin.replaceChildren(createPlaceLink(origin, originName));
  if (dom.voyage.dest) dom.voyage.dest.replaceChildren(createPlaceLink(dest, destName));
  if (dom.voyage.count) dom.voyage.count.textContent = `${firstRoute.properties.record_count} vessel records`;

  if (dom.voyage.vesselsList) {
    dom.voyage.vesselsList.replaceChildren();
    for (const ar of constituentRouteObjs) {
      const ship = entities.ships.find((s) => s.id === ar.vessel_id);
      const shipName = ship ? ship.canonical_name : ar.vessel_id;
      const yearDisplay = ar.associated_record_year
        ? ar.associated_record_year_end
          ? `${ar.associated_record_year}–${ar.associated_record_year_end}`
          : String(ar.associated_record_year)
        : "Unknown Year";
      const arEndYear = ar.associated_record_year_end ?? ar.associated_record_year;
      const isOutOfPeriod =
        filterActive && (ar.associated_record_year == null || arEndYear == null || arEndYear < startY || ar.associated_record_year > endY);
      const arFacets: string[] = ar.commodity_facets || [];
      const cargoSuffix = commodityActive
        ? (arFacets.includes(activeCommodityFilter.id)
            ? ` · ${activeCommodityFilter.shortLabel} manifest`
            : ` · No ${activeCommodityFilter.shortLabel.toLowerCase()} manifest`)
        : "";
      const label = `${shipName} (${yearDisplay})${cargoSuffix}${isOutOfPeriod ? " · Outside Focus" : ""}`;
      dom.voyage.vesselsList.appendChild(
        createRelationshipRow("VESSEL", "Documented Voyage", label, "ship", ar.vessel_id, selectConnection),
      );
    }
  }

  bindEvidenceButton(dom.voyage.evidenceBtn, () => ({
    sourceId: firstRoute.properties.constituent_source_ids?.[0],
    assertionIds: firstRoute.properties.constituent_assertion_ids,
  }));

  showView("voyage");
}
