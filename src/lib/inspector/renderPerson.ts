import { bindEvidenceButton, createRelationshipRow } from "./formatters";
import type { InspectorContext } from "./types";

/** Populate the maritime actor / person inspector view. */
export function renderPersonView(personId: string, ctx: InspectorContext): void {
  const { dom, entities, sources, selectConnection, checkPeriodFocus, showView } = ctx;
  const person = entities.persons?.find((p) => p.id === personId);
  if (!person) return;

  checkPeriodFocus(
    person.member_occurrence_years ||
      (person.recorded_year_range
        ? [person.recorded_year_range[0], person.recorded_year_range[1]]
        : person.active_year_range
          ? [person.active_year_range[0], person.active_year_range[1]]
          : null),
  );

  if (dom.kickerEl) dom.kickerEl.textContent = "Maritime Actor";
  const state = person.evidence_state || "documented";
  if (dom.badgeWrap && dom.badgeEl) {
    dom.badgeWrap.hidden = false;
    dom.badgeEl.textContent = state === "probable_match" ? "Probable Match" : "Documented";
    dom.badgeEl.setAttribute("data-evidence-state", state);
  }
  if (dom.titleEl) dom.titleEl.textContent = person.canonical_name;

  const yr = person.recorded_year_range || person.active_year_range;
  const occCount = person.occurrence_ids ? person.occurrence_ids.length : 1;
  const primaryPersonSr = person.source_record_ids?.[0]
    ? sources?.source_records.find((sr) => sr.id === person.source_record_ids[0])
    : undefined;
  const isCrespoPerson = primaryPersonSr?.source_id === "src_crespo_dyncoopnet";
  const isCarreraPerson = Boolean(
    isCrespoPerson &&
      (primaryPersonSr?.upstream_archive_source_id === "src_pares_agi" ||
        /CONTRATACION/i.test(String(primaryPersonSr?.upstream_archive_reference || ""))),
  );
  const isNaPerson = primaryPersonSr?.source_id === "src_na_2_22_24_sailing_letters";
  const rolesDisplay = person.roles?.map((r) => r.charAt(0).toUpperCase() + r.slice(1)).join(", ") || "Documented Role";

  if (dom.subtitleEl) {
    const yrStr = yr ? (yr[0] === yr[1] ? ` · ${yr[0]}` : ` · ${yr[0]}–${yr[1]}`) : "";
    if (state === "probable_match" && occCount > 1 && isCarreraPerson) {
      dom.subtitleEl.textContent = `Probable recurring Carrera ${person.roles?.[0] || "master"}${yrStr}`;
    } else if (state === "probable_match" && occCount > 1) {
      dom.subtitleEl.textContent = `Probable recurring ${person.roles?.[0] || "master"}${yrStr}`;
    } else {
      dom.subtitleEl.textContent = `${rolesDisplay}${yrStr}`;
    }
  }

  if (dom.person.role) {
    dom.person.role.textContent =
      isCarreraPerson && person.roles?.includes("master") ? "Master (Carrera de Indias)" : rolesDisplay;
  }
  if (dom.person.voyagesKicker) {
    dom.person.voyagesKicker.textContent =
      occCount > 1 && person.roles?.includes("master") ? "Recorded Master Voyages" : "Archival Occurrences";
  }

  if (dom.person.activeYears) {
    const yrLabel = yr ? (yr[0] === yr[1] ? `${yr[0]}` : `${yr[0]}–${yr[1]}`) : "";
    const unitLabel = isCrespoPerson
      ? `recorded voyage${occCount === 1 ? "" : "s"}`
      : `archival occurrence${occCount === 1 ? "" : "s"}`;
    dom.person.activeYears.textContent = yrLabel ? `${yrLabel} (${occCount} ${unitLabel})` : "";
  }
  if (dom.person.resolutionStatus) {
    const countWords: Record<number, string> = { 2: "two", 3: "three", 4: "four", 5: "five", 6: "six" };
    const countWord = countWords[occCount] || String(occCount);
    if (person.id === "person_antonio_de_witte_1666") {
      dom.person.resolutionStatus.textContent =
        "Probable match across two Nationaal Archief inventory items (HCA 32-11.380 / 11.391)";
    } else if (state === "probable_match" && occCount > 1) {
      const sourceLabel = isCrespoPerson
        ? "Crespo voyage records"
        : isNaPerson
          ? "Nationaal Archief records"
          : "Prize Papers voyage records";
      dom.person.resolutionStatus.textContent = `Probable match across ${countWord} ${sourceLabel}`;
    } else {
      dom.person.resolutionStatus.textContent =
        state === "probable_match" ? "Probable match across archival occurrences" : "Documented archival occurrence";
    }
  }
  if (dom.person.notes) dom.person.notes.textContent = person.notes || "";

  if (dom.person.voyagesList) {
    dom.person.voyagesList.replaceChildren();
    const personOccs = entities.person_occurrences?.filter((po) => person.occurrence_ids.includes(po.id)) || [];
    personOccs.sort((a, b) => (b.year_as_recorded || 0) - (a.year_as_recorded || 0));

    for (const occ of personOccs) {
      const roleTitle = (occ.role || "master").charAt(0).toUpperCase() + (occ.role || "master").slice(1);
      const yearLabel =
        occ.year_as_recorded != null
          ? occ.year_end_as_recorded != null && occ.year_end_as_recorded !== occ.year_as_recorded
            ? `${occ.year_as_recorded}–${occ.year_end_as_recorded}`
            : `${occ.year_as_recorded}`
          : "";
      const roleStr = yearLabel ? `${yearLabel} ${roleTitle}` : roleTitle;
      let originDisplay = "Origin not recorded in finding aid";
      if (occ.origin_descriptor_raw) {
        originDisplay =
          occ.origin_descriptor_raw === "van Cadiz"
            ? "Recorded origin: Cádiz"
            : `Recorded origin: ${occ.origin_descriptor_raw}`;
      }
      const routeLabel = occ.arrival_place_raw
        ? `${occ.departure_place_raw || "Unrecorded"} → ${occ.arrival_place_raw}`
        : occ.departure_place_raw
          ? `${occ.departure_place_raw} departure`
          : originDisplay;
      const labelStr = `${occ.vessel_name_raw} (${routeLabel})`;

      if (occ.ship_occurrence_id) {
        const ship = entities.ships.find((s) => s.occurrence_ids.includes(occ.ship_occurrence_id!));
        if (ship) {
          dom.person.voyagesList.appendChild(
            createRelationshipRow("VESSEL", roleStr, labelStr, "ship", ship.id, selectConnection),
          );
        } else {
          dom.person.voyagesList.appendChild(
            createRelationshipRow("VESSEL", roleStr, labelStr, "voyage", "route_group_place_cadiz_place_havana", selectConnection),
          );
        }
      } else {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "inspector-rel-row";

        const typeSpan = document.createElement("span");
        typeSpan.className = "inspector-rel-type";
        typeSpan.textContent = "REGISTER";

        const contentSpan = document.createElement("span");
        contentSpan.className = "inspector-rel-content";

        const roleSpan = document.createElement("span");
        roleSpan.className = "inspector-rel-role";
        roleSpan.textContent = roleStr;

        const sepSpan = document.createElement("span");
        sepSpan.className = "inspector-rel-sep";
        sepSpan.textContent = " · ";

        const labelSpan = document.createElement("span");
        labelSpan.className = "inspector-rel-label";
        labelSpan.textContent = labelStr;

        contentSpan.append(roleSpan, sepSpan, labelSpan);
        btn.append(typeSpan, contentSpan);

        const occSourceId =
          sources?.source_records.find((sr) => sr.id === occ.source_record_id)?.source_id || "src_crespo_dyncoopnet";
        btn.addEventListener("click", () => {
          window.dispatchEvent(
            new CustomEvent("cc:open-source", {
              detail: { sourceId: occSourceId, assertionIds: occ.assertion_ids, triggerEl: btn },
            }),
          );
        });
        dom.person.voyagesList.appendChild(btn);
      }
    }
  }

  bindEvidenceButton(dom.person.evidenceBtn, () => {
    const personOccs = entities.person_occurrences?.filter((po) => person.occurrence_ids.includes(po.id)) || [];
    const allAsts = Array.from(new Set(personOccs.flatMap((po) => po.assertion_ids)));
    const primarySource = person.source_record_ids?.[0]
      ? sources?.source_records.find((sr) => sr.id === person.source_record_ids[0])?.source_id
      : "src_crespo_dyncoopnet";
    return { sourceId: primarySource, assertionIds: allAsts };
  });

  showView("person");
}
