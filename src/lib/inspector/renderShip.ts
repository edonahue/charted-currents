import { bindEvidenceButton, createRelationshipRow, pluralizeMeasure } from "./formatters";
import { renderShipAfterlifeSection } from "./renderAfterlife";
import type { InspectorContext } from "./types";

/** Populate the documented vessel inspector view. */
export function renderShipView(shipId: string, ctx: InspectorContext): void {
  const { dom, entities, routes, events, sources, activeCommodityFilter, selectConnection, checkPeriodFocus, showView } = ctx;
  const ship = entities.ships.find((s) => s.id === shipId);
  if (!ship) return;

  const occId = ship.occurrence_ids[0];
  const shipOcc = entities.ship_occurrences.find((o) => o.id === occId);
  const crewOccs = entities.crew_occurrences.filter((c) => c.ship_occurrence_id === occId);
  const sr = sources?.source_records.find((r) => r.id === shipOcc?.source_record_id);
  const primarySourceId = sr?.source_id || "src_imlm_ukda_852135";

  const capYearMatch = shipOcc?.recorded_capture_date?.match(/^(\d{4})/);
  const capYear = capYearMatch ? parseInt(capYearMatch[1], 10) : shipOcc?.recorded_year || null;
  const shipArchivalRoutes = (entities.routes || []).filter((ar) => ar.vessel_id === ship.id);
  const shipIntervals: Array<[number, number]> = shipArchivalRoutes
    .filter((ar) => typeof ar.associated_record_year === "number")
    .map((ar) => [ar.associated_record_year!, ar.associated_record_year_end ?? ar.associated_record_year!]);
  if (shipIntervals.length === 0 && capYear != null) {
    shipIntervals.push([capYear, capYear]);
  }
  const shipLinkedGoodsForFocus = (entities.goods_occurrences || []).filter((g) =>
    ship.occurrence_ids.includes(g.ship_occurrence_id),
  );
  const shipHasCommodity =
    activeCommodityFilter.id === "all" ||
    shipLinkedGoodsForFocus.some((g) => g.commodity_facet === activeCommodityFilter.id);
  checkPeriodFocus(shipIntervals.length ? shipIntervals : null, shipHasCommodity);

  if (dom.kickerEl) dom.kickerEl.textContent = ship.evidence_state === "probable_match" ? "Vessel" : "Documented Vessel";
  if (dom.badgeWrap && dom.badgeEl) {
    dom.badgeWrap.hidden = false;
    const shipEvState = ship.evidence_state || "documented";
    dom.badgeEl.textContent = shipEvState === "probable_match" ? "Probable Match" : "Documented";
    dom.badgeEl.setAttribute("data-evidence-state", shipEvState);
  }
  if (dom.titleEl) dom.titleEl.textContent = ship.canonical_name;
  if (dom.subtitleEl) {
    if (ship.disambiguation_display) {
      dom.subtitleEl.textContent = `${ship.disambiguation_display} · ${ship.reported_burden_display}`;
    } else if (ship.construction_display) {
      dom.subtitleEl.textContent = `${ship.reported_burden_display} · ${ship.construction_display}`;
    } else {
      dom.subtitleEl.textContent = ship.reported_burden_display;
    }
  }

  if (dom.ship.rawName) dom.ship.rawName.textContent = shipOcc ? shipOcc.raw_name : ship.canonical_name;
  if (dom.ship.tonnage) dom.ship.tonnage.textContent = ship.reported_burden_display;
  if (dom.ship.construction) {
    if (ship.construction_display && ship.construction_display !== "Unknown") {
      dom.ship.construction.parentElement?.removeAttribute("hidden");
      dom.ship.construction.textContent = ship.construction_display;
    } else {
      dom.ship.construction.parentElement?.setAttribute("hidden", "");
    }
  }

  if (dom.ship.ownerRow) {
    if (ship.owner_display) {
      dom.ship.ownerRow.hidden = false;
      if (dom.ship.owner) dom.ship.owner.textContent = `Owner resident at ${ship.owner_display}`;
    } else {
      dom.ship.ownerRow.hidden = true;
    }
  }

  if (dom.ship.masterRow && dom.ship.master) {
    if (ship.master_display) {
      dom.ship.masterRow.hidden = false;
      dom.ship.master.replaceChildren();

      const masterOcc = entities.person_occurrences?.find(
        (po) =>
          (occId && po.ship_occurrence_id === occId) ||
          (po.raw_name && shipOcc?.recorded_master && po.raw_name === shipOcc.recorded_master),
      );
      const personEdge = masterOcc
        ? entities.entity_resolution_edges.find((e) => e.occurrence_id === masterOcc.id)
        : null;
      const linkedPerson = personEdge
        ? entities.persons?.find((p) => p.id === personEdge.target_entity_id)
        : shipOcc?.recorded_master === "Bartolomé Antonio Garrote"
          ? entities.persons?.find((p) => p.id === "person_bartolome_antonio_garrote")
          : null;

      if (linkedPerson) {
        const personBtn = document.createElement("button");
        personBtn.type = "button";
        personBtn.className = "inspector-link-btn";
        const stateLabel = linkedPerson.evidence_state === "probable_match" ? " (Probable Match ↗)" : " (Documented ↗)";
        personBtn.textContent = `Master: ${linkedPerson.canonical_name}${stateLabel}`;
        personBtn.addEventListener("click", () => selectConnection({ kind: "person", id: linkedPerson.id }, personBtn));
        dom.ship.master.appendChild(personBtn);
      } else {
        dom.ship.master.textContent = ship.master_display;
      }
    } else {
      dom.ship.masterRow.hidden = true;
    }
  }

  const shipFleetLabelEl = dom.ship.fleetRow?.querySelector("dt");
  const linkedConvoyId =
    shipOcc?.fleet_convoy?.convoy_kind !== "carrier_classification" ? shipOcc?.fleet_convoy?.convoy_id : undefined;
  const linkedConvoyObj = linkedConvoyId
    ? (entities.convoys || []).find((c) => c.id === linkedConvoyId)
    : undefined;

  if (dom.ship.fleetRow) {
    if (ship.fleet_display) {
      dom.ship.fleetRow.hidden = false;
      if (shipFleetLabelEl) {
        shipFleetLabelEl.textContent =
          shipOcc?.fleet_convoy?.convoy_kind === "carrier_classification"
            ? "Carrier Category"
            : linkedConvoyObj
              ? "Fleet Convoy"
              : "Carrier / Dispatch Category";
      }
      if (dom.ship.fleet) {
        dom.ship.fleet.replaceChildren();
        if (linkedConvoyObj) {
          const cBtn = document.createElement("button");
          cBtn.type = "button";
          cBtn.className = "inspector-link-btn";
          cBtn.textContent = ship.fleet_display || linkedConvoyObj.canonical_title;
          cBtn.addEventListener("click", () => selectConnection({ kind: "convoy", id: linkedConvoyObj.id }, cBtn));
          dom.ship.fleet.appendChild(cBtn);
        } else {
          dom.ship.fleet.textContent = ship.fleet_display;
        }
      }
    } else {
      dom.ship.fleetRow.hidden = true;
    }
  }

  if (dom.ship.voyageLabel) {
    dom.ship.voyageLabel.textContent =
      (shipOcc?.recorded_origin_descriptor_raw || shipOcc?.recorded_origin_place_id) && !shipOcc?.recorded_voyage_destination
        ? "Recorded Origin"
        : "Recorded Voyage";
  }
  if (dom.ship.voyage) dom.ship.voyage.textContent = ship.voyage_display;

  if (dom.ship.captureRow) {
    if (ship.capture_display) {
      dom.ship.captureRow.hidden = false;
      if (dom.ship.capture) dom.ship.capture.textContent = ship.capture_display;
    } else {
      dom.ship.captureRow.hidden = true;
    }
  }

  if (dom.ship.registerRow) {
    if (ship.register_display) {
      dom.ship.registerRow.hidden = false;
      if (dom.ship.register) dom.ship.register.textContent = ship.register_display;
    } else {
      dom.ship.registerRow.hidden = true;
    }
  }

  if (dom.ship.crewSection && dom.ship.crewTbody) {
    dom.ship.crewTbody.replaceChildren();
    if (crewOccs.length > 0) {
      dom.ship.crewSection.hidden = false;
      for (const crew of crewOccs) {
        const tr = document.createElement("tr");
        const tdName = document.createElement("td");
        tdName.textContent = `${crew.first_name} ${crew.last_name}${crew.age_as_recorded ? ` (${crew.age_as_recorded})` : ""}`;
        const tdRank = document.createElement("td");
        tdRank.textContent = crew.rank_as_recorded;
        const tdOrigin = document.createElement("td");
        tdOrigin.textContent = crew.birthplace_as_recorded || crew.residence_as_recorded || "Unrecorded";
        const tdSub = document.createElement("td");
        tdSub.textContent = crew.subject_of_as_recorded || "Unrecorded";
        tr.append(tdName, tdRank, tdOrigin, tdSub);
        dom.ship.crewTbody.appendChild(tr);
      }
    } else {
      dom.ship.crewSection.hidden = true;
    }
  }

  if (dom.ship.fleetContext) {
    if (shipOcc?.fleet_convoy) {
      const fc = shipOcc.fleet_convoy;
      const isCarrierClass = fc.convoy_kind === "carrier_classification";
      dom.ship.fleetContext.hidden = false;
      if (dom.ship.fleetTitle) dom.ship.fleetTitle.textContent = fc.fleet_title;
      if (isCarrierClass) {
        if (dom.ship.fleetKicker) dom.ship.fleetKicker.textContent = "Dataset Carrier Classification";
        if (dom.ship.fleetTitleLabel) dom.ship.fleetTitleLabel.textContent = "Carrier Category";
        if (dom.ship.fleetCommanderRow) dom.ship.fleetCommanderRow.hidden = true;
        if (dom.ship.fleetRouteRow) dom.ship.fleetRouteRow.hidden = true;
        if (dom.ship.fleetContextNote) {
          const linkedRows = fc.project_derived_linked_navio_row_count
            ? ` (${fc.project_derived_linked_navio_row_count.toLocaleString()} linked rows in Crespo TODOSNAVIOS)`
            : "";
          dom.ship.fleetContextNote.textContent = `Dataset carrier-typology category in Crespo FLOTAS${linkedRows}, not a single historical convoy sailing in company.`;
        }
        if (dom.ship.fleetInspectConvoyBtn) dom.ship.fleetInspectConvoyBtn.hidden = true;
      } else {
        if (dom.ship.fleetKicker) dom.ship.fleetKicker.textContent = "Fleet & Convoy Organization";
        if (dom.ship.fleetTitleLabel) dom.ship.fleetTitleLabel.textContent = "Convoy Title";
        if (dom.ship.fleetCommanderRow) dom.ship.fleetCommanderRow.hidden = false;
        if (dom.ship.fleetRouteRow) dom.ship.fleetRouteRow.hidden = false;
        if (dom.ship.fleetCommander) dom.ship.fleetCommander.textContent = fc.commander_display || "Unrecorded";
        const fcDate = fc.recorded_date_display || (fc.year ? String(fc.year) : "");
        if (dom.ship.fleetRoute) {
          dom.ship.fleetRoute.textContent = `${fc.fleet_origin || "Unrecorded"} → ${fc.fleet_destination || "Unrecorded"}${fcDate ? ` (${fcDate})` : ""}`;
        }
        if (dom.ship.fleetContextNote) {
          dom.ship.fleetContextNote.textContent = "Fleet-level context from the Crespo FLOTAS dataset record; the vessel's recorded voyage endpoint is shown separately above.";
        }
        if (dom.ship.fleetInspectConvoyBtn) {
          if (linkedConvoyObj) {
            dom.ship.fleetInspectConvoyBtn.hidden = false;
            dom.ship.fleetInspectConvoyBtn.textContent = `Inspect Convoy in Atlas (${linkedConvoyObj.vessel_ids.length} reviewed vessels · ${linkedConvoyObj.dataset_linked_navio_row_count} dataset rows) ↗`;
            dom.ship.fleetInspectConvoyBtn.onclick = () =>
              selectConnection({ kind: "convoy", id: linkedConvoyObj.id }, dom.ship.fleetInspectConvoyBtn!);
          } else {
            dom.ship.fleetInspectConvoyBtn.hidden = true;
          }
        }
      }
      bindEvidenceButton(dom.ship.fleetEvidenceBtn, () => ({
        sourceId: "src_crespo_dyncoopnet",
        assertionIds: fc.assertion_ids,
      }));
    } else {
      dom.ship.fleetContext.hidden = true;
    }
  }

  if (dom.ship.goodsSection) {
    const linkedGoods = shipLinkedGoodsForFocus;
    if (linkedGoods.length > 0 || shipOcc?.recorded_goods_summary) {
      dom.ship.goodsSection.hidden = false;

      if (dom.ship.goodsValueBanner && dom.ship.goodsTotalValue) {
        if (shipOcc?.recorded_goods_value_text) {
          dom.ship.goodsValueBanner.hidden = false;
          dom.ship.goodsTotalValue.textContent = shipOcc.recorded_goods_value_text;
        } else {
          dom.ship.goodsValueBanner.hidden = true;
          dom.ship.goodsTotalValue.textContent = "";
        }
      }

      if (dom.ship.goodsSummaryBox && dom.ship.goodsSummaryText) {
        if (shipOcc?.recorded_goods_summary) {
          dom.ship.goodsSummaryBox.hidden = false;
          dom.ship.goodsSummaryText.textContent = shipOcc.recorded_goods_summary;
          if (dom.ship.goodsDiscrepancyNote) {
            dom.ship.goodsDiscrepancyNote.hidden = ship.id !== "ship_crespo_5890";
          }
        } else {
          dom.ship.goodsSummaryBox.hidden = true;
          dom.ship.goodsSummaryText.textContent = "";
          if (dom.ship.goodsDiscrepancyNote) {
            dom.ship.goodsDiscrepancyNote.hidden = true;
          }
        }
      }

      if (dom.ship.goodsBadges) {
        dom.ship.goodsBadges.replaceChildren();
        const grouped = new Map<string, { facet?: string; label: string; items: typeof linkedGoods }>();
        for (const g of linkedGoods) {
          const key = `${g.commodity_facet || ""}::${g.recorded_commodity_label}`;
          const existing = grouped.get(key);
          if (existing) existing.items.push(g);
          else grouped.set(key, { facet: g.commodity_facet, label: g.recorded_commodity_label, items: [g] });
        }

        for (const group of grouped.values()) {
          const itemized = group.items.filter(
            (it) => (typeof it.raw_quantity === "number" && it.raw_quantity > 0) || Boolean(it.recorded_measure_label),
          );
          const card = document.createElement("div");
          card.className = itemized.length === 0 ? "inspector-goods-card inspector-goods-card--unitemized" : "inspector-goods-card";
          if (group.facet && group.facet === activeCommodityFilter.id) {
            card.classList.add("is-commodity-match");
          }

          const header = document.createElement("div");
          header.className = "inspector-goods-card__header";
          if (group.facet) {
            const tag = document.createElement("span");
            tag.className = "inspector-goods-facet-tag";
            tag.textContent = group.facet;
            header.appendChild(tag);
          }
          const strong = document.createElement("strong");
          strong.className = "inspector-goods-title";
          strong.textContent = group.label;
          header.appendChild(strong);

          const stats = document.createElement("div");
          stats.className = "inspector-goods-card__stats";
          if (group.items.length > 4 && itemized.length > 0) {
            const lineCount = document.createElement("span");
            lineCount.className = "inspector-goods-line-count";
            lineCount.textContent = `${group.items.length} recorded goods lines`;
            stats.appendChild(lineCount);

            const measureTotals = new Map<string, number>();
            for (const it of itemized) {
              const measure = it.recorded_measure_label || "units";
              const qty = typeof it.raw_quantity === "number" && it.raw_quantity > 0 ? it.raw_quantity : 0;
              measureTotals.set(measure, (measureTotals.get(measure) || 0) + qty);
            }
            const totalsText = Array.from(measureTotals.entries())
              .map(([measure, total]) => (total > 0 ? `${total.toLocaleString()} ${pluralizeMeasure(measure, total)}` : measure))
              .join(", ");
            const qtySpan = document.createElement("span");
            qtySpan.className = "inspector-goods-quantities";
            qtySpan.textContent = `(${totalsText} itemized)`;
            stats.appendChild(qtySpan);
          } else if (itemized.length > 0) {
            const measuresText = itemized
              .map((it) =>
                it.raw_quantity > 0
                  ? `${it.raw_quantity.toLocaleString()} ${it.recorded_measure_label || "units"}`
                  : `${it.recorded_measure_label}`,
              )
              .join(", ");
            const qtySpan = document.createElement("span");
            qtySpan.className = "inspector-goods-quantities";
            qtySpan.textContent = measuresText;
            stats.appendChild(qtySpan);
          } else {
            const unitemizedSpan = document.createElement("span");
            unitemizedSpan.className = "inspector-goods-unitemized-note";
            unitemizedSpan.textContent = "Quantity unitemized";
            stats.appendChild(unitemizedSpan);
          }

          card.append(header, stats);
          dom.ship.goodsBadges.appendChild(card);
        }

        const distinctConsignees = Array.from(
          new Set(linkedGoods.map((g) => g.recorded_consignee?.trim()).filter((c): c is string => Boolean(c))),
        );
        if (dom.ship.goodsConsigneesNote && dom.ship.goodsConsigneesText) {
          if (ship.id === "ship_crespo_5890") {
            dom.ship.goodsConsigneesNote.hidden = false;
            const preview = distinctConsignees.slice(0, 5).join(", ");
            const remaining = distinctConsignees.length - 5;
            dom.ship.goodsConsigneesText.textContent = `${distinctConsignees.length} distinct nonblank consignees recorded in Seville, including: ${preview}, and ${remaining} others.`;
          } else if (distinctConsignees.length > 0) {
            dom.ship.goodsConsigneesNote.hidden = false;
            const preview = distinctConsignees.slice(0, 4).join(", ");
            const extra = distinctConsignees.length > 4 ? `, and ${distinctConsignees.length - 4} others` : "";
            dom.ship.goodsConsigneesText.textContent = `Recorded consignee${distinctConsignees.length === 1 ? "" : "s"}: ${preview}${extra}.`;
          } else {
            dom.ship.goodsConsigneesNote.hidden = true;
            dom.ship.goodsConsigneesText.textContent = "";
          }
        }

        if (dom.ship.goodsMeasureNote && dom.ship.goodsMeasureText) {
          if (ship.id === "ship_crespo_4493") {
            dom.ship.goodsMeasureNote.hidden = false;
            dom.ship.goodsMeasureText.textContent =
              "Source measurement caveat: Dutch container measure 'vat' in the vessel summary is keyed as ID 95 'Vara' in the source database measure reference table.";
          } else if (ship.id === "ship_crespo_4501") {
            dom.ship.goodsMeasureNote.hidden = false;
            dom.ship.goodsMeasureText.textContent =
              "Prize capture context: Goods seized off Puerto Rico by corsair Manuel Duarte. Valuation recorded as vessel lump sum.";
          } else {
            dom.ship.goodsMeasureNote.hidden = true;
            dom.ship.goodsMeasureText.textContent = "";
          }
        }
      }

      bindEvidenceButton(dom.ship.goodsEvidenceBtn, () => ({
        sourceId: "src_crespo_dyncoopnet",
        assertionIds: Array.from(new Set(linkedGoods.flatMap((g: any) => g.assertion_ids || []))),
      }));
    } else {
      dom.ship.goodsSection.hidden = true;
      if (dom.ship.goodsValueBanner) dom.ship.goodsValueBanner.hidden = true;
      if (dom.ship.goodsTotalValue) dom.ship.goodsTotalValue.textContent = "";
      if (dom.ship.goodsSummaryBox) dom.ship.goodsSummaryBox.hidden = true;
      if (dom.ship.goodsSummaryText) dom.ship.goodsSummaryText.textContent = "";
      if (dom.ship.goodsDiscrepancyNote) dom.ship.goodsDiscrepancyNote.hidden = true;
      if (dom.ship.goodsBadges) dom.ship.goodsBadges.replaceChildren();
      if (dom.ship.goodsConsigneesNote) dom.ship.goodsConsigneesNote.hidden = true;
      if (dom.ship.goodsConsigneesText) dom.ship.goodsConsigneesText.textContent = "";
      if (dom.ship.goodsMeasureNote) dom.ship.goodsMeasureNote.hidden = true;
      if (dom.ship.goodsMeasureText) dom.ship.goodsMeasureText.textContent = "";
    }
  }

  if (dom.ship.privateeringSection) {
    if (ship.privateering_engagement) {
      const pe = ship.privateering_engagement;
      dom.ship.privateeringSection.hidden = false;
      if (pe.cross_archive_resolution_state) {
        if (dom.ship.privateeringLinkageWrap) dom.ship.privateeringLinkageWrap.hidden = false;
        if (dom.ship.privateeringLinkageState) {
          dom.ship.privateeringLinkageState.textContent =
            pe.cross_archive_resolution_state === "probable_match" ? "Probable match" : pe.cross_archive_resolution_state;
          dom.ship.privateeringLinkageState.setAttribute("data-evidence-state", pe.cross_archive_resolution_state);
        }
        if (dom.ship.privateeringLinkageNote) {
          dom.ship.privateeringLinkageNote.textContent = pe.cross_archive_note || "";
          dom.ship.privateeringLinkageNote.hidden = !pe.cross_archive_note;
        }
      } else if (dom.ship.privateeringLinkageWrap) {
        dom.ship.privateeringLinkageWrap.hidden = true;
      }
      if (dom.ship.privateeringEngagement) dom.ship.privateeringEngagement.textContent = pe.engagement_display;
      if (dom.ship.privateeringResistance) dom.ship.privateeringResistance.textContent = pe.resistance_display;
      if (dom.ship.privateeringPlunder) dom.ship.privateeringPlunder.textContent = pe.plunder_display;
      if (dom.ship.privateeringPetition) dom.ship.privateeringPetition.textContent = pe.petition_display;
      if (dom.ship.privateeringUpstreamNote) {
        dom.ship.privateeringUpstreamNote.textContent = `Calendared Sept–Oct 1705 (${pe.calendar_ref}), citing Board of Trade Jamaica records (${pe.upstream_ref}).`;
      }
      bindEvidenceButton(dom.ship.privateeringEvidenceBtn, () => ({
        sourceId: pe.source_id,
        assertionIds: pe.assertion_ids,
      }));
    } else {
      dom.ship.privateeringSection.hidden = true;
    }
  }

  renderShipAfterlifeSection(ship, dom.ship, entities, sources);

  if (dom.ship.provenanceTitle) {
    const primarySrc = sources?.sources.find((s) => s.id === primarySourceId);
    if (primarySourceId === "src_imlm_ukda_852135") {
      dom.ship.provenanceTitle.textContent = "UK Data Service SN 852135 (IMLM)";
    } else if (primarySourceId === "src_crespo_dyncoopnet") {
      dom.ship.provenanceTitle.textContent = "CrespoDynCoopNet Database · Digital.CSIC (10.20350/digitalCSIC/212)";
    } else if (primarySourceId === "src_na_2_22_24_sailing_letters") {
      dom.ship.provenanceTitle.textContent = "Nationaal Archief · Archive 2.22.24 (Sailing Letters)";
    } else if (primarySrc) {
      dom.ship.provenanceTitle.textContent = `${primarySrc.title} (${primarySrc.stable_identifier})`;
    } else {
      dom.ship.provenanceTitle.textContent = primarySourceId;
    }
  }

  if (dom.ship.upstreamRef) {
    if (sr?.source_id === "src_crespo_dyncoopnet") {
      const upRef = sr.upstream_archive_reference || "";
      if (sr.upstream_archive_source_id === "src_pares_agi" || /^(A\.?G\.?I\.?|AGI)\b/i.test(upRef)) {
        dom.ship.upstreamRef.textContent = `Upstream Archive: Archivo General de Indias (${upRef || "PARES"})`;
      } else if (upRef) {
        dom.ship.upstreamRef.textContent = `Upstream Citation: ${upRef}`;
      } else {
        const fuenteAst = sources?.assertions.find(
          (a) => a.source_record_id === sr.id && (a.field === "FUENTE" || a.field === "fuente") && a.raw_value,
        );
        dom.ship.upstreamRef.textContent = fuenteAst?.raw_value
          ? `Recorded Source Citation: ${fuenteAst.raw_value}`
          : "Recorded in CrespoDynCoopNet dataset (inspect source record for citation)";
      }
    } else if (sr?.source_id === "src_na_2_22_24_sailing_letters") {
      dom.ship.upstreamRef.textContent = "Upstream Archive: TNA High Court of Admiralty Prize Papers (via Nationaal Archief)";
    } else if (sr?.source_id === "src_nps_urca_de_lima") {
      dom.ship.upstreamRef.textContent =
        "Public-Domain Heritage Interpretation: U.S. National Park Service / Florida Underwater Archaeological Preserve";
    } else {
      dom.ship.upstreamRef.textContent = "Upstream Archive: TNA High Court of Admiralty Prize Papers";
    }
  }

  if (dom.ship.connectionsWrap && dom.ship.connectionsList) {
    dom.ship.connectionsList.replaceChildren();
    const connectedEdges = routes.features.filter((r) => r.properties.constituent_vessel_ids.includes(ship.id));
    const connectedEvents = events.filter((ev) => ev.vessel_id === ship.id);

    const shipPersonOccs =
      entities.person_occurrences?.filter((po) => po.ship_occurrence_id && ship.occurrence_ids.includes(po.ship_occurrence_id)) || [];
    const connectedPersons: { person: any; role: string }[] = [];
    for (const po of shipPersonOccs) {
      const edge = entities.entity_resolution_edges.find((e) => e.occurrence_id === po.id);
      if (edge) {
        const person = entities.persons?.find((p) => p.id === edge.target_entity_id);
        if (person && !connectedPersons.some((cp) => cp.person.id === person.id)) {
          connectedPersons.push({ person, role: po.role || "Master" });
        }
      }
    }

    const unroutedOrigin =
      !connectedEdges.length && (shipOcc?.recorded_origin_place_id || shipOcc?.recorded_voyage_origin)
        ? entities.places.find(
            (p) =>
              p.id === shipOcc?.recorded_origin_place_id ||
              p.canonical_name === shipOcc?.recorded_voyage_origin ||
              p.raw_source_name === shipOcc?.recorded_voyage_origin ||
              (p.id === "place_cadiz" && shipOcc?.recorded_voyage_origin === "Cadiz"),
          )
        : null;

    if (connectedEdges.length > 0 || connectedEvents.length > 0 || connectedPersons.length > 0 || unroutedOrigin || linkedConvoyObj) {
      dom.ship.connectionsWrap.hidden = false;
      const seenLocations = new Set<string>();
      for (const edge of connectedEdges) {
        const originPlace = entities.places.find((p) => p.id === edge.properties.origin_place_id);
        const destPlace = entities.places.find((p) => p.id === edge.properties.destination_place_id);
        if (connectedEdges.length > 1) {
          const routeGroupId = edge.properties.route_group_id || edge.properties.id;
          const legLabel = `${originPlace?.canonical_name || edge.properties.origin_name} → ${destPlace?.canonical_name || edge.properties.destination_name}`;
          dom.ship.connectionsList.appendChild(
            createRelationshipRow("ROUTE", "Documented Trajectory", legLabel, "voyage", routeGroupId, selectConnection),
          );
        }
        if (originPlace) {
          const locKey = `origin:${originPlace.id}`;
          if (!seenLocations.has(locKey)) {
            seenLocations.add(locKey);
            dom.ship.connectionsList.appendChild(
              createRelationshipRow("LOCATION", "Voyage Origin", originPlace.canonical_name, "port", originPlace.id, selectConnection),
            );
          }
        }
        if (destPlace) {
          const locKey = `dest:${destPlace.id}`;
          if (!seenLocations.has(locKey)) {
            seenLocations.add(locKey);
            dom.ship.connectionsList.appendChild(
              createRelationshipRow("LOCATION", "Voyage Destination", destPlace.canonical_name, "port", destPlace.id, selectConnection),
            );
          }
        }
      }

      if (unroutedOrigin) {
        const originRole = shipOcc?.recorded_origin_place_id ? "Recorded Origin" : "Voyage Origin";
        dom.ship.connectionsList.appendChild(
          createRelationshipRow("LOCATION", originRole, unroutedOrigin.canonical_name, "port", unroutedOrigin.id, selectConnection),
        );
      }

      for (const cp of connectedPersons) {
        const roleTitle = cp.role.charAt(0).toUpperCase() + cp.role.slice(1);
        dom.ship.connectionsList.appendChild(
          createRelationshipRow("PERSON", roleTitle, cp.person.canonical_name, "person", cp.person.id, selectConnection),
        );
      }

      if (linkedConvoyObj) {
        dom.ship.connectionsList.appendChild(
          createRelationshipRow(
            "CONVOY",
            `Convoy (${linkedConvoyObj.recorded_date_display})`,
            `${linkedConvoyObj.canonical_title} (Commander ${linkedConvoyObj.commander_display})`,
            "convoy",
            linkedConvoyObj.id,
            selectConnection,
          ),
        );
      }

      for (const ev of connectedEvents) {
        const role = ev.kind.replace(/_/g, " ");
        dom.ship.connectionsList.appendChild(
          createRelationshipRow("EVENT", role, `${ev.title} (${ev.date})`, "event", ev.id, selectConnection),
        );
      }
    } else {
      dom.ship.connectionsWrap.hidden = true;
    }
  }

  bindEvidenceButton(dom.ship.evidenceBtn, () => ({
    sourceId: primarySourceId,
    assertionIds: [
      ...(shipOcc?.assertion_ids || []),
      ...crewOccs.flatMap((c) => c.assertion_ids),
      ...(ship.privateering_engagement?.assertion_ids || []),
    ],
  }));

  showView("ship");
}
