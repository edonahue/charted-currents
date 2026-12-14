import type {
  PublishedArchaeologicalInvestigation,
  PublishedEntities,
  PublishedMuseumObject,
  PublishedObjectRelation,
  PublishedShip,
  PublishedShipLossEvent,
  PublishedShipWreckResolution,
  PublishedSources,
  PublishedWreckSite,
} from "../domain/types";
import { bindEvidenceButton } from "./formatters";
import type { InspectorDom } from "./types";

function humanizeLossKind(kind: string): string {
  switch (kind) {
    case "hurricane_loss":
      return "Hurricane loss";
    case "fire":
      return "Shipboard fire";
    case "grounding":
      return "Grounding";
    case "missing":
      return "Missing / lost at sea";
    case "shipwreck":
      return "Shipwreck";
    case "sunk":
      return "Sunk";
    case "abandoned":
      return "Abandoned";
    case "destroyed":
      return "Destroyed";
    default:
      return kind.replace(/_/g, " ");
  }
}

function humanizeWreckResolutionState(state: string): string {
  switch (state) {
    case "documented_identity":
      return "Documented identity";
    case "probable_match":
      return "Probable match";
    case "unresolved":
      return "Unresolved";
    case "rejected_match":
      return "Rejected match";
    default:
      return state.replace(/_/g, " ");
  }
}

function humanizePublicationPrecision(precision: string): string {
  switch (precision) {
    case "named_area_only":
      return "Named area only · coordinates withheld";
    case "withheld_sensitive":
      return "Coordinates withheld for site protection";
    case "generalized_public":
      return "Generalized public regional point";
    case "exact_public":
      return "Authority-published public location";
    default:
      return precision.replace(/_/g, " ");
  }
}

function humanizeObjectRelationKind(kind: string): string {
  switch (kind) {
    case "recovered_from_wreck_site":
      return "Recovered from wreck site";
    case "associated_with_ship":
      return "Associated with ship";
    case "depicts_ship":
      return "Depicts ship";
    case "commemorates_ship":
      return "Commemorates ship";
    case "document_from_or_about_ship":
      return "Document from or about ship";
    default:
      return kind.replace(/_/g, " ");
  }
}

function humanizeEvidenceLabel(state: string): string {
  switch (state) {
    case "documented":
    case "documented_identity":
      return "Documented";
    case "probable_match":
      return "Probable match";
    case "reconstructed":
      return "Reconstructed";
    case "contextual":
      return "Contextual";
    case "unresolved":
      return "Unresolved";
    case "rejected_match":
      return "Rejected match";
    default:
      return state.replace(/_/g, " ");
  }
}

function resolveRecordSourceId(srId: string, sources: PublishedSources | null, fallback = "src_crespo_dyncoopnet"): string {
  return sources?.source_records.find((r) => r.id === srId)?.source_id || fallback;
}

function renderLossCard(
  loss: PublishedShipLossEvent,
  sources: PublishedSources | null,
): HTMLElement {
  const card = document.createElement("article");
  card.className = "inspector-afterlife-card";
  card.setAttribute("data-ship-loss-card", loss.id);

  const header = document.createElement("div");
  header.className = "inspector-afterlife-card__header";

  const headerLeft = document.createElement("div");
  headerLeft.className = "inspector-afterlife-badges";

  const badge = document.createElement("span");
  badge.className = "inspector-afterlife-badge";
  badge.textContent = humanizeLossKind(loss.loss_kind);
  headerLeft.appendChild(badge);

  if (loss.evidence_state && loss.evidence_state !== "documented") {
    const evBadge = document.createElement("span");
    evBadge.className = "evidence-badge";
    evBadge.setAttribute("data-evidence-state", loss.evidence_state);
    evBadge.textContent = humanizeEvidenceLabel(loss.evidence_state);
    headerLeft.appendChild(evBadge);
  }

  const dateSpan = document.createElement("span");
  dateSpan.className = "inspector-afterlife-date";
  dateSpan.textContent = `${loss.recorded_date_display} · ${loss.reported_region_label}`;

  header.append(headerLeft, dateSpan);
  card.appendChild(header);

  if (loss.summary) {
    const summaryP = document.createElement("p");
    summaryP.className = "inspector-field-note";
    summaryP.textContent = loss.summary;
    card.appendChild(summaryP);
  }

  const quote = document.createElement("blockquote");
  quote.className = "inspector-afterlife-quote";
  quote.textContent = `“${loss.raw_incidence_text}”`;
  card.appendChild(quote);

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "inspector-evidence-btn";
  btn.setAttribute("data-loss-evidence-btn", loss.id);
  btn.textContent = "Inspect Loss Evidence ↗";
  bindEvidenceButton(btn, () => ({
    sourceId: resolveRecordSourceId(loss.source_record_id, sources),
    assertionIds: loss.assertion_ids,
  }));
  card.appendChild(btn);

  return card;
}

