import type { Label, Scene, SceneLabelCamera } from "../domain";
import type { LabelSemanticStyle } from "../domain/labelSemanticStyle";
import { LABEL_BODY_HEIGHT, LABEL_FONT_SIZE, LABEL_LINE_WIDTH, LABEL_ROW_HEIGHT } from "../domain/labelPlacement";

/**
 * Canvas painter for scene word callouts.
 *
 * DOM pills restyle hundreds of nodes whenever the camera moves, which made
 * the scene renderer the bottleneck. This painter draws the same placement
 * result in one bitmap per frame. The DOM buttons stay as the accessible,
 * focusable mirror and never move.
 */
export interface PaintedLabel {
  readonly id: string;
  readonly label: Label;
  readonly word: string;
  readonly translation: string;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly centerX: number;
  readonly centerY: number;
  readonly width: number;
  readonly height: number;
  readonly opacity: number;
  readonly interactive: boolean;
}

export interface LabelPaintState {
  readonly labels: readonly PaintedLabel[];
  readonly width: number;
  readonly height: number;
  readonly compact: boolean;
  readonly meaningVisible: boolean;
  readonly focusedId: string | null;
  readonly hoveredId: string | null;
  readonly selectedId?: string | null;
}

interface Palette {
  readonly surface: string;
  readonly border: string;
  readonly dot: string;
}

const DEFAULT_PALETTE: Palette = {
  surface: "#f6f3ed",
  border: "#d2c9ba",
  dot: "#7d7567",
};

// The lightest point on a photo needs no extra treatment; over black, even
// the darkest surface still gives both text colors more than 4.5:1 contrast.
const PILL_SURFACE_ALPHA = 0.63;
const PILL_SURFACE_ALPHA_ACTIVE = 0.94;
const WORD_INK = "#17251f";
const MEANING_INK = "#202d29";
const ACTIVE_ACCENT = "#994419";
const HIT_PADDING = 2;
const MIN_TOUCH_TARGET = 28;
const ANCHOR_RADIUS = 4;
const ANCHOR_OUTER_RADIUS = ANCHOR_RADIUS + 1;
const TEXT_INSET = 5;
const TEXT_GAP = 5;
/** Room around a pill for the focus ring; sprites are sized to it once. */
const SPRITE_PAD = 4;
const SPRITE_CACHE_LIMIT = 500;

type PillContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type PillSprite = HTMLCanvasElement | ImageBitmap;
const fontCache = new WeakMap<HTMLCanvasElement, string>();
const spriteCache = new Map<string, PillSprite>();
let canTransferSprites = typeof OffscreenCanvas !== "undefined"
  && typeof HTMLCanvasElement !== "undefined"
  && typeof HTMLCanvasElement.prototype.transferControlToOffscreen === "function"
  && typeof OffscreenCanvas.prototype.transferToImageBitmap === "function";

export function releaseLabelCanvas(canvas: HTMLCanvasElement): void {
  if (canvas.width) canvas.width = 0;
}

export function clearLabelCanvas(canvas: HTMLCanvasElement): void {
  if (canvas.hidden) return;
  const context = canvas.getContext("2d");
  if (context) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
  }
  canvas.hidden = true;
}

function labelCornerRadius(height: number): number {
  // Keep the first and last lines on the tinted surface of a multiline label.
  return height > LABEL_BODY_HEIGHT ? TEXT_INSET : height / 2;
}

function pillSpriteOrigin(center: number, size: number, dpr: number): number {
  return Math.round((center - size / 2 - SPRITE_PAD) * dpr) / dpr;
}

interface SharedPhotoPoints {
  readonly byId: ReadonlyMap<string, readonly Label[]>;
  readonly representatives: readonly Label[];
}
const sharedPointsByScene = new WeakMap<Scene, SharedPhotoPoints | null>();

// An independent object needs only its authored label. Keep lists for shared points alone.
export function sharedPhotoPoints(scene: Scene): SharedPhotoPoints | null {
  if (scene.id === "world-map") return null;
  const cached = sharedPointsByScene.get(scene);
  if (cached !== undefined) return cached;
  const firstAtPoint = new Map<string, Label>();
  let shared: Map<string, Label[]> | null = null;
  for (const label of scene.labels) {
    const key = `${label.x},${label.y}`;
    const first = firstAtPoint.get(key);
    if (!first) {
      firstAtPoint.set(key, label);
      continue;
    }
    shared ??= new Map();
    let group = shared.get(first.id);
    if (!group) {
      group = [first];
      shared.set(first.id, group);
    }
    group.push(label);
    shared.set(label.id, group);
  }
  const points = shared && { byId: shared, representatives: [...firstAtPoint.values()] };
  sharedPointsByScene.set(scene, points);
  return points;
}

