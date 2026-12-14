import type { EntityKind, Selection } from "../domain/types";
import type { InspectorDom, RelationType, ViewKey } from "./types";

/** Convert internal geographic precision enums into reader-facing labels. */
export function humanizePrecision(prec: string): string {
  switch (prec) {
    case "colony_or_island":
      return "Colony / Island reference";
    case "populated_place":
      return "Settlement / Populated place";
    case "port_city":
      return "Port city";
    case "port_town":
      return "Port town";
    case "province_or_region":
      return "Province / Region reference";
    case "modern_navigation_reference_coordinate":
      return "Modern coordinate reference";
    case "modern_generalized_navigation_reference":
      return "Modern regional centroid";
    default:
      return prec.replace(/_/g, " ");
  }
}

/** Expand ISO partial/full dates with readable English month names. */
export function humanizeDate(raw: string, cal?: string): string {
  if (!raw) return "Unrecorded date";
  const [y, m, d] = raw.split("-");
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  let out = raw;
  if (y && m && d) {
    const mName = months[parseInt(m, 10) - 1] || m;
    out = `${raw} (${parseInt(d, 10)} ${mName} ${y})`;
  } else if (y && m) {
    const mName = months[parseInt(m, 10) - 1] || m;
    out = `${raw} (${mName} ${y})`;
  }
  if (cal) out += ` · ${cal}`;
  return out;
}

/** Pluralize common historical commodity measure labels when summed across rows. */
export function pluralizeMeasure(label: string, total: number): string {
  if (total === 1) return label;
  if (label === "Fanega") return "Fanegas";
  if (label === "Libra") return "Libras";
  return label;
}

/** Build a clickable relationship navigation row button. */
export function createRelationshipRow(
  type: RelationType,
  role: string,
  label: string,
  kind: EntityKind,
  id: string,
  onSelect: (selection: NonNullable<Selection>, returnTarget: HTMLElement) => void,
): HTMLElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "inspector-rel-row";
  btn.setAttribute("data-selection-kind", kind);
  btn.setAttribute("data-selection-id", id);

  const typeSpan = document.createElement("span");
  typeSpan.className = "inspector-rel-type";
  typeSpan.textContent = type;

  const contentSpan = document.createElement("span");
  contentSpan.className = "inspector-rel-content";

  const roleSpan = document.createElement("span");
  roleSpan.className = "inspector-rel-role";
  roleSpan.textContent = role;

  const sepSpan = document.createElement("span");
  sepSpan.className = "inspector-rel-sep";
  sepSpan.textContent = " · ";

  const labelSpan = document.createElement("span");
  labelSpan.className = "inspector-rel-label";
  labelSpan.textContent = label;

  contentSpan.append(roleSpan, sepSpan, labelSpan);
  btn.append(typeSpan, contentSpan);
  btn.addEventListener("click", () => onSelect({ kind, id }, btn));
  return btn;
}

/** Reveal the active record subview while hiding sibling views. */
export function activateInspectorView(views: InspectorDom["views"], active: ViewKey): void {
  for (const [key, el] of Object.entries(views)) {
    if (!el) continue;
    if (key === active) el.removeAttribute("hidden");
    else el.setAttribute("hidden", "");
  }
}

/** Wire an evidence drawer button click handler cleanly. */
export function bindEvidenceButton(
  btn: HTMLButtonElement | null,
  detailBuilder: () => { sourceId?: string; assertionIds?: string[] },
): void {
  if (!btn) return;
  btn.onclick = () => {
    const detail = detailBuilder();
    window.dispatchEvent(
      new CustomEvent("cc:open-source", {
        detail: {
          ...detail,
          triggerEl: btn,
        },
      }),
    );
  };
}
