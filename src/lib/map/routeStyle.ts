import type { Selection } from "../domain/types";
import type { CommodityFilterState } from "../state/commodityFilter";
import type { TimeFilterState } from "../state/timeFilter";

export type MapExpression = any;

export interface RoutePaintStyle {
  lineOpacity: MapExpression;
  lineWidth: MapExpression;
  lineColor: MapExpression;
  directionOpacity: MapExpression;
}

export interface RouteFocusState {
  filterActive: boolean;
  commodityActive: boolean;
  inFocusCondition: MapExpression;
}

const DEFAULT_ROUTE_COLOR = "#694d38";
const SELECTED_ROUTE_COLOR = "#c85a32";
const COMMODITY_ROUTE_COLOR = "#9e472a";

function buildSelectedEntityPaint(
  matchExpr: MapExpression,
  inFocusCondition: MapExpression,
  commodityActive: boolean,
  outOfFocusSelectedOpacity: number,
): RoutePaintStyle {
  return {
    lineOpacity: [
      "case",
      ["all", matchExpr, inFocusCondition],
      1.0,
      matchExpr,
      outOfFocusSelectedOpacity,
      inFocusCondition,
      commodityActive ? 0.28 : 0.12,
      0.02,
    ],
    lineWidth: ["case", matchExpr, 2.8, 1.4],
    lineColor: ["case", matchExpr, SELECTED_ROUTE_COLOR, DEFAULT_ROUTE_COLOR],
    directionOpacity: ["case", ["all", matchExpr, inFocusCondition], 0.88, matchExpr, 0.25, 0],
  };
}

/** Build combined period + commodity filter expressions for route display edges. */
export function buildRouteFocusConditions(
  timeFilter: Pick<TimeFilterState, "id" | "startYear" | "endYear">,
  commodityFilter: Pick<CommodityFilterState, "id">,
): RouteFocusState {
  const filterActive = timeFilter.id !== "all";
  const commodityActive = commodityFilter.id !== "all";
  const startY = timeFilter.startYear;
  const endY = timeFilter.endYear;

  const inTimeCondition: MapExpression = filterActive
    ? [
        "any",
        ...Array.from({ length: endY - startY + 1 }, (_, i) => [
          "in",
          startY + i,
          ["get", "member_years"],
        ]),
        [
          "all",
          [">=", ["get", "associated_record_year"], startY],
          ["<=", ["get", "associated_record_year"], endY],
        ],
      ]
    : true;

  const inCommodityCondition: MapExpression = commodityActive
    ? ["in", commodityFilter.id, ["get", "commodity_facets"]]
    : true;

  // Require a single constituent voyage to satisfy both filters when both are active.
  const inCombinedConstituentCondition: MapExpression =
    filterActive && commodityActive
      ? [
          "any",
          ...Array.from({ length: endY - startY + 1 }, (_, i) => [
            "in",
            `${commodityFilter.id}:${startY + i}`,
            ["get", "commodity_year_tokens"],
          ]),
        ]
      : true;

  const inFocusCondition: MapExpression =
    filterActive && commodityActive
      ? inCombinedConstituentCondition
      : filterActive
        ? inTimeCondition
        : commodityActive
          ? inCommodityCondition
          : true;

  return { filterActive, commodityActive, inFocusCondition };
}

/** Compute MapLibre paint expressions for `historical-routes-line` from selection & filter state. */
export function buildRoutePaintStyle(params: {
  selection: Selection;
  eventPlaceId?: string;
  inFocusCondition: MapExpression;
  commodityActive: boolean;
}): RoutePaintStyle {
  const { selection, eventPlaceId, inFocusCondition, commodityActive } = params;
  const focusedPortId = selection?.kind === "port" ? selection.id : eventPlaceId;

  if (focusedPortId) {
    const isConnectedToPort: MapExpression = [
      "any",
      ["==", ["get", "origin_place_id"], focusedPortId],
      ["==", ["get", "destination_place_id"], focusedPortId],
    ];
    return {
      lineOpacity: [
        "case",
        ["all", isConnectedToPort, inFocusCondition],
        0.95,
        isConnectedToPort,
        0.16,
        inFocusCondition,
        commodityActive ? 0.32 : 0.12,
        0.02,
      ],
      lineWidth: [
        "case",
        ["all", isConnectedToPort, inFocusCondition],
        2.4,
        isConnectedToPort,
        1.6,
        1.4,
      ],
      lineColor: commodityActive
        ? ["case", inFocusCondition, COMMODITY_ROUTE_COLOR, DEFAULT_ROUTE_COLOR]
        : DEFAULT_ROUTE_COLOR,
      directionOpacity: ["case", ["all", isConnectedToPort, inFocusCondition], 0.85, isConnectedToPort, 0.22, 0],
    };
  }

  if (selection?.kind === "ship") {
    return buildSelectedEntityPaint(
      ["in", selection.id, ["get", "constituent_vessel_ids"]],
      inFocusCondition,
      commodityActive,
      0.25,
    );
  }

  if (selection?.kind === "person") {
    return buildSelectedEntityPaint(
      ["in", selection.id, ["coalesce", ["get", "constituent_person_ids"], ["literal", []]]],
      inFocusCondition,
      commodityActive,
      0.28,
    );
  }

  if (selection?.kind === "convoy") {
    return buildSelectedEntityPaint(
      ["in", selection.id, ["coalesce", ["get", "constituent_convoy_ids"], ["literal", []]]],
      inFocusCondition,
      commodityActive,
      0.28,
    );
  }

  if (selection?.kind === "voyage") {
    return buildSelectedEntityPaint(
      ["any", ["==", ["get", "route_group_id"], selection.id], ["==", ["get", "id"], selection.id]],
      inFocusCondition,
      commodityActive,
      0.25,
    );
  }

  if (commodityActive) {
    return {
      lineOpacity: ["case", inFocusCondition, 0.82, 0.04],
      lineWidth: ["case", inFocusCondition, 2.0, 1.2],
      lineColor: ["case", inFocusCondition, COMMODITY_ROUTE_COLOR, DEFAULT_ROUTE_COLOR],
      directionOpacity: 0,
    };
  }

  return {
    lineOpacity: ["case", inFocusCondition, 0.34, 0.04],
    lineWidth: ["case", inFocusCondition, 1.3, 1.2],
    lineColor: DEFAULT_ROUTE_COLOR,
    directionOpacity: 0,
  };
}