function paintedTargetAt(
  labels: readonly PaintedLabel[],
  x: number,
  y: number,
  pointerType = "mouse",
  preferredAnchorId?: string | null,
): { item: PaintedLabel; part: "pill" | "dot"; onInk: boolean } | null {
  let nearest: PaintedLabel | null = null;
  let nearestDistance = Infinity;
  let nearestAnchor: PaintedLabel | null = null;
  let anchorDistanceSquared = Infinity;
  const anchorHitRadius = pointerType === "touch" ? MIN_TOUCH_TARGET / 2 : ANCHOR_OUTER_RADIUS + HIT_PADDING;
  const dpr = Math.max(1, globalThis.devicePixelRatio || 1);
  for (let index = labels.length - 1; index >= 0; index -= 1) {
    const item = labels[index];
    if (!item.interactive || item.opacity < 0.52) continue;
    const offsetX = Math.abs(x - item.centerX);
    const offsetY = Math.abs(y - item.centerY);
    const halfHeight = item.height / 2;
    const dx = Math.max(0, offsetX - item.width / 2);
    const dy = Math.max(0, offsetY - halfHeight);
    // The sprite snaps to a device pixel and its border straddles the fill.
    if (dx <= 1 && dy <= 1) {
      const radius = labelCornerRadius(item.height);
      const left = pillSpriteOrigin(item.centerX, item.width, dpr) + SPRITE_PAD;
      const top = pillSpriteOrigin(item.centerY, item.height, dpr) + SPRITE_PAD;
      const capX = Math.max(0, left + radius - x, x - (left + item.width - radius));
      const capY = Math.max(0, top + radius - y, y - (top + item.height - radius));
      if (capX * capX + capY * capY <= (radius + 0.5) ** 2) return { item, part: "pill", onInk: true };
    }
    const anchorDx = x - item.anchorX;
    const anchorDy = y - item.anchorY;
    const distanceToAnchor = anchorDx * anchorDx + anchorDy * anchorDy;
    if (distanceToAnchor <= anchorHitRadius * anchorHitRadius && (
      distanceToAnchor < anchorDistanceSquared
      || (distanceToAnchor === anchorDistanceSquared && item.id === preferredAnchorId)
    )) {
      nearestAnchor = item;
      anchorDistanceSquared = distanceToAnchor;
    }
    const paddingX = pointerType === "touch" ? Math.max(HIT_PADDING, (MIN_TOUCH_TARGET - item.width) / 2) : HIT_PADDING;
    const paddingY = pointerType === "touch" ? Math.max(HIT_PADDING, (MIN_TOUCH_TARGET - item.height) / 2) : HIT_PADDING;
    const distance = dx * dx + dy * dy;
    if (dx <= paddingX && dy <= paddingY && distance < nearestDistance) {
      nearest = item;
      nearestDistance = distance;
    }
  }
  // A visible dot wins over invisible padding. A visible pill, painted above
  // the dots, already won inside the loop. Keep the existing pill touch area.
  if (nearestAnchor && anchorDistanceSquared <= ANCHOR_OUTER_RADIUS * ANCHOR_OUTER_RADIUS) {
    return { item: nearestAnchor, part: "dot", onInk: true };
  }
  if (nearest) return { item: nearest, part: "pill", onInk: false };
  return nearestAnchor ? { item: nearestAnchor, part: "dot", onInk: false } : null;
}

export function hitPaintedLabel(
  labels: readonly PaintedLabel[], x: number, y: number, pointerType = "mouse",
  preferredAnchorId?: string | null, includePadding = true,
): PaintedLabel | null {
  const target = paintedTargetAt(labels, x, y, pointerType, preferredAnchorId);
  return target && (target.onInk || includePadding) ? target.item : null;
}

interface SceneWordHit {
  readonly label: Label;
  readonly choices?: readonly Label[];
}

