import { bindEvidenceButton, createRelationshipRow } from "./formatters";
import { humanizeEvidenceLabel, humanizeLossKind } from "./renderAfterlife";
import type { InspectorContext } from "./types";

/** Populate the fleet / convoy explorer inspector view. */
export function renderConvoyView(convoyId: string, ctx: InspectorContext): void {
  const { dom, entities, selectConnection, checkPeriodFocus, showView } = ctx;
  const convoy = (entities.convoys || []).find((c) => c.id === convoyId);
  if (!convoy) return;

  const convoyHasCommodity =
    ctx.activeCommodityFilter.id === "all" || (convoy.commodity_facets || []).includes(ctx.activeCommodityFilter.id);
  checkPeriodFocus([[convoy.start_year, convoy.end_year]], convoyHasCommodity);

  if (dom.kickerEl) dom.kickerEl.textContent = "Documented Fleet Convoy";
  if (dom.badgeWrap && dom.badgeEl) {
    dom.badgeWrap.hidden = false;
    dom.badgeEl.textContent = "Documented";
    dom.badgeEl.setAttribute("data-evidence-state", "documented");
  }
  if (dom.titleEl) dom.titleEl.textContent = convoy.canonical_title;
  if (dom.subtitleEl) {
    dom.subtitleEl.textContent = `${convoy.fleet_origin} → ${convoy.fleet_destination} (${convoy.recorded_date_display}) · Commander ${convoy.commander_display}`;
  }

  if (dom.convoy.rawCompound) dom.convoy.rawCompound.textContent = convoy.raw_compound_description;
  if (dom.convoy.commander) dom.convoy.commander.textContent = convoy.commander_display;
  if (dom.convoy.trajectory) {
    dom.convoy.trajectory.replaceChildren();
    const origPlace = convoy.origin_place_id
      ? entities.places.find((p) => p.id === convoy.origin_place_id)
      : undefined;
    if (origPlace) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "inspector-link-btn";
      btn.textContent = `${origPlace.canonical_name} ↗`;
      btn.addEventListener("click", () => selectConnection({ kind: "port", id: origPlace.id }, btn));
      dom.convoy.trajectory.appendChild(btn);
    } else {
      dom.convoy.trajectory.appendChild(document.createTextNode(convoy.fleet_origin));
    }
    dom.convoy.trajectory.appendChild(document.createTextNode(` → ${convoy.fleet_destination}`));
  }
  if (dom.convoy.date) dom.convoy.date.textContent = convoy.recorded_date_display;
  if (dom.convoy.sampleCoverage) {
    const pubCnt = convoy.vessel_ids.length;
    dom.convoy.sampleCoverage.textContent = `${pubCnt} reviewed vessel${pubCnt === 1 ? "" : "s"} in atlas · ${convoy.dataset_linked_navio_row_count} linked rows in Crespo TODOSNAVIOS`;
  }
  if (dom.convoy.notes) {
    const baseCaveat = `Crespo FLOTAS (#${convoy.native_fleet_id}) records the imperial convoy theater (${convoy.fleet_origin} → ${convoy.fleet_destination}), while individual merchant registros record specific Caribbean destination ports. Published vessels below are a reviewed sample, not the complete convoy roster.`;
    const noteParts = [baseCaveat];
    if (convoy.notes_raw) noteParts.push(`Source note: ${convoy.notes_raw}`);
    if (convoy.editorial_note) noteParts.push(`Editorial note: ${convoy.editorial_note}`);
    dom.convoy.notes.textContent = noteParts.join(" ");
  }

  if (dom.convoy.vesselsList) {
    dom.convoy.vesselsList.replaceChildren();
    for (const vid of convoy.vessel_ids) {
      const ship = entities.ships.find((s) => s.id === vid);
      if (!ship) continue;
      const occ = entities.ship_occurrences.find((o) => ship.occurrence_ids.includes(o.id));
      const routeDesc =
        occ?.recorded_voyage_origin && occ?.recorded_voyage_destination
          ? `${occ.recorded_voyage_origin} → ${occ.recorded_voyage_destination}`
          : ship.voyage_display;
      const masterSuffix = occ?.recorded_master ? ` · Master ${occ.recorded_master}` : "";
      dom.convoy.vesselsList.appendChild(
        createRelationshipRow("VESSEL", routeDesc, `${ship.canonical_name}${masterSuffix}`, "ship", ship.id, selectConnection),
      );
    }
  }

  if (dom.convoy.lossesWrap && dom.convoy.lossesList) {
    dom.convoy.lossesList.replaceChildren();
    const convoyLosses = (entities.ship_loss_events || []).filter((e) => e.convoy_id === convoy.id);
    for (const loss of convoyLosses) {
      const ship = entities.ships.find((s) => s.id === loss.ship_id);
      if (!ship) continue;
      const qual =
        loss.evidence_state && loss.evidence_state !== "documented"
          ? ` · ${humanizeEvidenceLabel(loss.evidence_state)}`
          : "";
      dom.convoy.lossesList.appendChild(
        createRelationshipRow(
          "EVENT",
          `${humanizeLossKind(loss.loss_kind)} (${loss.recorded_date_display}${qual})`,
          ship.canonical_name,
          "ship",
          ship.id,
          selectConnection,
        ),
      );
    }
    dom.convoy.lossesWrap.hidden = convoyLosses.length === 0;
  }

  if (dom.convoy.portsWrap && dom.convoy.portsList) {
    dom.convoy.portsList.replaceChildren();
    const seenPortIds = new Set<string>();
    const addPortRow = (pid: string | null | undefined, role: string) => {
      if (!pid || seenPortIds.has(pid)) return;
      const p = entities.places.find((pl) => pl.id === pid);
      if (!p) return;
      seenPortIds.add(pid);
      dom.convoy.portsList!.appendChild(createRelationshipRow("LOCATION", role, p.canonical_name, "port", p.id, selectConnection));
    };
    addPortRow(convoy.origin_place_id, "Convoy Departure");
    for (const rid of convoy.route_ids || []) {
      const ar = (entities.routes || []).find((r) => r.id === rid);
      if (ar) {
        addPortRow(ar.origin_place_id, "Vessel Departure");
        addPortRow(ar.destination_place_id, "Caribbean Arrival");
      }
    }
    dom.convoy.portsWrap.hidden = seenPortIds.size === 0;
  }

  if (dom.convoy.citation) {
    if (convoy.source_citation) {
      dom.convoy.citation.hidden = false;
      dom.convoy.citation.textContent = `Recorded citation: ${convoy.source_citation}`;
    } else {
      dom.convoy.citation.hidden = true;
    }
  }

  bindEvidenceButton(dom.convoy.evidenceBtn, () => ({
    sourceId: convoy.source_id,
    assertionIds: convoy.assertion_ids,
  }));

  showView("convoy");
}
