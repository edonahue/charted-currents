import { formatCoordinates } from "../geo/format";
import { bindEvidenceButton, createRelationshipRow, humanizePrecision } from "./formatters";
import type { InspectorContext } from "./types";

function renderDatasetContext(placeId: string, ctx: InspectorContext): void {
  const { dom, datasetContext, activeTimeFilter } = ctx;
  const wrap = dom.place.datasetContextWrap;
  if (!wrap) return;
  if (!datasetContext || !datasetContext.places) {
    wrap.hidden = true;
    return;
  }
  const entry = datasetContext.places[placeId];
  if (!entry) {
    wrap.hidden = true;
    return;
  }

  wrap.hidden = false;

  if (entry.status === "unmapped" || !entry.crespo_lugar_id || !entry.periods) {
    if (dom.place.contextSummary) {
      dom.place.contextSummary.textContent = "No reviewed Crespo place mapping is currently established for this place. Dataset context is unavailable.";
    }
    if (dom.place.contextRoles) dom.place.contextRoles.hidden = true;
    if (dom.place.contextOverlapNote) dom.place.contextOverlapNote.hidden = true;
    if (dom.place.contextBaselineNote) dom.place.contextBaselineNote.hidden = true;
    if (dom.place.contextCounterpartsWrap) dom.place.contextCounterpartsWrap.hidden = true;
    if (dom.place.contextCaveat) {
      const caveat = entry.coverage_caveat?.trim() || "";
      dom.place.contextCaveat.textContent = caveat;
      dom.place.contextCaveat.hidden = !caveat || caveat === dom.place.contextSummary?.textContent;
    }
    return;
  }

  const periodData = entry.periods[activeTimeFilter.id] || entry.periods["all"];
  const periodLabel = periodData.period_label;

  if (dom.place.contextSummary) {
    if (periodData.total_records === 0) {
      dom.place.contextSummary.textContent = `No Crespo vessel records record ${entry.canonical_name} as an endpoint in ${periodLabel}.`;
      if (dom.place.contextRoles) dom.place.contextRoles.hidden = true;
      if (dom.place.contextOverlapNote) dom.place.contextOverlapNote.hidden = true;
    } else {
      const recordWord = periodData.total_records === 1 ? "Crespo vessel record documents" : "Crespo vessel records document";
      dom.place.contextSummary.textContent = `${periodData.total_records.toLocaleString()} ${recordWord} ${entry.canonical_name} as an endpoint in ${periodLabel}.`;

      if (dom.place.contextRoles) {
        dom.place.contextRoles.hidden = false;
        dom.place.contextRoles.textContent = `Recorded as departure: ${periodData.records_with_origin.toLocaleString()} · arrival: ${periodData.records_with_destination.toLocaleString()}.`;
      }

      if (dom.place.contextOverlapNote) {
        if (periodData.both_endpoint_records > 0) {
          dom.place.contextOverlapNote.hidden = false;
          const recWord = periodData.both_endpoint_records === 1 ? "record lists" : "records list";
          dom.place.contextOverlapNote.textContent = `${periodData.both_endpoint_records.toLocaleString()} ${recWord} ${entry.canonical_name} at both endpoints; role counts therefore overlap.`;
        } else {
          dom.place.contextOverlapNote.hidden = true;
        }
      }
    }
  }

  if (dom.place.contextBaselineNote) {
    if (activeTimeFilter.id !== "all") {
      const allData = entry.periods["all"];
      const allTotal = allData ? allData.total_records : 0;
      const recWord = allTotal === 1 ? "record" : "records";
      dom.place.contextBaselineNote.hidden = false;
      dom.place.contextBaselineNote.textContent = `Overall dataset baseline (1650–1730): ${allTotal.toLocaleString()} Crespo vessel ${recWord}.`;
    } else {
      dom.place.contextBaselineNote.hidden = true;
    }
  }

  if (dom.place.contextCounterpartsWrap && dom.place.contextCounterpartsList) {
    if (periodData.top_counterparts && periodData.top_counterparts.length > 0) {
      dom.place.contextCounterpartsWrap.hidden = false;
      if (dom.place.contextPeriodLabel) dom.place.contextPeriodLabel.textContent = periodLabel;
      dom.place.contextCounterpartsList.replaceChildren();

      for (const cp of periodData.top_counterparts) {
        const li = document.createElement("li");
        li.className = "inspector-dataset-context-item";

        const labelSpan = document.createElement("span");
        labelSpan.className = "inspector-dataset-context-item__name";
        labelSpan.textContent = cp.source_label;

        const countSpan = document.createElement("span");
        countSpan.className = "inspector-dataset-context-item__count inspector-mono";

        let roleDetails = "";
        if (cp.recorded_as_destination > 0 && cp.recorded_as_origin > 0) {
          roleDetails = ` (${cp.recorded_as_destination} outbound, ${cp.recorded_as_origin} inbound)`;
        } else if (cp.recorded_as_destination > 0) {
          roleDetails = " (outbound destination)";
        } else if (cp.recorded_as_origin > 0) {
          roleDetails = " (inbound origin)";
        }

        const recWord = cp.total_records === 1 ? "record" : "records";
        countSpan.textContent = `${cp.total_records.toLocaleString()} ${recWord}${roleDetails}`;

        li.appendChild(labelSpan);
        li.appendChild(countSpan);
        dom.place.contextCounterpartsList.appendChild(li);
      }
    } else {
      dom.place.contextCounterpartsWrap.hidden = true;
    }
  }

  if (dom.place.contextCaveat) {
    dom.place.contextCaveat.textContent = entry.coverage_caveat;
    dom.place.contextCaveat.hidden = !entry.coverage_caveat;
  }
}