export function sceneWordAtPoint(
  scene: Scene, camera: SceneLabelCamera, state: LabelPaintState, x: number, y: number,
  pointerType: string, preferredAnchorId: string | null,
): SceneWordHit | null {
  const target = paintedTargetAt(state.labels, x, y, pointerType, preferredAnchorId);
  if (scene.id === "world-map") return target ? { label: target.item.label } : null;
  if (target?.onInk && target.part === "pill") return { label: target.item.label };
  const shared = sharedPhotoPoints(scene);
  // At overview scale, the edge of another dot can also cover this photo point.
  // Keep a painted dot's hit unless an unseen point in that cluster is strictly closer.
  const paintedDistance = target?.onInk
    ? (target.item.anchorX - x) ** 2 + (target.item.anchorY - y) ** 2 : Infinity;
  if (!target?.onInk || (shared && paintedDistance > 0)) {
    const point = unpaintedPhotoAnchor(scene, camera, state, x, y, shared, paintedDistance);
    if (point) return point;
  }
  if (!target) return null;
  return { label: target.item.label, choices: target.part === "dot" ? shared?.byId.get(target.item.id) : undefined };
}

function unpaintedPhotoAnchor(
  scene: Scene, camera: SceneLabelCamera, viewport: LabelPaintState, x: number, y: number,
  shared: SharedPhotoPoints | null, paintedDistance: number,
): SceneWordHit | null {
  const scale = camera.fit * camera.scale;
  const left = Math.max(0, camera.x), right = Math.min(viewport.width, camera.x + scene.width * scale);
  const top = Math.max(0, camera.y), bottom = Math.min(viewport.height, camera.y + scene.height * scale);
  if (x < left || x >= right || y < top || y >= bottom) return null;
  let closest: Label | null = null;
  let bestDistance = Infinity;
  let candidates = 0;
  let nearSharedPoint = false;
  for (const label of shared?.representatives ?? scene.labels) {
    const ax = camera.x + label.x * scale, ay = camera.y + label.y * scale;
    if (ax < left || ax >= right || ay < top || ay >= bottom) continue;
    const distance = (ax - x) ** 2 + (ay - y) ** 2;
    if (distance > ANCHOR_OUTER_RADIUS ** 2) continue;
    const group = shared?.byId.get(label.id);
    if (group) {
      nearSharedPoint = true;
    } else if ((label.minScale !== undefined && camera.scale < label.minScale)
      || (label.maxScale !== undefined && camera.scale > label.maxScale)) continue;
    candidates++;
    // Two independent unseen objects have no unambiguous fallback on this photograph.
    if (!shared && candidates > 1) return null;
    if (distance < bestDistance) {
      bestDistance = distance;
      closest = label;
    } else if (distance === bestDistance) {
      closest = null;
    }
  }
  if (!closest || bestDistance >= paintedDistance) return null;
  const label = closest;
  const choices = shared?.byId.get(label.id);
  if (choices) return { label, choices };
  // Preserve the existing unique-point fallback for uncrowded, unpainted single words.
  if ((nearSharedPoint || (candidates === 1 && paintedDistance === Infinity))
    && !viewport.labels.some(item => item.id === label.id)) {
    return { label };
  }
  return null;
}

const paletteCache = new WeakMap<object, Palette>();

function paletteFor(style: LabelSemanticStyle | undefined): Palette {
  const variables = style?.cssVariables;
  if (!variables) return DEFAULT_PALETTE;
  const cached = paletteCache.get(variables);
  if (cached) return cached;
  const palette: Palette = {
    surface: variables["--label-semantic-surface"],
    border: variables["--label-semantic-border"],
    dot: variables["--label-semantic-dot"],
  };
  paletteCache.set(variables, palette);
  return palette;
}

function fontFor(canvas: HTMLCanvasElement): string {
  const cached = fontCache.get(canvas);
  if (cached) return cached;
  const family = getComputedStyle(canvas).fontFamily || "system-ui, sans-serif";
  const font = `600 ${LABEL_FONT_SIZE}px ${family}`;
  fontCache.set(canvas, font);
  return font;
}

interface LabelTextRun {
  text: string;
  x: number;
  row: number;
  translation: boolean;
}