function renderWreckCard(
  res: PublishedShipWreckResolution,
  site: PublishedWreckSite,
  investigations: PublishedArchaeologicalInvestigation[],
  sources: PublishedSources | null,
): HTMLElement {
  const card = document.createElement("article");
  card.className = "inspector-afterlife-card";
  card.setAttribute("data-ship-wreck-card", site.id);

  const header = document.createElement("div");
  header.className = "inspector-afterlife-card__header";

  const title = document.createElement("strong");
  title.className = "inspector-afterlife-title";
  title.textContent = site.site_name;

  const resBadge = document.createElement("span");
  resBadge.className = "evidence-badge";
  resBadge.setAttribute("data-evidence-state", res.resolution_state === "documented_identity" ? "documented" : res.resolution_state);
  resBadge.textContent = humanizeWreckResolutionState(res.resolution_state);

  header.append(title, resBadge);
  card.appendChild(header);

  const precNotice = document.createElement("p");
  precNotice.className = "inspector-afterlife-precision";
  precNotice.setAttribute("data-wreck-precision-badge", site.publication_precision);
  precNotice.textContent = humanizePublicationPrecision(site.publication_precision);
  card.appendChild(precNotice);

  const dl = document.createElement("dl");
  dl.className = "inspector-meta";

  const addMeta = (label: string, val: string) => {
    const row = document.createElement("div");
    row.className = "inspector-meta__row";
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = val;
    row.append(dt, dd);
    dl.appendChild(row);
  };

  addMeta("Protected Area", site.public_location_summary);
  addMeta("Managing Authority", site.managing_authority);
  if (site.discovery_date_display) addMeta("Rediscovery Recorded", site.discovery_date_display);
  if (site.site_status) addMeta("Site Status", site.site_status);
  card.appendChild(dl);

  const basisP = document.createElement("p");
  basisP.className = "inspector-field-note";
  basisP.textContent = res.evidence_basis;
  card.appendChild(basisP);

  if (investigations.length > 0) {
    const invWrap = document.createElement("div");
    invWrap.className = "inspector-afterlife-sublist";
    for (const inv of investigations) {
      const p = document.createElement("p");
      p.className = "inspector-field-note";
      p.textContent = `${inv.date_range} (${inv.institution_or_team}): ${inv.summary || inv.investigation_kind.replace(/_/g, " ")}`;
      invWrap.appendChild(p);
    }
    card.appendChild(invWrap);
  }

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "inspector-evidence-btn";
  btn.setAttribute("data-wreck-evidence-btn", site.id);
  btn.textContent = "Inspect Site & Preserve Record ↗";
  bindEvidenceButton(btn, () => ({
    sourceId: resolveRecordSourceId(site.source_record_id, sources, "src_nps_urca_de_lima"),
    assertionIds: Array.from(
      new Set([
        ...site.assertion_ids,
        ...res.assertion_ids,
        ...investigations.flatMap((inv) => inv.assertion_ids),
      ]),
    ),
  }));
  card.appendChild(btn);

  return card;
}

