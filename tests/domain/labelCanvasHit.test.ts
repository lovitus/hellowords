import assert from "node:assert/strict";
import test from "node:test";
import type { Label, Scene } from "../../app/domain";
import { hitPaintedLabel, sceneWordAtPoint, type PaintedLabel } from "../../app/lib/label-canvas";

test("painted object dots and word pills select the visible target in crowded views", () => {
  const microphone: PaintedLabel = {
    id: "microphone",
    word: "microphone",
    translation: "麦克风",
    label: { id: "microphone", word: "microphone", translation: "麦克风", x: 20, y: 20, priority: 1 },
    anchorX: 20, anchorY: 20, centerX: 80, centerY: 80, width: 40, height: 18,
    opacity: 1, interactive: true,
  };
  const cable: PaintedLabel = {
    ...microphone,
    id: "cable", word: "cable", translation: "电缆",
    label: { id: "cable", word: "cable", translation: "电缆", x: 32, y: 20, priority: 2 },
    anchorX: 32, centerX: 40, centerY: 20, width: 28, height: 14,
  };
  const both = [microphone, cable];
  for (const [reason, labels, x, y, pointer, expected] of [
    ["clicking the visible microphone dot", both, 20, 20, "mouse", microphone],
    ["touching its rim through the cable pill's padding", both, 24, 20, "touch", microphone],
    ["an actual pill covering another dot", [microphone, { ...cable, centerX: 20 }], 20, 20, "mouse", cable],
    ["a microphone dot visible through the cable pill's clear rounded corner", [microphone, { ...cable, centerX: 33.5, centerY: 26.5 }], 20, 20, "mouse", microphone],
    ["an off-center tap lands on the nearer of two dots", [{ ...cable, centerX: 120 }, microphone], 27, 30, "touch", cable],
    ["a fingertip near the isolated microphone", [microphone], 20, 33, "touch", microphone],
    ["a mouse at the same empty spot", [microphone], 20, 33, "mouse", null],
    ["a tap outside the touch radius", [microphone], 20, 35, "touch", null],
    ["the original padded word hit area", both, 80, 93, "touch", microphone],
    ["the middle of an empty leader line", [microphone], 50, 50, "mouse", null],
    ["a fading object dot", [{ ...microphone, opacity: 0.4 }], 20, 20, "mouse", null],
    ["a locked object dot", [{ ...microphone, interactive: false }], 20, 20, "touch", null],
  ] as const) {
    assert.equal(hitPaintedLabel(labels, x, y, pointer)?.id, expected?.id, reason);
  }
});

test("physical photo points remain distinct when captions are absent or cover another object", () => {
  const button: Label = { id: "button", word: "button", translation: "按钮", x: 40, y: 40, priority: 1 };
  const center: Label = { ...button, id: "center", word: "button center", translation: "按钮中心" };
  const rim: Label = { ...button, id: "rim", word: "button rim", translation: "按钮外缘", x: 47 };
  const scene: Scene = { id: "panel", title: "Panel", subtitle: "", asset: "panel.jpg",
    width: 400, height: 400, labels: [button, center, rim], portals: [] };
  const camera = { x: 0, y: 0, fit: 0.5, scale: 1 };
  const background = { width: 200, height: 200, compact: true, meaningVisible: false, focusedId: null, hoveredId: null };
  function pill(label: Label, centerX = 82, centerY = 80): PaintedLabel {
    return { ...label, label, anchorX: label.x * camera.fit, anchorY: label.y * camera.fit,
      centerX, centerY, width: 60, height: 16, interactive: true, opacity: 1 };
  }
  for (const [reason, labels, x, y, expected] of [
    ["hidden group", [], 20, 20, ["button", "center"]],
    ["a nearby visible dot overlaps the hidden group", [pill(rim)], 20, 20, ["button", "center"]],
    ["a visible shared dot borders a different hidden object", [pill(center)], 23.5, 20, ["rim"]],
    ["one visible member of the group", [pill(center)], 20, 20, ["button", "center"]],
    ["a named pill above the shared dot", [pill(rim, 20, 20)], 20, 20, ["rim"]],
    ["a shared member's own named pill", [pill(center)], 82, 80, ["center"]],
    ["equidistant hidden points", [], 21.75, 20, []],
  ] as const) {
    const hit = sceneWordAtPoint(scene, camera, { ...background, labels }, x, y, "touch", null);
    const ids = hit?.choices?.map(({ id }) => id) ?? (hit ? [hit.label.id] : []);
    assert.deepEqual(ids, expected, reason);
  }
});
