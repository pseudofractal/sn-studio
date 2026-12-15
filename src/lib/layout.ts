/**
 * Widths of the side bar (left, `pageList`) and the studio panel (right, `sidePanel`), in CSS
 * pixels.
 *
 * By default the side bar takes `PAGE_LIST_SHARE` of the window and the studio panel takes what is
 * left after `VIEW_SHARE` for the page view. A width the user dragged to
 * replaces the default. Whatever is stored, the page view keeps at least `MIN_VIEW_WIDTH`: the
 * side panel gives way first, then the page list.
 */

export const PAGE_LIST_SHARE = 0.18;
export const VIEW_SHARE = 0.58;
/** Share of the window taken by an expanded side panel. */
export const EXPANDED_SIDE_SHARE = 0.5;

/** Width of icon columns beside the panels; the studio's icons now sit inside it. */
export const RAIL_WIDTH = 0;
export const MIN_PAGE_LIST_WIDTH = 200;
export const MIN_SIDE_PANEL_WIDTH = 260;
export const MIN_VIEW_WIDTH = 360;

export type PanelName = 'pageList' | 'sidePanel';

/** What the user chose; `null` widths follow the window. */
export interface LayoutPreferences {
  pageList: number | null;
  sidePanel: number | null;
  sidePanelExpanded: boolean;
}

export type PanelWidths = Record<PanelName, number>;

export function defaultLayoutPreferences(): LayoutPreferences {
  return { pageList: null, sidePanel: null, sidePanelExpanded: false };
}

/** Preferences read from storage, with anything unusable replaced by the default. */
export function normaliseLayoutPreferences(value: unknown): LayoutPreferences {
  const stored = (value ?? {}) as Partial<Record<keyof LayoutPreferences, unknown>>;
  const width = (candidate: unknown) =>
    typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0 ? candidate : null;
  return {
    pageList: width(stored.pageList),
    sidePanel: width(stored.sidePanel),
    sidePanelExpanded: stored.sidePanelExpanded === true,
  };
}

/** Panel widths for a window `windowWidth` CSS pixels wide. */
export function resolveLayout(windowWidth: number, preferences: LayoutPreferences): PanelWidths {
  const defaultSidePanel = windowWidth * (1 - PAGE_LIST_SHARE - VIEW_SHARE) - RAIL_WIDTH;
  const wantedSidePanel = preferences.sidePanelExpanded
    ? windowWidth * EXPANDED_SIDE_SHARE
    : (preferences.sidePanel ?? defaultSidePanel);
  let pageList = Math.max(
    MIN_PAGE_LIST_WIDTH,
    preferences.pageList ?? windowWidth * PAGE_LIST_SHARE,
  );
  let sidePanel = Math.max(MIN_SIDE_PANEL_WIDTH, wantedSidePanel);

  const room = windowWidth - RAIL_WIDTH - MIN_VIEW_WIDTH;
  const excess = pageList + sidePanel - room;
  if (excess > 0) {
    const sidePanelGives = Math.min(excess, sidePanel - MIN_SIDE_PANEL_WIDTH);
    sidePanel -= sidePanelGives;
    pageList = Math.max(MIN_PAGE_LIST_WIDTH, pageList - (excess - sidePanelGives));
  }
  return { pageList: Math.round(pageList), sidePanel: Math.round(sidePanel) };
}
