import { bindEvidenceButton, createRelationshipRow, humanizeDate } from "./formatters";
import type { InspectorContext } from "./types";

/** Populate the historical event inspector view. */
export function renderEventView(eventId: string, ctx: InspectorContext): void {
  const { dom, entities, events, selectConnection, checkPeriodFocus, showView } = ctx;
  const ev = events.find((e) => e.id === eventId);
  if (!ev) return;

  const evYearMatch = ev.date?.match(/^(\d{4})/);
  const evYear = evYearMatch ? parseInt(evYearMatch[1], 10) : null;
  checkPeriodFocus(evYear);

  if (dom.kickerEl) dom.kickerEl.textContent = "Historical Event";
  if (dom.badgeWrap && dom.badgeEl) {
    dom.badgeWrap.hidden = false;
    dom.badgeEl.textContent = ev.evidence_state === "contextual" ? "Contextual" : "Documented";
    dom.badgeEl.setAttribute("data-evidence-state", ev.evidence_state);
  }
  if (dom.titleEl) dom.titleEl.textContent = ev.title;
  if (dom.subtitleEl) dom.subtitleEl.textContent = humanizeDate(ev.date, ev.calendar_system);

  if (dom.event.date) dom.event.date.textContent = humanizeDate(ev.date, ev.calendar_system);
  if (dom.event.kind) dom.event.kind.textContent = ev.kind.replace(/_/g, " ");

  const place = entities.places.find((p) => p.id === ev.place_id);
  if (dom.event.place) dom.event.place.textContent = place ? place.canonical_name : ev.place_id;
  if (dom.event.summary) dom.event.summary.textContent = ev.summary;

  if (dom.event.connectionsWrap && dom.event.connectionsList) {
    dom.event.connectionsList.replaceChildren();
    let hasConnections = false;

    if (place) {
      dom.event.connectionsList.appendChild(
        createRelationshipRow("LOCATION", "Event Location", place.canonical_name, "port", place.id, selectConnection),
      );
      hasConnections = true;
    }

    if (ev.vessel_id) {
      const ship = entities.ships.find((s) => s.id === ev.vessel_id);
      const shipName = ship ? ship.canonical_name : ev.vessel_id;
      dom.event.connectionsList.appendChild(
        createRelationshipRow("VESSEL", "Documented Vessel", shipName, "ship", ev.vessel_id, selectConnection),
      );
      hasConnections = true;
    }

    dom.event.connectionsWrap.hidden = !hasConnections;
  }

  bindEvidenceButton(dom.event.evidenceBtn, () => ({
    sourceId: ev.sources[0],
    assertionIds: ev.assertion_ids,
  }));

  showView("event");
}