function renderObjectCard(
  obj: PublishedMuseumObject,
  rel: PublishedObjectRelation,
  sources: PublishedSources | null,
): HTMLElement {
  const card = document.createElement("article");
  card.className = "inspector-afterlife-card";
  card.setAttribute("data-ship-object-card", obj.id);

  const header = document.createElement("div");
  header.className = "inspector-afterlife-card__header";

  const title = document.createElement("strong");
  title.className = "inspector-afterlife-title";
  title.textContent = obj.title;

  const relBadge = document.createElement("span");
  relBadge.className = "evidence-badge";
  relBadge.setAttribute("data-evidence-state", rel.evidence_state || "documented");
  relBadge.textContent = humanizeEvidenceLabel(rel.evidence_state || "documented");

  header.append(title, relBadge);
  card.appendChild(header);

  const relKind = document.createElement("p");
  relKind.className = "inspector-afterlife-precision";
  relKind.setAttribute("data-object-relation-kind", rel.relation_kind);
  relKind.textContent = humanizeObjectRelationKind(rel.relation_kind);
  card.appendChild(relKind);

  const meta = document.createElement("p");
  meta.className = "inspector-field-note";
  meta.textContent = `${obj.holding_institution} (${obj.accession_or_catalog_id}) · ${obj.custody_note}`;
  card.appendChild(meta);

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "inspector-evidence-btn";
  btn.textContent = "Inspect Object Provenance ↗";
  bindEvidenceButton(btn, () => ({
    sourceId: resolveRecordSourceId(obj.source_record_id, sources),
    assertionIds: Array.from(new Set([...obj.assertion_ids, ...rel.assertion_ids])),
  }));
  card.appendChild(btn);

  return card;
}

/** Populate Ship View Fate & Material Evidence cleanly from separated loss, wreck, and object entities. */
export function renderShipAfterlifeSection(
  ship: PublishedShip,
  dom: InspectorDom["ship"],
  entities: PublishedEntities,
  sources: PublishedSources | null,
): void {
  if (!dom.afterlifeSection) return;

  const losses = (entities.ship_loss_events || []).filter((e) => e.ship_id === ship.id);
  const resolutions = (entities.ship_wreck_resolutions || []).filter((r) => r.ship_id === ship.id);
  const resolvedSiteIds = new Set(resolutions.map((r) => r.wreck_site_id));

  const objRelations = (entities.object_relations || []).filter(
    (rel) => rel.target_id === ship.id || resolvedSiteIds.has(rel.target_id),
  );

  dom.lossList?.replaceChildren();
  dom.wreckList?.replaceChildren();
  dom.objectsList?.replaceChildren();

  if (losses.length === 0 && resolutions.length === 0 && objRelations.length === 0) {
    dom.afterlifeSection.hidden = true;
    return;
  }

  dom.afterlifeSection.hidden = false;

  if (dom.lossList) {
    for (const loss of losses) {
      dom.lossList.appendChild(renderLossCard(loss, sources));
    }
  }

  if (dom.wreckList) {
    const sitesById = new Map((entities.wreck_sites || []).map((w) => [w.id, w]));
    for (const res of resolutions) {
      const site = sitesById.get(res.wreck_site_id);
      if (!site) continue;
      const invs = (entities.archaeological_investigations || []).filter((i) => i.wreck_site_id === site.id);
      dom.wreckList.appendChild(renderWreckCard(res, site, invs, sources));
    }
  }

  if (dom.objectsWrap && dom.objectsList) {
    const objsById = new Map((entities.museum_objects || []).map((o) => [o.id, o]));
    let appendedObjects = 0;
    for (const rel of objRelations) {
      const obj = objsById.get(rel.object_id);
      if (!obj) continue;
      dom.objectsList.appendChild(renderObjectCard(obj, rel, sources));
      appendedObjects++;
    }
    dom.objectsWrap.hidden = appendedObjects === 0;
  }
}

export { humanizeEvidenceLabel, humanizeLossKind };
