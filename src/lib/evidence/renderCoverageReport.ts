import type {
  CoverageSampleType,
  PublishedSourceCoverage,
  PublishedSources,
} from "../domain/types";

function formatSampleType(sampleType?: CoverageSampleType): string {
  switch (sampleType) {
    case "continuous_chronological_sample":
      return "Continuous sample";
    case "discrete_carrera_records":
      return "Discrete register sample";
    case "discrete_archival_metadata_sample":
      return "Discrete archival metadata";
    default:
      return "Reviewed sample";
  }
}

function formatYearSpan(start: number, end: number): string {
  return start === end ? `${start}` : `${start}–${end}`;
}

export function renderCoverageReport(
  coverages: PublishedSourceCoverage[],
  sources: PublishedSources | null,
  container: HTMLElement,
  titleEl: HTMLElement | null,
  subtitleEl: HTMLElement | null,
  onInspectSource?: (sourceId: string, triggerEl: HTMLElement) => void,
): void {
  container.replaceChildren();

  if (titleEl) titleEl.textContent = "Corpus Coverage & Sample Scope";
  if (subtitleEl) {
    subtitleEl.textContent =
      "Reviewed multi-source sample boundaries. Gaps in the atlas reflect uninspected or unpromoted records, never historical absence.";
  }

  if (!coverages || coverages.length === 0) {
    const empty = document.createElement("p");
    empty.className = "inspector-note";
    empty.textContent = "No source coverage metadata is published in this build.";
    container.appendChild(empty);
    return;
  }

  const sourceById = new Map((sources?.sources || []).map((s) => [s.id, s]));

  for (const cov of coverages) {
    const sourceMeta = sourceById.get(cov.source_id);
    const card = document.createElement("article");
    card.className = "source-card coverage-card";
    card.setAttribute("data-coverage-card", cov.source_id);

    const header = document.createElement("header");
    header.className = "coverage-card__header";

    const titleWrap = document.createElement("div");
    const h3 = document.createElement("h3");
    h3.className = "source-card__title";
    h3.textContent = cov.short_label;
    titleWrap.appendChild(h3);

    if (sourceMeta?.title) {
      const sub = document.createElement("p");
      sub.className = "source-card__subtitle";
      sub.textContent = sourceMeta.holding_institution
        ? `${sourceMeta.title} · ${sourceMeta.holding_institution}`
        : sourceMeta.title;
      titleWrap.appendChild(sub);
    }

    const badge = document.createElement("span");
    badge.className = "coverage-sample-badge";
    badge.textContent = formatSampleType(cov.project_reviewed_sample.sample_type || cov.sample_type);

    header.appendChild(titleWrap);
    header.appendChild(badge);
    card.appendChild(header);

    // Three-tier scope comparison table (Declared -> Local Pinned -> Reviewed Public Sample)
    const tableWrap = document.createElement("div");
    tableWrap.className = "inspector-table-wrap";
    const table = document.createElement("table");
    table.className = "inspector-crew-table";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    for (const heading of ["Scope Tier", "Years", "Records", "Scope Notes"]) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = heading;
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");

    const tiers: Array<{ label: string; years: string; count: string; desc: string }> = [
      {
        label: "Archive / Dataset Declared",
        years: formatYearSpan(cov.source_declared_scope.start_year, cov.source_declared_scope.end_year),
        count: "—",
        desc: cov.source_declared_scope.description,
      },
    ];

    if (cov.local_database_scope) {
      tiers.push({
        label: "Pinned Local Scope",
        years: formatYearSpan(cov.local_database_scope.start_year, cov.local_database_scope.end_year),
        count: cov.local_database_scope.record_count.toLocaleString("en-US"),
        desc: cov.local_database_scope.description,
      });
    }

    tiers.push({
      label: "Reviewed Public Sample",
      years: formatYearSpan(cov.project_reviewed_sample.start_year, cov.project_reviewed_sample.end_year),
      count: cov.project_reviewed_sample.record_count.toLocaleString("en-US"),
      desc: cov.project_reviewed_sample.discrete_years?.length
        ? `Discrete years: ${cov.project_reviewed_sample.discrete_years.join(", ")}`
        : "Continuous reviewed sample across span",
    });

    for (const tier of tiers) {
      const tr = document.createElement("tr");
      const tdLabel = document.createElement("td");
      tdLabel.textContent = tier.label;
      const tdYears = document.createElement("td");
      tdYears.textContent = tier.years;
      const tdCount = document.createElement("td");
      tdCount.textContent = tier.count;
      const tdDesc = document.createElement("td");
      tdDesc.textContent = tier.desc;
      tr.append(tdLabel, tdYears, tdCount, tdDesc);
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    tableWrap.appendChild(table);
    card.appendChild(tableWrap);

    if (cov.project_reviewed_sample.caveat) {
      const caveat = document.createElement("p");
      caveat.className = "coverage-card__caveat";
      caveat.textContent = `Methodological caveat: ${cov.project_reviewed_sample.caveat}`;
      card.appendChild(caveat);
    }

    if (onInspectSource) {
      const actions = document.createElement("div");
      actions.className = "coverage-card__actions";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "coverage-source-btn";
      btn.setAttribute("data-coverage-inspect-source", cov.source_id);
      btn.textContent = `Inspect ${cov.short_label} provenance`;
      btn.addEventListener("click", () => onInspectSource(cov.source_id, btn));
      actions.appendChild(btn);
      card.appendChild(actions);
    }

    container.appendChild(card);
  }
}