function wrapLabelText(text: string, widthOf: (text: string) => number): string[] {
  if (widthOf(text) <= LABEL_LINE_WIDTH) return [text];
  const lines: string[] = [];
  let line = "";
  for (const token of text.match(/\s*\p{Script=Han}|\s*[^\s\p{Script=Han}]+/gu) ?? []) {
    if (line && widthOf(line + token) > LABEL_LINE_WIDTH) {
      lines.push(line);
      line = "";
    }
    const next = line ? token : token.trimStart();
    if (widthOf(next) <= LABEL_LINE_WIDTH) {
      line += next;
    } else {
      for (const char of next) {
        if (line && widthOf(line + char) > LABEL_LINE_WIDTH) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

function createLabelTypography(font: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const meter = canvas.getContext("2d");
  if (!meter) return null;
  meter.font = font;
  const widthOf = (text: string) => meter.measureText(text).width;
  function plan(label: Label, bilingual: boolean, stacked: boolean) {
    const runs: LabelTextRun[] = [];
    const englishWidth = widthOf(label.word);
    const translation = bilingual ? label.translation : "";
    const inlineWidth = englishWidth + (translation ? TEXT_GAP + widthOf(translation) : 0);
    let width: number;
    let rows = 1;
    if (!stacked && inlineWidth <= LABEL_LINE_WIDTH) {
      width = Math.max(24, Math.ceil(inlineWidth) + 2 * (TEXT_INSET + 1));
      runs.push({ text: label.word, x: TEXT_INSET, row: 0, translation: false });
      if (translation) runs.push({ text: translation, x: TEXT_INSET + englishWidth + TEXT_GAP, row: 0, translation: true });
    } else {
      const english = wrapLabelText(label.word, widthOf);
      const meanings = translation ? wrapLabelText(translation, widthOf) : [];
      for (const [row, text] of [...english, ...meanings].entries()) {
        runs.push({ text, x: TEXT_INSET, row, translation: row >= english.length });
      }
      rows = runs.length;
      width = Math.ceil(Math.max(...runs.map(run => widthOf(run.text)))) + 2 * (TEXT_INSET + 1);
    }
    const extraHeight = (rows - 1) * LABEL_ROW_HEIGHT;
    return {
      rows,
      runs,
      size: { width, height: LABEL_BODY_HEIGHT + extraHeight },
    };
  }
  const englishPlans = new WeakMap<Label, ReturnType<typeof plan>>();
  const bilingualPlans = new WeakMap<Label, ReturnType<typeof plan>>();
  const stackedPlans = new WeakMap<Label, ReturnType<typeof plan>>();
  function textLayout(label: Label, bilingual: boolean, compact: boolean) {
    const stacked = Boolean(compact && bilingual && label.translation && label.stackCompactTranslation);
    const cache = stacked ? stackedPlans : bilingual ? bilingualPlans : englishPlans;
    let layout = cache.get(label);
    if (!layout) {
      layout = plan(label, bilingual, stacked);
      cache.set(label, layout);
    }
    return layout;
  }
  return {
    textLayout,
    size(label: Label, bilingual: boolean, compact: boolean) {
      const layout = textLayout(label, bilingual, compact);
      return layout.size;
    },
  };
}

const typographyByFont = new Map<string, ReturnType<typeof createLabelTypography>>();
function typographyFor(font: string) {
  if (!typographyByFont.has(font)) typographyByFont.set(font, createLabelTypography(font));
  return typographyByFont.get(font);
}

export function canvasLabelSizer(canvas: HTMLCanvasElement | null) {
  return canvas ? typographyFor(fontFor(canvas))?.size : undefined;
}

function traceRoundRect(
  context: PillContext,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function createPillCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * A pill's fill, border, focus ring and text are rasterized once per content
 * and size. Each frame then composites the sprite at the live position and
 * fade opacity, so stroked text is never re-rendered while the camera moves.
 */
function pillSprite(
  item: PaintedLabel,
  meaningVisible: boolean,
  compact: boolean,
  active: boolean,
  palette: Palette,
  font: string,
  dpr: number,
): PillSprite {
  const key = [
    dpr,
    font,
    meaningVisible ? 1 : 0,
    active ? 1 : 0,
    palette.surface,
    palette.border,
    compact && item.label.stackCompactTranslation ? 1 : 0,
    item.width,
    item.height,
    item.word,
    meaningVisible ? item.translation : "",
  ].join("|");
  const cached = spriteCache.get(key);
  if (cached) return cached;
  if (spriteCache.size >= SPRITE_CACHE_LIMIT) {
    for (const sprite of spriteCache.values()) {
      if ("close" in sprite) sprite.close();
    }
    spriteCache.clear();
  }
  const width = Math.ceil((item.width + SPRITE_PAD * 2) * dpr);
  const height = Math.ceil((item.height + SPRITE_PAD * 2) * dpr);
  let canvas = createPillCanvas(width, height);
  if (canTransferSprites) {
    try {
      // Transfer a DOM canvas so its text uses the same language and fallback
      // fonts as the canvas that measured the label, including Chinese glyphs.
      const surface = canvas.transferControlToOffscreen();
      const context = surface.getContext("2d");
      if (context) {
        drawPill(context, item, meaningVisible, compact, active, palette, font, dpr);
        const sprite = surface.transferToImageBitmap();
        spriteCache.set(key, sprite);
        return sprite;
      }
    } catch (error) {
      if (!(error instanceof DOMException)
        || (error.name !== "InvalidStateError" && error.name !== "NotSupportedError")) throw error;
    }
    // Some browsers expose OffscreenCanvas without a usable 2D bitmap path.
    canTransferSprites = false;
    canvas = createPillCanvas(width, height);
  }
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  drawPill(context, item, meaningVisible, compact, active, palette, font, dpr);
  spriteCache.set(key, canvas);
  return canvas;
}

function drawPill(
  context: PillContext, item: PaintedLabel, meaningVisible: boolean, compact: boolean, active: boolean,
  palette: Palette, font: string, dpr: number,
): void {
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.translate(SPRITE_PAD, SPRITE_PAD);
  context.lineJoin = "round";
  context.lineCap = "round";
  context.font = font;
  context.textBaseline = "middle";
  context.textAlign = "left";
  const radius = labelCornerRadius(item.height);
  traceRoundRect(context, 0, 0, item.width, item.height, radius);
  context.globalAlpha = active ? PILL_SURFACE_ALPHA_ACTIVE : PILL_SURFACE_ALPHA;
  context.fillStyle = palette.surface;
  context.fill();
  context.globalAlpha = 0.5;
  context.lineWidth = 1;
  context.strokeStyle = palette.border;
  context.stroke();
  if (active) {
    traceRoundRect(context, -2, -2, item.width + 4, item.height + 4, radius + 2);
    context.globalAlpha = 0.95;
    context.lineWidth = 1.5;
    context.strokeStyle = ACTIVE_ACCENT;
    context.stroke();
  }
  context.globalAlpha = 1;
  const layout = typographyFor(font)?.textLayout(item.label, meaningVisible, compact);
  if (!layout) return;
  const firstY = (item.height - (layout.rows - 1) * LABEL_ROW_HEIGHT) / 2 + 0.5;
  context.lineWidth = 2;
  context.strokeStyle = "#ffffff";
  for (const run of layout.runs) {
    const y = firstY + run.row * LABEL_ROW_HEIGHT;
    context.strokeText(run.text, run.x, y);
    context.fillStyle = run.translation ? MEANING_INK : WORD_INK;
    context.fillText(run.text, run.x, y);
  }
}

function addLeader(context: CanvasRenderingContext2D, item: PaintedLabel): void {
  const dx = item.anchorX - item.centerX, dy = item.anchorY - item.centerY;
  const extent = Math.max(Math.abs(dx) / (item.width / 2), Math.abs(dy) / (item.height / 2));
  if (extent <= 1) return;
  // Stop at the label's edge. A line drawn all the way to the center shows
  // through the translucent backing and cuts across the word.
  context.moveTo(item.anchorX, item.anchorY);
  context.lineTo(item.centerX + dx / extent, item.centerY + dy / extent);
}

function paintLeaders(context: CanvasRenderingContext2D, items: readonly PaintedLabel[]): void {
  if (!items.length) return;
  context.beginPath();
  for (const item of items) addLeader(context, item);
  context.strokeStyle = "rgba(70, 48, 18, 0.34)";
  context.lineWidth = 3;
  context.stroke();
  context.strokeStyle = "rgba(236, 172, 80, 0.96)";
  context.lineWidth = 1.6;
  context.stroke();
  context.strokeStyle = "rgba(255, 246, 214, 0.9)";
  context.lineWidth = 0.5;
  context.stroke();
}

function paintAnchors(
  context: CanvasRenderingContext2D,
  items: readonly PaintedLabel[],
  styles: ReadonlyMap<string, LabelSemanticStyle>,
): void {
  const byColor = new Map<string, PaintedLabel[]>();
  for (const item of items) {
    const color = paletteFor(styles.get(item.id)).dot;
    const group = byColor.get(color);
    if (group) group.push(item);
    else byColor.set(color, [item]);
  }
  context.lineWidth = 2;
  context.strokeStyle = "rgba(255, 252, 241, 0.96)";
  for (const [color, group] of byColor) {
    context.beginPath();
    for (const item of group) {
      context.moveTo(item.anchorX + ANCHOR_RADIUS, item.anchorY);
      context.arc(item.anchorX, item.anchorY, ANCHOR_RADIUS, 0, Math.PI * 2);
    }
    context.fillStyle = color;
    context.fill();
    context.stroke();
  }
}

export function paintLabelCanvas(
  canvas: HTMLCanvasElement | null,
  state: LabelPaintState | null,
  styles: ReadonlyMap<string, LabelSemanticStyle>,
): void {
  if (!canvas) return;
  if (!state || !state.labels.some((item) => item.opacity > 0.025)) {
    clearLabelCanvas(canvas);
    return;
  }
  // Draw on the visible canvas in the same frame as the photo transform.
  // A transferred canvas can publish its bitmap a frame later during zoom.
  const context = canvas.getContext("2d");
  if (!context) return;
  if (canvas.hidden) canvas.hidden = false;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const pixelWidth = Math.round(state.width * dpr);
  const pixelHeight = Math.round(state.height * dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  } else {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, pixelWidth, pixelHeight);
  }
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.lineJoin = "round";
  context.lineCap = "round";
  const font = fontFor(canvas);

  // Leaders and anchors first, so every pill sits above every callout line.
  // Ordinary camera frames contain only opaque, placed words. Draw their
  // existing array directly; only a mixed frame needs a separate solid batch.
  let solid = state.labels;
  if (state.labels.some(item => item.opacity < 0.98)) {
    solid = state.labels.filter(item => item.opacity >= 0.98);
    for (const item of state.labels) {
      if (item.opacity <= 0.025 || item.opacity >= 0.98) continue;
      context.globalAlpha = item.opacity;
      paintLeaders(context, [item]);
      paintAnchors(context, [item], styles);
    }
  }
  context.globalAlpha = 1;
  paintLeaders(context, solid);
  paintAnchors(context, solid, styles);

  const activeId = state.hoveredId ?? state.focusedId ?? state.selectedId;
  if (activeId) {
    const active = state.labels.find(item => item.id === activeId && item.interactive);
    if (active) {
      context.beginPath();
      addLeader(context, active);
      context.strokeStyle = ACTIVE_ACCENT;
      context.lineWidth = 2;
      context.stroke();
      // A hollow ring marks the photographed part without covering more of it.
      context.beginPath();
      context.arc(active.anchorX, active.anchorY, ANCHOR_RADIUS + 2, 0, 2 * Math.PI);
      context.strokeStyle = "#fff";
      context.lineWidth = 3;
      context.stroke();
      context.strokeStyle = ACTIVE_ACCENT;
      context.lineWidth = 1.5;
      context.stroke();
    }
  }

  let spriteOpacity = 1;
  for (const item of state.labels) {
    if (item.opacity <= 0.025) continue;
    const palette = paletteFor(styles.get(item.id));
    const active = item.id === activeId || item.id === state.focusedId;
    const sprite = pillSprite(item, state.meaningVisible, state.compact, active, palette, font, dpr);
    // Snap to device pixels so the pre-rasterized text stays crisp.
    const drawX = pillSpriteOrigin(item.centerX, item.width, dpr);
    const drawY = pillSpriteOrigin(item.centerY, item.height, dpr);
    if (item.opacity !== spriteOpacity) {
      spriteOpacity = item.opacity;
      context.globalAlpha = spriteOpacity;
    }
    // Draw at the sprite's own device-pixel size so every blit is 1:1 and
    // never resampled.
    context.drawImage(sprite, drawX, drawY, sprite.width / dpr, sprite.height / dpr);
  }
  if (spriteOpacity !== 1) context.globalAlpha = 1;
}
