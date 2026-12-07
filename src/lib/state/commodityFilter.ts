/**
 * src/lib/state/commodityFilter.ts
 *
 * Lightweight, typed client state for commodity-facet focus in Charted Currents.
 * Mirrors TimeFilterStore subscription semantics and integrates with URL navigation state.
 */

import type { CommodityFacet } from "../domain/types.ts";

export type CommodityFilterId = "all" | CommodityFacet;

export interface CommodityFilterState {
  id: CommodityFilterId;
  label: string;
  shortLabel: string;
}

export const COMMODITY_FILTER_PRESETS: Record<CommodityFilterId, CommodityFilterState> = {
  all: {
    id: "all",
    label: "All records",
    shortLabel: "All",
  },
  cacao: {
    id: "cacao",
    label: "Cacao",
    shortLabel: "Cacao",
  },
  tobacco: {
    id: "tobacco",
    label: "Tobacco",
    shortLabel: "Tobacco",
  },
  specie: {
    id: "specie",
    label: "Silver & Specie",
    shortLabel: "Specie",
  },
  indigo: {
    id: "indigo",
    label: "Indigo (Añil)",
    shortLabel: "Indigo",
  },
  cotton: {
    id: "cotton",
    label: "Cotton",
    shortLabel: "Cotton",
  },
  sugar: {
    id: "sugar",
    label: "Sugar",
    shortLabel: "Sugar",
  },
  tortoiseshell: {
    id: "tortoiseshell",
    label: "Tortoiseshell (Carey)",
    shortLabel: "Tortoiseshell",
  },
  copper: {
    id: "copper",
    label: "Copper",
    shortLabel: "Copper",
  },
};

export type CommodityFilterListener = (state: CommodityFilterState) => void;

export class CommodityFilterStore {
  private current: CommodityFilterState = COMMODITY_FILTER_PRESETS.all;
  private listeners = new Set<CommodityFilterListener>();

  get(): CommodityFilterState {
    return this.current;
  }

  set(presetKey: CommodityFilterId | string | CommodityFilterState): void {
    const next = typeof presetKey === "string"
      ? (Object.hasOwn(COMMODITY_FILTER_PRESETS, presetKey)
          ? COMMODITY_FILTER_PRESETS[presetKey as CommodityFilterId]
          : COMMODITY_FILTER_PRESETS.all)
      : presetKey;
    if (this.current.id === next.id && this.current.label === next.label) return;
    this.current = next;
    this.notify();
  }

  subscribe(listener: CommodityFilterListener): () => void {
    this.listeners.add(listener);
    listener(this.current);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.current);
    }
  }
}

export const commodityFilterStore = new CommodityFilterStore();
