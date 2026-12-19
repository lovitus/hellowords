import type { Label } from "./types";
import { LABEL_ENCOUNTER_OPACITY } from "./discovery";
import { sceneLabelRevealOpacity } from "./labelLayout";
import type {
  SceneLabelCamera,
  SceneLabelLayoutItem,
  SceneLabelLayoutOptions,
  SceneLabelProtectedRegion,
  SceneLabelViewport,
} from "./labelLayout";

/**
 * Deterministic callout placement for scene words. During continuous manual
 * zoom the caller can also supply the last painted offsets. Legal old slots
 * are then reserved before the layout looks for alternatives.
 */
export interface ScenePlacementOptions {
  readonly measureLabel?: typeof scenePlacementSize;
  readonly selectedLabelId?: string | null;
  readonly protectedRegions?: readonly SceneLabelProtectedRegion[];
  readonly portalCueRegions?: readonly SceneLabelProtectedRegion[];
  /** Intrinsic photo size when compact portrait labels must stay on the visible photograph. */
  readonly photoSize?: Pick<SceneLabelViewport, "width" | "height">;
  /** Words of the focused detail zone, placed before other words of equal rank. */
  readonly priorityLabelIds?: ReadonlySet<string>;
  /** Keep nearby portrait landmarks clear; slide wide captions where edge room is tight. */
  readonly compactLandmarkPlacement?: "protect" | "slide";
  /** Let a folded navigator reveal a word in the gap beside its object. */
  readonly allowShortLeaderFallback?: boolean;
  /** On the district atlas, leave other landmarks at this detail level visible when a slot allows it. */
  readonly preserveAtlasAnchors?: boolean;
  readonly preferredOffsets?: ReadonlyMap<string, Pick<SceneLabelLayoutItem, "offsetX" | "offsetY" | "layoutOffset">>;
  /** On the return journey, keep open the known slots of other incoming words. */
  readonly returningOffsets?: SceneLabelLayoutOptions["preferredOffsets"];
  /** Maximum distance a returning word can still be from its remembered slot, in CSS pixels. */
  readonly remainingReturnTravel?: number;
}

interface Rect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

interface Segment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

interface PortalCircle {
  x: number;
  y: number;
  radius: number;
}

interface Slot {
  readonly rect: Rect;
  readonly segment: Segment;
}

type Direction = readonly [number, number];

/** Preferred order: right-hand side first (reading direction), then left, then vertical. */
const DIRECTIONS = ([
  [1, -1],
  [1, 0],
  [1, 1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
] as const).map(([x, y]) => {
  const length = Math.hypot(x, y);
  return { x: x / length, y: y / length };
});

/** Distance from anchor to the nearest pill edge, tried shortest first. */
const LEADER_DISTANCES = [14, 30, 52, 80] as const;
/**
 * Compact screens also try a very short leader first. Such a slot is only
 * taken when its pill covers no other word's anchor, so a tight pill never
 * hides a neighbouring word.
 */
const COMPACT_LEADER_DISTANCES = [8, 14, 30, 52, 80] as const;
const LANDMARK_SIDES = [-1, 1] as const;
const LANDMARK_OFFSETS = [0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75] as const;
const SHORT_LEADER_DISTANCE = 8;
// When a conflict would flip a word to the far side of its object, look for a
// legal position around its previous pill within a single visible movement.
const MAX_SLOT_SHIFT = 120;
const LOCAL_SHIFT_DISTANCES = [...LEADER_DISTANCES, 112, MAX_SLOT_SHIFT - 0.5];
const RETURN_APPROACH_DISTANCES = [...LOCAL_SHIFT_DISTANCES].reverse().concat(0);
const LOCAL_SHIFT_DIRECTIONS: readonly Direction[] = Array.from({ length: 24 }, (_, index) => {
  const angle = index * Math.PI / 12;
  return [Math.cos(angle), Math.sin(angle)];
});
const VIEWPORT_MARGIN = 4;
// The 28px compact touch target extends 5px above and below its 18px pill.
const PHOTO_VERTICAL_MARGIN = 5;
/** Pill clearance; compact screens pack words slightly tighter, since their pills are taller. */
const PILL_GAP = 3;
const COMPACT_PILL_GAP = 2;
// The 40px phone portal footprint includes a 4px halo. The leader's
// widest stroke extends 1.5px to either side of its centre line.
const PORTAL_INK_INSET = 4 - 1.5;
const ANCHOR_CLEARANCE = 3;
const SLOT_CELL_SIZE = 64;

export const LABEL_FONT_SIZE = 14;
export const LABEL_ROW_HEIGHT = 17;
export const LABEL_BODY_HEIGHT = 18;
export const LABEL_LINE_WIDTH = 246;
const CJK = /[\u3000-\u9fff\uf900-\ufaff]/;

function estimatedWidth(text: string): number {
  let width = 0;
  for (const character of text) width += CJK.test(character) ? LABEL_FONT_SIZE : 7.5;
  return width;
}

/** Approximation for the server-rendered button window before the canvas can measure glyphs. */
export function scenePlacementSize(
  label: Label,
  meaningVisible: boolean,
  compact: boolean,
): { width: number; height: number } {
  const word = estimatedWidth(label.word);
  const meaning = meaningVisible && label.translation ? estimatedWidth(label.translation) : 0;
  const inlineWidth = word + (meaning ? 5 + meaning : 0);
  const wrap = inlineWidth > LABEL_LINE_WIDTH || (compact && meaning > 0 && label.stackCompactTranslation);
  const rows = wrap ? Math.max(1, Math.ceil(word / LABEL_LINE_WIDTH)) + Math.ceil(meaning / LABEL_LINE_WIDTH) : 1;
  return {
    width: Math.max(24, Math.ceil(Math.min(LABEL_LINE_WIDTH, wrap ? Math.max(word, meaning) : inlineWidth)) + 12),
    height: LABEL_BODY_HEIGHT + (rows - 1) * LABEL_ROW_HEIGHT,
  };
}

function rectAt(centerX: number, centerY: number, width: number, height: number): Rect {
  return {
    left: centerX - width / 2,
    right: centerX + width / 2,
    top: centerY - height / 2,
    bottom: centerY + height / 2,
  };
}

function rectsOverlap(first: Rect, second: Rect, gap: number): boolean {
  return first.left < second.right + gap
    && first.right + gap > second.left
    && first.top < second.bottom + gap
    && first.bottom + gap > second.top;
}

function pointInRect(x: number, y: number, rect: Rect, gap: number): boolean {
  return x >= rect.left - gap && x <= rect.right + gap
    && y >= rect.top - gap && y <= rect.bottom + gap;
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx;
}

function segmentCrossesEdge(first: Segment, x1: number, y1: number, x2: number, y2: number): boolean {
  const d1 = cross(x2 - x1, y2 - y1, first.x1 - x1, first.y1 - y1);
  const d2 = cross(x2 - x1, y2 - y1, first.x2 - x1, first.y2 - y1);
  const d3 = cross(first.x2 - first.x1, first.y2 - first.y1, x1 - first.x1, y1 - first.y1);
  const d4 = cross(first.x2 - first.x1, first.y2 - first.y1, x2 - first.x1, y2 - first.y1);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0))
    && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function segmentTouchesRect(segment: Segment, rect: Rect): boolean {
  // Reject only strict separation so points on an edge keep the existing contact rules.
  if ((segment.x1 < rect.left && segment.x2 < rect.left)
    || (segment.x1 > rect.right && segment.x2 > rect.right)
    || (segment.y1 < rect.top && segment.y2 < rect.top)
    || (segment.y1 > rect.bottom && segment.y2 > rect.bottom)) return false;
  if (pointInRect(segment.x1, segment.y1, rect, 0) || pointInRect(segment.x2, segment.y2, rect, 0)) return true;
  return segmentCrossesEdge(segment, rect.left, rect.top, rect.right, rect.top)
    || segmentCrossesEdge(segment, rect.right, rect.top, rect.right, rect.bottom)
    || segmentCrossesEdge(segment, rect.right, rect.bottom, rect.left, rect.bottom)
    || segmentCrossesEdge(segment, rect.left, rect.bottom, rect.left, rect.top);
}