/** Populate the geographic place inspector view and lazily loaded dataset context. */
export function renderPlaceView(placeId: string, ctx: InspectorContext): void {
  const { dom, entities, routes, events, activeTimeFilter, activeCommodityFilter, selectConnection, checkPeriodFocus, showView } = ctx;
  const place = entities.places.find((p) => p.id === placeId);
  if (!place) return;

  const placeConnectedRoutes = routes.features.filter(
    (r) => r.properties.origin_place_id === place.id || r.properties.destination_place_id === place.id,
  );
  const filterActiveForPlace = activeTimeFilter.id !== "all";
  const placeHasCommodity =
    activeCommodityFilter.id === "all" ||
    (filterActiveForPlace
      ? placeConnectedRoutes.some((r) =>
          (r.properties.commodity_year_tokens || []).some((tok) => {
            const sep = tok.indexOf(":");
            if (sep === -1) return false;
            const fct = tok.slice(0, sep);
            const yr = Number(tok.slice(sep + 1));
            return fct === activeCommodityFilter.id && yr >= activeTimeFilter.startYear && yr <= activeTimeFilter.endYear;
          }),
        ) ||
        (entities.ship_occurrences || []).some(
          (occ) =>
            occ.recorded_origin_place_id === place.id &&
            typeof occ.recorded_year === "number" &&
            occ.recorded_year >= activeTimeFilter.startYear &&
            occ.recorded_year <= activeTimeFilter.endYear &&
            (entities.goods_occurrences || []).some(
              (g) => g.ship_occurrence_id === occ.id && g.commodity_facet === activeCommodityFilter.id,
            ),
        )
      : placeConnectedRoutes.some((r) => (r.properties.commodity_facets || []).includes(activeCommodityFilter.id as any)) ||
        (entities.ship_occurrences || []).some(
          (occ) =>
            occ.recorded_origin_place_id === place.id &&
            (entities.goods_occurrences || []).some(
              (g) => g.ship_occurrence_id === occ.id && g.commodity_facet === activeCommodityFilter.id,
            ),
        ));
  checkPeriodFocus(null, placeHasCommodity);

  if (dom.kickerEl) dom.kickerEl.textContent = "Geographic Place";
  if (dom.badgeWrap && dom.badgeEl) {
    dom.badgeWrap.hidden = false;
    dom.badgeEl.textContent = "Documented";
    dom.badgeEl.setAttribute("data-evidence-state", "documented");
  }
  if (dom.titleEl) dom.titleEl.textContent = place.canonical_name;
  if (dom.subtitleEl) dom.subtitleEl.textContent = `${place.region} · Modern coordinates for navigation`;

  if (dom.place.rawName) {
    if (place.endonym && place.endonym !== place.canonical_name) {
      dom.place.rawName.textContent = `${place.raw_source_name} (Endonym: ${place.endonym})`;
    } else {
      dom.place.rawName.textContent = place.raw_source_name;
    }
  }
  if (dom.place.precision) dom.place.precision.textContent = humanizePrecision(place.geographic_precision);
  if (dom.place.coords) dom.place.coords.textContent = formatCoordinates(place.coordinates[0], place.coordinates[1]);
  if (dom.place.geomProv) dom.place.geomProv.textContent = humanizePrecision(place.geometry_provenance);
  if (dom.place.note) dom.place.note.textContent = place.notes || "";

  // Visual card exclusively for Jamaica and Port Royal
  if (dom.place.visualWrap) {
    if (place.id === "place_jamaica" || place.id === "place_port_royal") {
      dom.place.visualWrap.hidden = false;
      if (dom.place.visualDesc) {
        dom.place.visualDesc.textContent =
          place.id === "place_port_royal"
            ? 'Contemporary engraved chart explicitly depicting and labeling "Port Royall" on the harbor spit.'
            : "Contemporary engraved chart depicting the 17th-century island parishes and settlements.";
      }
    } else {
      dom.place.visualWrap.hidden = true;
    }
  }

  if (dom.place.connectionsWrap && dom.place.connectionsList) {
    dom.place.connectionsList.replaceChildren();
    const connectedRoutes = placeConnectedRoutes;
    const connectedEvents = events.filter((ev) => ev.place_id === place.id);

    const directVesselOccs = entities.ship_occurrences.filter((occ) => {
      const isAtPlace =
        occ.recorded_origin_place_id === place.id ||
        occ.recorded_voyage_origin === place.canonical_name ||
        occ.recorded_voyage_origin === place.raw_source_name ||
        (place.id === "place_cadiz" && (occ.recorded_voyage_origin === "Cadiz" || occ.recorded_origin_descriptor_raw === "van Cadiz"));
      if (!isAtPlace) return false;
      const edge = entities.entity_resolution_edges.find((e) => e.occurrence_id === occ.id);
      const targetShipId = edge?.target_entity_id;
      return !connectedRoutes.some((r) => r.properties.constituent_vessel_ids.includes(targetShipId || ""));
    });

    const connectedConvoys = (entities.convoys || []).filter(
      (c) =>
        c.origin_place_id === place.id ||
        c.destination_place_id === place.id ||
        connectedRoutes.some((r) => (r.properties.constituent_convoy_ids || []).includes(c.id)),
    );

    if (connectedRoutes.length > 0 || connectedEvents.length > 0 || directVesselOccs.length > 0 || connectedConvoys.length > 0) {
      dom.place.connectionsWrap.hidden = false;

      for (const c of connectedConvoys) {
        const isConvoyOrigin = c.origin_place_id === place.id;
        const convoyRole = isConvoyOrigin
          ? `Convoy Departure (${c.recorded_date_display})`
          : `Convoy Vessel Arrival (${c.recorded_date_display})`;
        dom.place.connectionsList.appendChild(
          createRelationshipRow("CONVOY", convoyRole, `${c.canonical_title} (Commander ${c.commander_display})`, "convoy", c.id, selectConnection),
        );
      }

      for (const r of connectedRoutes) {
        const isOrigin = r.properties.origin_place_id === place.id;
        const otherPlace = entities.places.find((p) => p.id === (isOrigin ? r.properties.destination_place_id : r.properties.origin_place_id));
        const role = isOrigin ? `Voyage to ${otherPlace?.canonical_name || "Destination"}` : `Voyage from ${otherPlace?.canonical_name || "Origin"}`;
        for (const vid of r.properties.constituent_vessel_ids) {
          const ship = entities.ships.find((s) => s.id === vid);
          const shipName = ship ? ship.canonical_name : vid;
          const archivalRoute = routes.archival_routes?.find(
            (ar) => ar.vessel_id === vid && ar.origin_place_id === r.properties.origin_place_id && ar.destination_place_id === r.properties.destination_place_id,
          );
          const vesselYear = archivalRoute?.associated_record_year
            ? archivalRoute.associated_record_year_end
              ? `${archivalRoute.associated_record_year}–${archivalRoute.associated_record_year_end}`
              : String(archivalRoute.associated_record_year)
            : String(r.properties.associated_record_year);
          dom.place.connectionsList.appendChild(
            createRelationshipRow("VESSEL", role, `${shipName} (${vesselYear})`, "ship", vid, selectConnection),
          );
        }
      }

      const seenShipIds = new Set<string>();
      for (const occ of directVesselOccs) {
        const edge = entities.entity_resolution_edges.find((e) => e.occurrence_id === occ.id);
        if (edge && !seenShipIds.has(edge.target_entity_id)) {
          seenShipIds.add(edge.target_entity_id);
          const ship = entities.ships.find((s) => s.id === edge.target_entity_id);
          const shipName = ship ? ship.canonical_name : occ.raw_name;
          const yearStr = occ.recorded_year ? ` (${occ.recorded_year})` : "";
          dom.place.connectionsList.appendChild(
            createRelationshipRow("VESSEL", "Recorded Origin", `${shipName}${yearStr}`, "ship", edge.target_entity_id, selectConnection),
          );
        }
      }

      for (const ev of connectedEvents) {
        const role = ev.kind.replace(/_/g, " ");
        dom.place.connectionsList.appendChild(
          createRelationshipRow("EVENT", role, `${ev.title} (${ev.date})`, "event", ev.id, selectConnection),
        );
      }
    } else {
      dom.place.connectionsWrap.hidden = true;
    }
  }

  bindEvidenceButton(dom.place.evidenceBtn, () => ({ assertionIds: place.source_assertion_ids }));
  renderDatasetContext(place.id, ctx);
  showView("place");
}
