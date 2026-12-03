# Ship-Resolution Evidence Rubric

Operationalizes `docs/ENTITY_RESOLUTION_POLICY.md` for vessel occurrences (`ship_occurrence → canonical ship`).

## Core Invariant

**Name equality is candidate generation, not identity proof.**

Deterministic scoring and contradiction checks rank candidate matches and generate structured Class D review dossiers (`data/pipeline/resolution/ship_rubric.py`). They **never** auto-merge canonical entities or assign `documented` identity without explicit human review.

## Discriminators Evaluated

| Discriminator | Positive Signal | Contradiction / Negative Signal |
| :--- | :--- | :--- |
| **Normalized vessel name / alias** | Exact or NFKD-folded match (required for candidate pairing) | Unrelated vessel names without attested alias |
| **Master / captain** | Compatible normalized master name | Different named masters in the same year/convoy (or across short intervals without substitution note) |
| **Tonnage / burden** | Within ≤20% tolerance (accounting for historical measure variance) | >35% divergence in numeric tonnage without unit/system explanation |
| **Construction origin / age** | Compatible build origin (`FABRICA` / `construction_place`) | Explicitly conflicting construction origins |
| **Chronology & route compatibility** | Plausible multi-year career or sequential return leg | Simultaneous incompatible voyages (same year, conflicting routes/fleets without turnaround) |
| **Archival / source reference** | Independent archival series or explicit cross-reference | Upstream-citation dependency (same archival series cited twice is a source chain, not independent corroboration) |

## Proposed Resolution States (Non-Publishing)

- `distinct_occurrence`: One or more hard contradictions detected (e.g., simultaneous incompatible voyages, conflicting masters in same year, incompatible tonnage >35%, conflicting build origin, or >25-year career gap without continuity evidence).
- `probable_match_candidate`: Compatible name + at least two independent positive discriminators (e.g., matching master + compatible tonnage/chronology) and zero contradictions. Still requires human review before promotion.
- `possible_candidate`: Compatible name + zero hard contradictions, but insufficient positive discriminators (e.g., name-only match or missing master/tonnage). Never promoted as a merge without additional evidence.

## Contradiction Preservation

When contradictions are detected, they are recorded verbatim in `contradictory_evidence` inside the resolution dossier and preserved for review rather than smoothed away.