// A portal button is round. If it already covers the anchor, prefer a line
// heading straight out of the button over one passing through its middle.
function leaderPassesBehindPortal(line: Segment, cue: PortalCircle): boolean {
  const cx = cue.x - line.x1;
  const cy = cue.y - line.y1;
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const projection = cx * dx + cy * dy;
  if (projection <= 0) return false;
  const t = Math.min(1, projection / (dx * dx + dy * dy));
  const gapX = cx - t * dx;
  const gapY = cy - t * dy;
  const radius = cue.radius - PORTAL_INK_INSET;
  return gapX * gapX + gapY * gapY < radius * radius;
}

function compareLabels(
  first: { label: Label; lod: number; distance: number; selected: boolean; priority: number },
  second: { label: Label; lod: number; distance: number; selected: boolean; priority: number },
  focusByDistance: boolean,
): number {
  return Number(second.selected) - Number(first.selected)
    || second.priority - first.priority
    || (focusByDistance && first.priority && second.priority ? first.distance - second.distance : 0)
    || first.lod - second.lod
    || first.distance - second.distance
    || first.label.id.localeCompare(second.label.id);
}

export function computeScenePlacements(
  labels: readonly Label[],
  camera: SceneLabelCamera,
  viewport: SceneLabelViewport,
  meaningVisible: boolean,
  options: ScenePlacementOptions = {},
): SceneLabelLayoutItem[] {
  const scale = camera.fit * camera.scale;
  const centerX = viewport.width / 2;
  const centerY = viewport.height / 2;
  const photo = options.photoSize;
  // Reject offscreen objects before they can claim a remembered slot or
  // block another leader. Only the pill needs an inset, so edge dots stay tappable.
  const anchorLeft = photo ? Math.max(0, camera.x) : 0;
  const anchorRight = photo ? Math.min(viewport.width, camera.x + photo.width * scale) : viewport.width;
  const anchorTop = photo ? Math.max(0, camera.y) : 0;
  const anchorBottom = photo ? Math.min(viewport.height, camera.y + photo.height * scale) : viewport.height;
  const left = anchorLeft + VIEWPORT_MARGIN;
  const right = anchorRight - VIEWPORT_MARGIN;
  const verticalMargin = photo ? PHOTO_VERTICAL_MARGIN : VIEWPORT_MARGIN;
  const top = anchorTop + verticalMargin;
  const bottom = anchorBottom - verticalMargin;
  const portalCues = options.portalCueRegions ?? [];
  const chrome = options.protectedRegions ?? [];
  const protectedRegions = photo || !portalCues.length ? chrome : [...chrome, ...portalCues];
  const photoPortals = photo ? portalCues.map(rect => ({
    x: (rect.left + rect.right) / 2,
    y: (rect.top + rect.bottom) / 2,
    radius: (rect.right - rect.left) / 2,
  })) : [];
  const preferredOffsets = options.preferredOffsets;
  function retainedOffset(id: string) {
    const previous = preferredOffsets?.get(id);
    return options.returningOffsets?.size ? (previous?.layoutOffset ?? previous) : previous;
  }
  const pillGap = viewport.compact ? COMPACT_PILL_GAP : PILL_GAP;
  const leaderDistances = viewport.compact ? COMPACT_LEADER_DISTANCES : LEADER_DISTANCES;
  const candidates: Array<{ label: Label; lod: number; distance: number; selected: boolean; priority: number; anchorX: number; anchorY: number; width: number; height: number }> = [];
  for (const label of labels) {
    if (label.minScale !== undefined && camera.scale < label.minScale) continue;
    if (label.maxScale !== undefined && camera.scale > label.maxScale) continue;
    const anchorX = camera.x + label.x * scale;
    const anchorY = camera.y + label.y * scale;
    if (
      anchorX < anchorLeft
      || anchorX > anchorRight
      || anchorY < anchorTop
      || anchorY > anchorBottom
    ) continue;
    const size = (options.measureLabel ?? scenePlacementSize)(label, meaningVisible, viewport.compact);
    let priority = Number(options.priorityLabelIds?.has(label.id) ?? false);
    // A landmark next to an entrance has fewer clear directions left.
    if (priority && photoPortals.some(cue =>
      Math.hypot(anchorX - cue.x, anchorY - cue.y) < cue.radius - PORTAL_INK_INSET)) priority++;
    candidates.push({
      label,
      lod: Math.min(4, Math.max(0, Math.round(label.minLevel ?? 0))),
      distance: (anchorX - centerX) ** 2 + (anchorY - centerY) ** 2,
      selected: label.id === options.selectedLabelId,
      priority,
      anchorX,
      anchorY,
      width: size.width,
      height: size.height,
    });
  }
  // In a portrait photo, give the focused zone's overview words the first
  // slots. A nearby part such as a spout can otherwise hide the faucet itself.
  const focusByDistance = viewport.compact && !photo;
  candidates.sort((first, second) => compareLabels(first, second, focusByDistance));
  const landmarks = options.compactLandmarkPlacement ? candidates.filter(candidate => candidate.priority) : candidates;

  const clearance = Math.max(pillGap, ANCHOR_CLEARANCE);
  const cellStride = Math.ceil((viewport.width + 2 * clearance) / SLOT_CELL_SIZE) + 1;
  type Candidate = (typeof candidates)[number];
  interface IndexedSlot extends Slot, Rect {
    candidate: Candidate;
    lastQuery: number;
    released?: boolean;
  }
  const slotCells = new Map<number, IndexedSlot[]>();
  const reserved = options.returningOffsets?.size ? new Map<string, IndexedSlot>() : undefined;
  // Shrinking past fit compresses the whole room. Keep the two overview
  // levels readable before the old offsets of finer details can crowd them out.
  const shrinkingOverview = !viewport.compact && camera.scale < 1 && preferredOffsets?.size
    && !reserved && !options.priorityLabelIds?.size;
  let queryNumber = 0;
  const placed = new Map<string, SceneLabelLayoutItem>();
  let anchorCells: Map<number, Candidate[]> | undefined;
  function coversUnplacedAnchor(rect: Rect, selfId: string, priorityOnly = false, maxLod = 4): boolean {
    // Anchors stay fixed throughout this layout even when a neighbour's pill moves.
    if (!anchorCells) {
      anchorCells = new Map();
      for (const candidate of candidates) {
        const key = Math.floor(candidate.anchorY / SLOT_CELL_SIZE) * cellStride + Math.floor(candidate.anchorX / SLOT_CELL_SIZE);
        const cell = anchorCells.get(key);
        if (cell) cell.push(candidate);
        else anchorCells.set(key, [candidate]);
      }
    }
    const firstColumn = Math.floor((rect.left - ANCHOR_CLEARANCE) / SLOT_CELL_SIZE);
    const lastColumn = Math.floor((rect.right + ANCHOR_CLEARANCE) / SLOT_CELL_SIZE);
    const firstRow = Math.floor((rect.top - ANCHOR_CLEARANCE) / SLOT_CELL_SIZE);
    const lastRow = Math.floor((rect.bottom + ANCHOR_CLEARANCE) / SLOT_CELL_SIZE);
    for (let row = firstRow; row <= lastRow; row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        const cell = anchorCells.get(row * cellStride + column);
        if (!cell) continue;
        for (const other of cell) {
          if (other.label.id !== selfId && (!priorityOnly || other.priority) && other.lod <= maxLod
            && pointInRect(other.anchorX, other.anchorY, rect, ANCHOR_CLEARANCE) && !placed.has(other.label.id)) return true;
        }
      }
    }
    return false;
  }

  // The whole leader lies between the anchor and the center of the pill.
  // Pad the stored cell range and the trial by the same clearance as before.
  function visitSlotCells(bounds: Rect, visit: (key: number) => boolean | void): boolean {
    const firstColumn = Math.floor(bounds.left / SLOT_CELL_SIZE);
    const lastColumn = Math.floor(bounds.right / SLOT_CELL_SIZE);
    const firstRow = Math.floor(bounds.top / SLOT_CELL_SIZE);
    const lastRow = Math.floor(bounds.bottom / SLOT_CELL_SIZE);
    for (let row = firstRow; row <= lastRow; row += 1) {
      const rowKey = row * cellStride;
      for (let column = firstColumn; column <= lastColumn; column += 1) {
        if (visit(rowKey + column)) return true;
      }
    }
    return false;
  }

  function slotCoveringAnchor(x: number, y: number): IndexedSlot | undefined {
    const key = Math.floor(y / SLOT_CELL_SIZE) * cellStride + Math.floor(x / SLOT_CELL_SIZE);
    return slotCells.get(key)?.find(slot => !slot.released && pointInRect(x, y, slot.rect, ANCHOR_CLEARANCE));
  }

  // Rejected trials never escape this layout. Only a legal slot needs its own geometry.
  const trialRect = { left: 0, right: 0, top: 0, bottom: 0 };
  const trialBounds = { left: 0, right: 0, top: 0, bottom: 0 };
  const trialSegment = { x1: 0, y1: 0, x2: 0, y2: 0 };
  let blockingSlot: IndexedSlot | undefined;

  function conflictsWithSlot(rect: Rect, line: Segment, other: Slot): boolean {
    const leader = other.segment;
    return rectsOverlap(rect, other.rect, pillGap)
      || pointInRect(leader.x1, leader.y1, rect, ANCHOR_CLEARANCE)
      || segmentTouchesRect(line, other.rect)
      || segmentCrossesEdge(line, leader.x1, leader.y1, leader.x2, leader.y2)
      || segmentTouchesRect(leader, rect);
  }

  function cellBlocksTrial(key: number): boolean {
    const cell = slotCells.get(key);
    if (!cell) return false;
    for (const other of cell) {
      if (other.released || other.lastQuery === queryNumber) continue;
      other.lastQuery = queryNumber;
      // A shared grid cell alone does not imply that the callouts can touch.
      // Keep edge contact in the precise test, including the anchor clearance.
      if (trialBounds.right < other.left || trialBounds.left > other.right
        || trialBounds.bottom < other.top || trialBounds.top > other.bottom) continue;
      if (conflictsWithSlot(trialRect, trialSegment, other)) {
        blockingSlot = other;
        return true;
      }
    }
    return false;
  }

  function freeSlot(candidate: Candidate, centerX: number, centerY: number, short = false): Slot | null {
    trialRect.left = centerX - candidate.width / 2;
    trialRect.right = centerX + candidate.width / 2;
    trialRect.top = centerY - candidate.height / 2;
    trialRect.bottom = centerY + candidate.height / 2;
    if (
      trialRect.left < left
      || trialRect.right > right
      || trialRect.top < top
      || trialRect.bottom > bottom
    ) return null;
    for (const region of protectedRegions) {
      if (rectsOverlap(trialRect, region, 0)) return null;
    }
    for (const cue of photoPortals) {
      const gapX = Math.max(0, Math.abs(cue.x - centerX) - candidate.width / 2);
      const gapY = Math.max(0, Math.abs(cue.y - centerY) - candidate.height / 2);
      if (gapX * gapX + gapY * gapY < cue.radius * cue.radius) return null;
    }
    trialSegment.x1 = candidate.anchorX;
    trialSegment.y1 = candidate.anchorY;
    trialSegment.x2 = centerX;
    trialSegment.y2 = centerY;
    queryNumber++;
    trialBounds.left = Math.min(trialRect.left, candidate.anchorX) - clearance;
    trialBounds.right = Math.max(trialRect.right, candidate.anchorX) + clearance;
    trialBounds.top = Math.min(trialRect.top, candidate.anchorY) - clearance;
    trialBounds.bottom = Math.max(trialRect.bottom, candidate.anchorY) + clearance;
    if (visitSlotCells(trialBounds, cellBlocksTrial)) return null;
    if (shrinkingOverview && candidate.lod <= 1 && !candidate.selected
      && coversUnplacedAnchor(trialRect, candidate.label.id, false, 1)) return null;
    if (short && coversUnplacedAnchor(trialRect, candidate.label.id)) return null;
    return { rect: { ...trialRect }, segment: { ...trialSegment } };
  }

  function occupy(candidate: Candidate, slot: Slot, layoutOffset?: SceneLabelLayoutItem["layoutOffset"]) {
    const { segment } = slot;
    const indexed: IndexedSlot = {
      rect: slot.rect, segment, candidate, lastQuery: 0,
      left: Math.min(slot.rect.left, segment.x1) - clearance,
      right: Math.max(slot.rect.right, segment.x1) + clearance,
      top: Math.min(slot.rect.top, segment.y1) - clearance,
      bottom: Math.max(slot.rect.bottom, segment.y1) + clearance,
    };
    reserved?.set(candidate.label.id, indexed);
    visitSlotCells(indexed, (key) => {
      const cell = slotCells.get(key);
      if (cell) cell.push(indexed);
      else slotCells.set(key, [indexed]);
    });
    placed.set(candidate.label.id, {
      id: candidate.label.id,
      lod: candidate.lod as SceneLabelLayoutItem["lod"],
      opacity: 1,
      interactive: true,
      adaptive: false,
      width: candidate.width,
      height: candidate.height,
      screenX: segment.x2,
      screenY: segment.y2,
      offsetX: segment.x2 - segment.x1,
      offsetY: segment.y2 - segment.y1,
      layoutOffset,
      placementOrder: placed.get(candidate.label.id)?.placementOrder ?? placed.size,
    });
  }

  function placeInFreeSlot(candidate: Candidate) {
    const { anchorX, anchorY, width, height } = candidate;
    if (!candidate.priority && slotCoveringAnchor(anchorX, anchorY)) return;
    const previous = retainedOffset(candidate.label.id);
    const destination = options.returningOffsets?.get(candidate.label.id);
    // A newly readable word may already have a remembered side of its object.
    // If the old slot was blocked, bias the next search one short leader toward
    // home. Measure the actual jump from the last painted position throughout.
    let preferred = previous ?? destination;
    if (previous && destination) {
      const dx = destination.offsetX - previous.offsetX;
      const dy = destination.offsetY - previous.offsetY;
      const distance = Math.hypot(dx, dy);
      if (distance > 0) {
        const step = Math.min(1, LEADER_DISTANCES[0] / distance);
        preferred = { offsetX: previous.offsetX + dx * step, offsetY: previous.offsetY + dy * step };
      }
    }
    if (preferred) {
      // A pill grazing the edge can slide along it while its anchor stays on
      // screen. Try that minimum translation before changing leader direction.
      const oldX = anchorX + preferred.offsetX;
      const oldY = anchorY + preferred.offsetY;
      const x = Math.max(left + width / 2, Math.min(right - width / 2, oldX));
      const y = Math.max(top + height / 2, Math.min(bottom - height / 2, oldY));
      const from = previous ?? preferred;
      if ((x !== oldX || y !== oldY)
        && Math.hypot(x - anchorX - from.offsetX, y - anchorY - from.offsetY) <= MAX_SLOT_SHIFT
        && !pointInRect(anchorX, anchorY, rectAt(x, y, width, height), ANCHOR_CLEARANCE)) {
        const slot = freeSlot(candidate, x, y);
        if (slot) {
          occupy(candidate, slot);
          return;
        }
      }
      // Slide a grazing caption along the control before a canonical slot
      // takes it around the corner and across its object on the next frame.
      const oldRect = rectAt(oldX, oldY, width, height);
      for (const region of chrome) {
        if (!rectsOverlap(oldRect, region, 0)) continue;
        const shifts = [
          [region.left - oldRect.right, 0], [region.right - oldRect.left, 0],
          [0, region.top - oldRect.bottom], [0, region.bottom - oldRect.top],
        ];
        shifts.sort(([ax, ay], [bx, by]) => Math.hypot(ax, ay) - Math.hypot(bx, by));
        for (const [dx, dy] of shifts) {
          if (Math.hypot(dx, dy) > LEADER_DISTANCES[0]) break;
          const cx = oldX + dx, cy = oldY + dy;
          if (pointInRect(anchorX, anchorY, rectAt(cx, cy, width, height), ANCHOR_CLEARANCE)
            || Math.hypot(cx - anchorX - from.offsetX, cy - anchorY - from.offsetY) > MAX_SLOT_SHIFT) continue;
          const slot = freeSlot(candidate, cx, cy);
          if (slot) {
            occupy(candidate, slot);
            return;
          }
        }
      }
    }
    let closest: Slot | null = null;
    let smallestShift = Infinity;
    let closestInReach = false;
    for (const distance of leaderDistances) {
      for (const { x: directionX, y: directionY } of DIRECTIONS) {
        const support = (width / 2) * Math.abs(directionX) + (height / 2) * Math.abs(directionY);
        const reach = distance + support;
        // On narrow screens the nearest corner of a diagonal pill sits
        // `distance` from the anchor, even for a long, thin word.
        const rayX = anchorX + (viewport.compact
          ? Math.sign(directionX) * width / 2 + directionX * distance
          : directionX * reach);
        // A bilingual pill can slide along the photo edge while its vertical
        // gap keeps the object and the end of its leader visible.
        const pillCenterX = photoPortals.length && directionY
          ? Math.max(left + width / 2, Math.min(right - width / 2, rayX)) : rayX;
        const pillCenterY = anchorY + (viewport.compact
          ? Math.sign(directionY) * height / 2 + directionY * distance
          : directionY * reach);
        const shift = preferred
          ? (pillCenterX - anchorX - preferred.offsetX) ** 2 + (pillCenterY - anchorY - preferred.offsetY) ** 2
          : 0;
        const inReach = !previous || (pillCenterX - anchorX - previous.offsetX) ** 2
          + (pillCenterY - anchorY - previous.offsetY) ** 2 <= MAX_SLOT_SHIFT ** 2;
        if ((closestInReach && !inReach) || (closestInReach === inReach && shift >= smallestShift)) continue;
        const slot = freeSlot(candidate, pillCenterX, pillCenterY, distance === SHORT_LEADER_DISTANCE);
        if (!slot) continue;
        if (!preferred) {
          // Keep a readable word even when every legal slot crosses a button.
          if (photoPortals.length && photoPortals.some(cue => leaderPassesBehindPortal(slot.segment, cue))) {
            closest ??= slot;
            continue;
          }
          // Keep a route to other landmarks. A district prioritizes dots at
          // the same or earlier detail level; a focused crop prioritizes its
          // own words. Keep the first legal slot if none leaves the dots clear.
          const coversLandmark = options.preserveAtlasAnchors && distance !== SHORT_LEADER_DISTANCE
            ? coversUnplacedAnchor(slot.rect, candidate.label.id, false, candidate.lod)
            : candidate.priority && (!viewport.compact || options.compactLandmarkPlacement)
              && coversUnplacedAnchor(slot.rect, candidate.label.id, true);
          if (coversLandmark) {
            closest ??= slot;
            continue;
          }
          occupy(candidate, slot);
          return;
        }
        closest = slot;
        smallestShift = shift;
        closestInReach = inReach;
      }
    }
    if (!preferred && candidate.priority && options.compactLandmarkPlacement === "slide") {
      // Wide bilingual names beside the edge of a photo can fit by sliding
      // their caption along a row or column. Keep a clear route to every
      // entrance and other landmark before settling for a covered dot.
      const tryLandmarkSlot = (x: number, y: number) => {
        const slot = freeSlot(candidate, x, y);
        if (!slot || photoPortals.some(cue => leaderPassesBehindPortal(slot.segment, cue))) return false;
        if (coversUnplacedAnchor(slot.rect, candidate.label.id, true)) {
          closest ??= slot;
          return false;
        }
        occupy(candidate, slot);
        return true;
      };
      for (const gap of COMPACT_LEADER_DISTANCES) {
        for (const side of LANDMARK_SIDES) {
          for (const fraction of LANDMARK_OFFSETS) {
            const rowX = Math.max(left + width / 2, Math.min(right - width / 2, anchorX + width * fraction));
            if (tryLandmarkSlot(rowX, anchorY + side * (height / 2 + gap))) return;
            const columnY = Math.max(top + height / 2, Math.min(bottom - height / 2, anchorY + height * fraction));
            if (tryLandmarkSlot(anchorX + side * (width / 2 + gap), columnY)) return;
          }
        }
      }
    }
    if (preferred && (!closestInReach || smallestShift > MAX_SLOT_SHIFT ** 2)) {
      const freeShiftedSlot = (dx: number, dy: number): Slot | null => {
        const x = preferred.offsetX + dx;
        const y = preferred.offsetY + dy;
        if (previous && (x - previous.offsetX) ** 2 + (y - previous.offsetY) ** 2 > MAX_SLOT_SHIFT ** 2) return null;
        const gapX = Math.max(0, Math.abs(x) - width / 2);
        const gapY = Math.max(0, Math.abs(y) - height / 2);
        if (Math.max(gapX, gapY) <= ANCHOR_CLEARANCE || Math.hypot(gapX, gapY) > MAX_SLOT_SHIFT) return null;
        return freeSlot(candidate, anchorX + x, anchorY + y);
      };
      // Try the direction of the nearest legal slot too. When it lies just
      // beyond the limit, part of the same open space can still be in reach.
      const distanceToClosest = Math.sqrt(smallestShift);
      const directions: readonly Direction[] = closest ? [
        ...LOCAL_SHIFT_DIRECTIONS,
        [
          (closest.segment.x2 - anchorX - preferred.offsetX) / distanceToClosest,
          (closest.segment.y2 - anchorY - preferred.offsetY) / distanceToClosest,
        ],
      ] : LOCAL_SHIFT_DIRECTIONS;
      for (const shift of LOCAL_SHIFT_DISTANCES) {
        for (const [dx, dy] of directions) {
          const slot = freeShiftedSlot(dx * shift, dy * shift);
          if (slot) {
            occupy(candidate, slot);
            return;
          }
        }
      }
      if (closest) {
        // A narrow opening between leaders can fall between the sampled rays.
        // Before accepting a distant slot, fill those gaps around the old pill.
        for (const step of options.returningOffsets ? [16, 8, 4, 1] : [16, 8, 4]) {
          // A one-pixel adjustment around the old pill can fit between two
          // converging leaders. Only refine the immediate neighbourhood.
          const extent = step === 1 ? LEADER_DISTANCES[0] : Math.floor(MAX_SLOT_SHIFT / step) * step;
          const previousStep = step === 1 ? 4 : 2 * step;
          let nearest: Slot | null = null;
          let nearestSquared = MAX_SLOT_SHIFT ** 2;
          for (let dy = -extent; dy <= extent; dy += step) {
            for (let dx = -extent; dx <= extent; dx += step) {
              if (step < 16 && dx % previousStep === 0 && dy % previousStep === 0) continue;
              const squared = dx * dx + dy * dy;
              if (squared >= nearestSquared) continue;
              const slot = freeShiftedSlot(dx, dy);
              if (slot) {
                nearest = slot;
                nearestSquared = squared;
              }
            }
          }
          if (nearest) {
            occupy(candidate, nearest);
            return;
          }
        }
      }
    }
    if (closest) occupy(candidate, closest);
  }

  if (options.compactLandmarkPlacement === "slide" && meaningVisible && !options.selectedLabelId && !reserved) {
    // Reserve the photographed landmarks together before ordinary captions
    // take up the lanes between their objects and the scene entrances.
    const widthRatio = viewport.width / 390;
    for (const candidate of landmarks) {
      const offset = candidate.label.portraitCaptionOffset;
      if (!offset) continue;
      const x = Math.max(left + candidate.width / 2, Math.min(right - candidate.width / 2, candidate.anchorX + offset[0] * widthRatio));
      const y = Math.max(top + candidate.height / 2, Math.min(bottom - candidate.height / 2, candidate.anchorY + offset[1] * widthRatio));
      const slot = freeSlot(candidate, x, y);
      if (slot && !landmarks.some(other => pointInRect(other.anchorX, other.anchorY, slot.rect, ANCHOR_CLEARANCE))
        && !photoPortals.some(cue => leaderPassesBehindPortal(slot.segment, cue))) occupy(candidate, slot);
    }
  }
  if (reserved && options.returningOffsets) {
    // Resolve the returning words in their original collision order. A word
    // may keep its current slot unless that would cover a neighbour's known
    // destination. New detail words get the remaining free space afterwards.
    const byId = new Map(candidates.map(candidate => [candidate.label.id, candidate]));
    for (const [id, offset] of options.returningOffsets) {
      const candidate = byId.get(id);
      if (!candidate || slotCoveringAnchor(candidate.anchorX, candidate.anchorY)) continue;
      const slot = freeSlot(candidate, candidate.anchorX + offset.offsetX, candidate.anchorY + offset.offsetY);
      if (slot) occupy(candidate, slot);
    }
    for (const candidate of candidates) {
      const claim = reserved.get(candidate.label.id);
      const old = retainedOffset(candidate.label.id);
      const dest = options.returningOffsets.get(candidate.label.id);
      if (!claim || !old || !dest || (dest.offsetX === old.offsetX && dest.offsetY === old.offsetY)) continue;
      // Ignore only this word's reservation while checking its current slot.
      // Other words retain their claims, so their new space cannot be filled
      // by this move just before the camera reaches its destination.
      claim.released = true;
      const dx = old.offsetX - dest.offsetX;
      const dy = old.offsetY - dest.offsetY;
      const distance = Math.hypot(dx, dy);
      const remaining = options.remainingReturnTravel;
      const radius = Math.min(distance, remaining ?? distance);
      const x = radius === distance ? old.offsetX : dest.offsetX + dx * radius / distance;
      const y = radius === distance ? old.offsetY : dest.offsetY + dy * radius / distance;
      const tryOffset = (offsetX: number, offsetY: number): Slot | null => {
        if (Math.abs(offsetX) <= candidate.width / 2 + ANCHOR_CLEARANCE
          && Math.abs(offsetY) <= candidate.height / 2 + ANCHOR_CLEARANCE) return null;
        return freeSlot(candidate, candidate.anchorX + offsetX, candidate.anchorY + offsetY);
      };
      let slot = tryOffset(x, y);
      if (!slot && distance > MAX_SLOT_SHIFT && radius > 0) {
        // The direct path can run through another pill or its own object.
        // Move around it while staying within the distance left to the stop.
        for (const step of LOCAL_SHIFT_DISTANCES) {
          for (const [offsetX, offsetY] of LOCAL_SHIFT_DIRECTIONS) {
            const trialX = x + offsetX * step;
            const trialY = y + offsetY * step;
            if (Math.hypot(trialX - dest.offsetX, trialY - dest.offsetY) > radius
              || Math.hypot(trialX - old.offsetX, trialY - old.offsetY) > MAX_SLOT_SHIFT) continue;
            slot = tryOffset(trialX, trialY);
            if (slot) break;
          }
          if (slot) break;
        }
        if (!slot && distance - radius <= MAX_SLOT_SHIFT) {
          // A narrow route around the dot can lie between the sampled rays.
          // Check where the return circle meets the edges of the area the
          // pill must leave clear around its own anchor.
          let bestMove = MAX_SLOT_SHIFT ** 2;
          const tryEdge = (edgeX: number, edgeY: number) => {
            const move = (edgeX - old.offsetX) ** 2 + (edgeY - old.offsetY) ** 2;
            if (move > bestMove) return;
            const edgeSlot = tryOffset(edgeX, edgeY);
            if (edgeSlot) {
              bestMove = move;
              slot = edgeSlot;
            }
          };
          for (const side of [-1, 1]) {
            // Keep the pill half a CSS pixel beyond the excluded edge.
            const edgeY = side * (candidate.height / 2 + ANCHOR_CLEARANCE + 0.5);
            const spanX = radius ** 2 - (edgeY - dest.offsetY) ** 2;
            if (spanX >= 0) {
              const dx = Math.sqrt(spanX);
              tryEdge(dest.offsetX - dx, edgeY);
              tryEdge(dest.offsetX + dx, edgeY);
            }
            const edgeX = side * (candidate.width / 2 + ANCHOR_CLEARANCE + 0.5);
            const spanY = radius ** 2 - (edgeX - dest.offsetX) ** 2;
            if (spanY >= 0) {
              const dy = Math.sqrt(spanY);
              tryEdge(edgeX, dest.offsetY - dy);
              tryEdge(edgeX, dest.offsetY + dy);
            }
          }
        }
      }
      if (slot) occupy(candidate, slot);
      else claim.released = false;
    }
  }
  if (preferredOffsets?.size) {
    for (const candidate of candidates) {
      if (placed.has(candidate.label.id)) continue;
      const previous = retainedOffset(candidate.label.id);
      if (previous && (candidate.priority || !slotCoveringAnchor(candidate.anchorX, candidate.anchorY))) {
        const slot = freeSlot(candidate, candidate.anchorX + previous.offsetX, candidate.anchorY + previous.offsetY);
        if (slot) {
          occupy(candidate, slot);
          continue;
        }
      }
      if (candidate.selected || (shrinkingOverview && candidate.lod <= 1)) placeInFreeSlot(candidate);
    }
  }
  for (const candidate of candidates) {
    if (!placed.has(candidate.label.id)) placeInFreeSlot(candidate);
  }

  // A returning word can flip across its object because one neighbouring pill
  // took its old place. Once every word has a slot, try a small move of that
  // neighbour. Both pills and their leaders must still clear the whole frame.
  if (reserved && preferredOffsets && options.returningOffsets) {
    const remaining = options.remainingReturnTravel ?? Infinity;
    const clearNeighbor = (
      otherSlot: IndexedSlot, candidate: Candidate, x: number, y: number, rememberOriginal = true,
    ): Slot | null => {
      const neighbor = otherSlot.candidate;
      const otherId = neighbor.label.id;
      const prior = preferredOffsets.get(otherId);
      if (!prior || neighbor.selected) return null;
      otherSlot.released = true;
      const restored = freeSlot(candidate, x, y);
      // The neighbour's dot stays on the photograph even if its caption moves.
      if (restored && !pointInRect(neighbor.anchorX, neighbor.anchorY, restored.rect, ANCHOR_CLEARANCE)
        && (rememberOriginal || !coversUnplacedAnchor(restored.rect, candidate.label.id, false, candidate.lod))) {
        const dest = options.returningOffsets?.get(otherId);
        // When a detail enters the view, move its neighbour toward the
        // fitted slot so the next frame can keep both captions readable.
        const preferHome = !rememberOriginal && dest !== undefined;
        let best: Slot | null = null;
        let closestToHome = Infinity;
        for (const step of COMPACT_LEADER_DISTANCES) {
          for (const dir of DIRECTIONS) {
            const nx = otherSlot.segment.x2 + dir.x * step;
            const ny = otherSlot.segment.y2 + dir.y * step;
            const ox = nx - neighbor.anchorX;
            const oy = ny - neighbor.anchorY;
            const fromHome = dest ? Math.hypot(ox - dest.offsetX, oy - dest.offsetY) : 0;
            if ((Math.abs(ox) <= neighbor.width / 2 + ANCHOR_CLEARANCE
              && Math.abs(oy) <= neighbor.height / 2 + ANCHOR_CLEARANCE)
              || Math.hypot(ox - prior.offsetX, oy - prior.offsetY) > MAX_SLOT_SHIFT
              || fromHome > remaining || (preferHome && fromHome >= closestToHome)) continue;
            const slot = freeSlot(neighbor, nx, ny);
            if (slot && !conflictsWithSlot(slot.rect, slot.segment, restored)
              && (rememberOriginal || !coversUnplacedAnchor(slot.rect, otherId, false, candidate.lod))) {
              best = slot;
              if (!preferHome) break;
              closestToHome = fromHome;
            }
          }
          if (best && !preferHome) break;
        }
        if (best) {
          const original = placed.get(otherId)!;
          occupy(neighbor, best, rememberOriginal ? original.layoutOffset ?? original : undefined);
          return restored;
        }
      }
      otherSlot.released = false;
      return null;
    };
    for (const candidate of candidates) {
      const id = candidate.label.id;
      const current = placed.get(id);
      const old = preferredOffsets.get(id);
      const home = options.returningOffsets.get(id);
      if (!current || !old) continue;
      const dx = current.offsetX - old.offsetX;
      const dy = current.offsetY - old.offsetY;
      if (dx === 0 && dy === 0) continue;
      const distance = Math.hypot(dx, dy);
      const ownSlot = reserved.get(id)!;
      if (!home || distance <= MAX_SLOT_SHIFT) {
        if (old.layoutOffset && (!home || Math.hypot(old.offsetX - home.offsetX, old.offsetY - home.offsetY) <= remaining)) {
          ownSlot.released = true;
          const retained = freeSlot(candidate, candidate.anchorX + old.offsetX, candidate.anchorY + old.offsetY);
          if (retained) occupy(candidate, retained, current.layoutOffset ?? current);
          else ownSlot.released = false;
        }
        continue;
      }
      ownSlot.released = true;
      const tryReturnSlot = (ox: number, oy: number): Slot | null => {
        if ((ox - old.offsetX) ** 2 + (oy - old.offsetY) ** 2 > MAX_SLOT_SHIFT ** 2
          || Math.hypot(ox - home.offsetX, oy - home.offsetY) > remaining
          || (Math.abs(ox) <= candidate.width / 2 + ANCHOR_CLEARANCE
            && Math.abs(oy) <= candidate.height / 2 + ANCHOR_CLEARANCE)) return null;
        const x = candidate.anchorX + ox;
        const y = candidate.anchorY + oy;
        blockingSlot = undefined;
        const nearby = freeSlot(candidate, x, y);
        if (!nearby && blockingSlot) return clearNeighbor(blockingSlot, candidate, x, y);
        return nearby;
      };
      let slot: Slot | null = null;
      const row = candidate.height + pillGap;
      for (const step of RETURN_APPROACH_DISTANCES) {
        for (const side of [0, -row / 2, row / 2, -row, row, -2 * row, 2 * row]) {
          const ox = old.offsetX + (dx * step - dy * side) / distance;
          const oy = old.offsetY + (dy * step + dx * side) / distance;
          slot = tryReturnSlot(ox, oy);
          if (slot) break;
        }
        if (slot) break;
      }
      if (!slot) {
        // Between the edge and a neighbour the only open row can be flush
        // with the viewport, between the sampled paths towards the new slot.
        for (const edgeY of [top + candidate.height / 2, bottom - candidate.height / 2]) {
          slot = tryReturnSlot(old.offsetX, edgeY - candidate.anchorY);
          if (slot) break;
        }
      }
      if (slot) occupy(candidate, slot, current.layoutOffset ?? current);
      else ownSlot.released = false;
    }

    // A returning caption can cover a detail that is still readable at this
    // scale. Try clearing just that caption after every ordinary slot is taken.
    if (remaining > MAX_SLOT_SHIFT) {
      for (const candidate of candidates) {
        const { label, anchorX, anchorY } = candidate;
        if (!label.sourceVisualRegion || placed.has(label.id) || options.returningOffsets.has(label.id)) continue;
        const covering = slotCoveringAnchor(anchorX, anchorY);
        if (!covering || covering.candidate.lod !== candidate.lod
          || covering.candidate.label.sourceVisualRegion !== label.sourceVisualRegion
          || sceneLabelRevealOpacity(label, camera.scale) < LABEL_ENCOUNTER_OPACITY) continue;

        // Present a corner of the new caption to its dot, leaving the
        // original dot uncovered. Keep this pair's actual painted offsets
        // for the next frame so the neighbour doesn't immediately move back.
        const old = preferredOffsets.get(label.id);
        const tryOffset = (dx: number, dy: number): Slot | null => {
          if (old && Math.hypot(dx - old.offsetX, dy - old.offsetY) > MAX_SLOT_SHIFT) return null;
          return clearNeighbor(covering, candidate, anchorX + dx, anchorY + dy, false);
        };
        let recovered: Slot | null = null;
        for (const sideX of [-1, 1]) {
          for (const sideY of [1, -1]) {
            const dx = sideX * (candidate.width / 2 + ANCHOR_CLEARANCE + 1);
            const dy = sideY * (candidate.height / 2 + ANCHOR_CLEARANCE + 1);
            recovered = tryOffset(dx, dy);
            if (recovered) break;
          }
          if (recovered) break;
        }
        // At the viewport edge, a longer leader can leave room for both captions.
        if (!recovered) {
          for (const distance of LEADER_DISTANCES) {
            for (const { x, y } of DIRECTIONS) {
              const reach = distance + (candidate.width * Math.abs(x) + candidate.height * Math.abs(y)) / 2;
              recovered = tryOffset(x * reach, y * reach);
              if (recovered) break;
            }
            if (recovered) break;
          }
        }
        if (recovered) occupy(candidate, recovered);
      }
    }
  }

  if (options.allowShortLeaderFallback && !viewport.compact) {
    // A folded title can push a caption into its neighbour's usual slot.
    // Fill remaining gaps without moving any caption already on the photo.
    for (const candidate of candidates) {
      if (placed.has(candidate.label.id) || slotCoveringAnchor(candidate.anchorX, candidate.anchorY)) continue;
      for (const side of [1, -1]) {
        const y = candidate.anchorY + side * (candidate.height / 2 + SHORT_LEADER_DISTANCE);
        for (const fraction of [0, -0.125, 0.125, -0.25, 0.25, -0.5, 0.5]) {
          const x = candidate.anchorX + candidate.width * fraction;
          const slot = freeSlot(candidate, x, y, true);
          if (slot) {
            occupy(candidate, slot);
            break;
          }
        }
        if (placed.has(candidate.label.id)) break;
      }
    }
  }
  return labels.map((label) => placed.get(label.id) ?? {
    id: label.id,
    lod: Math.min(4, Math.max(0, Math.round(label.minLevel ?? 0))) as SceneLabelLayoutItem["lod"],
    opacity: 0,
    interactive: false,
    adaptive: false,
    width: 0,
    height: 0,
    screenX: Number.NaN,
    screenY: Number.NaN,
    offsetX: 0,
    offsetY: 0,
    placementOrder: Number.POSITIVE_INFINITY,
  });
}
