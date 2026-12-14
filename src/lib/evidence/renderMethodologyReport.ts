import type { PublishedCorrections, PublishedManifest } from "../domain/types";

/**
 * Renders the public editorial methodology standards, uncertainty rules,
 * historical corrections ledger, and concern-reporting link inside SourceDrawer.
 */
export function renderMethodologyReport(
  correctionsData: PublishedCorrections,
  manifest: PublishedManifest | null,
  container: HTMLElement,
  titleEl: HTMLElement | null,
  subtitleEl: HTMLElement | null,
): void {
  container.replaceChildren();

  if (titleEl) titleEl.textContent = "Methodology & Corrections Log";
  if (subtitleEl) {
    const versionSuffix = manifest?.version ? ` · Corpus v${manifest.version}` : "";
    subtitleEl.textContent =
      `Provenance hierarchy, historical uncertainty standards, and public errata record${versionSuffix}.`;
  }

  // 1. Epistemic Standards Card
  const standardsCard = document.createElement("article");
  standardsCard.className = "source-card coverage-card";
  standardsCard.setAttribute("data-methodology-standards", "");

  const sHeader = document.createElement("header");
  sHeader.className = "coverage-card__header";
  const sTitle = document.createElement("h3");
  sTitle.className = "source-card__title";
  sTitle.textContent = "Editorial & Epistemic Standards";
  const sBadge = document.createElement("span");
  sBadge.className = "coverage-sample-badge";
  sBadge.textContent = "Static Provenance Architecture";
  sHeader.append(sTitle, sBadge);
  standardsCard.appendChild(sHeader);

  const standardsList = document.createElement("dl");
  standardsList.className = "methodology-dl";
  const rules: Array<[string, string]> = [
    [
      "Evidence Precedes Entities",
      "Every vessel, person, convoy, voyage, and historical note traces back to immutable source_records and assertions tagged by inspection_state (digital_content_inspected, dataset_record_inspected, metadata_only, upstream_cited_only), while entity attestations preserve source-layer evidence_layer labels separately from editorial normalization.",
    ],
    [
      "Conservative Entity Resolution",
      "Shared or similar ship and mariner names never merge automatically. Occurrences stay distinct unless shared chronology, masters, voyage ports, or prize/register links justify an auditable match, preserving contradictions intact.",
    ],
    [
      "Route Geometry & Uncertainty",
      "Published data files store endpoints_only connections (is_track_observed: false). At display time, dashed sea-lane arcs route corridors over open water (toggleable back to straight chords via the map legend) strictly as schematic presentation geometry, never observed logbook tracks. Metadata-only prize threads without recorded destinations omit synthetic routes.",
    ],
    [
      "Rights, Boundaries & Ethics",
      "Non-commercial scans (such as Nationaal Archief 2.22.24 / TNA HCA 32 Sailing Letters) remain link-only and metadata_only rather than locally mirrored. Human beings are never classified or indexed as commercial commodities.",
    ],
    [
      "Dataset Carrier Discrimination",
      "Analytical dataset groupings without a commanded fleet record (such as Crespo FLOTA 189 'Barco Holandés') and individual vessel rows carrying contradictory fleet foreign keys (row 7488) are excluded from commanded historical convoys.",
    ],
  ];
  for (const [term, desc] of rules) {
    const dt = document.createElement("dt");
    dt.textContent = term;
    const dd = document.createElement("dd");
    dd.textContent = desc;
    standardsList.append(dt, dd);
  }
  standardsCard.appendChild(standardsList);
  container.appendChild(standardsCard);

  // 2. Historical Corrections Log Section
  const corrHeading = document.createElement("h3");
  corrHeading.className = "methodology-section-heading";
  corrHeading.textContent = `Published Corrections Log (${correctionsData.corrections.length})`;
  container.appendChild(corrHeading);

  for (const entry of correctionsData.corrections) {
    const card = document.createElement("article");
    card.className = "source-card coverage-card";
    card.setAttribute("data-correction-card", entry.id);

    const header = document.createElement("header");
    header.className = "coverage-card__header";

    const titleWrap = document.createElement("div");
    const h4 = document.createElement("h4");
    h4.className = "source-card__title";
    h4.textContent = entry.id;
    const sub = document.createElement("p");
    sub.className = "source-card__subtitle";
    const versionPart = entry.first_corrected_version === "pending"
      ? "pending external acceptance"
      : `v${entry.first_corrected_version}`;
    sub.textContent = `${entry.date} · ${versionPart} · ${entry.category}`;
    titleWrap.append(h4, sub);

    const statusBadge = document.createElement("span");
    statusBadge.className = "coverage-sample-badge";
    statusBadge.textContent = entry.status.includes("accepted") ? "Accepted" : "Proposal";

    header.append(titleWrap, statusBadge);
    card.appendChild(header);

    const summary = document.createElement("p");
    summary.className = "coverage-card__caveat";
    summary.textContent = entry.summary;
    card.appendChild(summary);

    if (entry.impacted_objects.length > 0) {
      const impact = document.createElement("p");
      impact.className = "methodology-impact-list";
      impact.textContent = `Impacted records: ${entry.impacted_objects.join(", ")}`;
      card.appendChild(impact);
    }

    container.appendChild(card);
  }

  // 3. Challenge / Concern Reporting Card
  const feedbackCard = document.createElement("article");
  feedbackCard.className = "source-card coverage-card";
  feedbackCard.setAttribute("data-methodology-feedback", "");

  const fTitle = document.createElement("h3");
  fTitle.className = "source-card__title";
  fTitle.textContent = "Challenge a Claim or Report an Error";
  const fNote = document.createElement("p");
  fNote.className = "coverage-card__caveat";
  fNote.textContent =
    "Substantive historical, archival, geographic, or provenance challenges are investigated against the underlying source chain and published records and logged under the Corrections Policy.";

  const issueBase = correctionsData.issue_report_url || "https://github.com/edonahue/charted-currents/issues/new";
  const issueParams = new URLSearchParams({
    title: "Historical or Provenance Concern: ",
    body: [
      `Corpus Version: ${manifest?.version || "published"}`,
      "Impacted Record / Place / Vessel / Convoy ID:",
      "Source Citation & Evidence:",
      "Description of Discrepancy:",
    ].join("\n"),
  });
  const actions = document.createElement("div");
  actions.className = "coverage-card__actions methodology-report-actions";
  const link = document.createElement("a");
  link.className = "coverage-source-btn methodology-issue-link";
  link.href = `${issueBase}?${issueParams.toString()}`;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.setAttribute("data-methodology-report-link", "");
  link.textContent = "Open Pre-Filled Correction Issue on GitHub ↗";
  actions.appendChild(link);

  feedbackCard.append(fTitle, fNote, actions);
  container.appendChild(feedbackCard);
}
