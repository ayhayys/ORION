// "Bedah Logo": as the visitor scrolls through the sticky #filosofi section the
// emblem comes apart into its five pieces, then each piece is spotlighted in
// turn with its meaning. Labels are HTML pinned to projected 3D anchor points.
import * as THREE from "three";
import { buildEmblem, createStage, type PieceName } from "./emblem-parts";
import { createRenderer } from "./scene-renderer";

const FOCUS_ORDER: PieceName[] = ["api", "pena", "lingkaran", "sayap", "api-pendamping"];

// how each piece moves when taken apart (emblem units; emblem height = 2)
const EXPLODE: Record<PieceName, { radial: number; offset: [number, number, number] }> = {
  sayap: { radial: 0.25, offset: [0, -0.3, -0.55] },
  "api-pendamping": { radial: 0.6, offset: [0, 0.05, -0.3] },
  api: { radial: 0, offset: [0, 0.12, 0] },
  lingkaran: { radial: 0.55, offset: [0, 0.15, 0.3] },
  pena: { radial: 0, offset: [0, 0.05, 0.95] },
};

// where each label points, in emblem units before taking apart
const ANCHOR: Record<PieceName, [number, number]> = {
  api: [0.42, 0.55],
  pena: [0.08, 0.3],
  lingkaran: [0.78, 0.62],
  sayap: [0.62, -0.45],
  "api-pendamping": [0.83, 0.15],
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function mountAnatomy(section: HTMLElement, motion: MediaQueryList) {
  const host = section.querySelector<HTMLElement>("[data-anatomy-canvas]")!;
  const labels = [...section.querySelectorAll<HTMLButtonElement>("[data-label]")];
  const steps = [...section.querySelectorAll<HTMLElement>("[data-step]")];
  const ticks = [...section.querySelectorAll<HTMLElement>("[data-tick]")];
  const created = createRenderer(host);
  if (!created) return;
  const renderer = created;
  const { domElement: canvas } = renderer;

  let activeStep = -1;
  function readStep() {
    const line = innerHeight * .48;
    let active = 0;
    for (let i = 1; i < steps.length && steps[i].getBoundingClientRect().top <= line; i++) active = i;
    if (active !== activeStep) {
      activeStep = active;
      ticks.forEach((tick, i) => tick.toggleAttribute("data-active", i <= active));
    }
    return active + .5;
  }

  const { scene, under } = createStage(renderer);
  under.intensity = 4;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const rig = new THREE.Group();
  const { group, parts, setBrightness } = buildEmblem(renderer, schedule);
  rig.add(group);
  scene.add(rig);

  // label anchors ride on one mesh of their piece (the right-most copy)
  const anchorPart = new Map<PieceName, THREE.Mesh>();
  for (const name of FOCUS_ORDER) {
    const own = parts.filter((p) => p.piece === name).sort((a, b) => b.centroid.x - a.centroid.x);
    anchorPart.set(name, own[0].mesh);
  }

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // fit the taken-apart emblem (≈3.4 wide, ≈3.2 tall)
    const viewH = Math.max(4.4, 3.9 / camera.aspect);
    camera.position.set(0, 0, viewH / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  host.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const r = host.getBoundingClientRect();
    pointer.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
    schedule();
  });
  host.addEventListener("pointerleave", () => {
    pointer.tx = pointer.ty = 0;
    schedule();
  });

  const v = new THREE.Vector3();
  let stage = readStep();
  let targetStage = stage;
  let previousTime = performance.now();
  let visible = false;
  let enabled = false;
  let requested = 0;

  function schedule() {
    if (enabled && visible && !requested) {
      previousTime = performance.now();
      requested = requestAnimationFrame(frame);
    }
  }

  function frame(time: number) {
    requested = 0;
    const dt = Math.max(1 / 120, Math.min((time - previousTime) / 1000, .05));
    previousTime = time;
    stage += (targetStage - stage) * Math.min(1, dt * 12);

    const explode = smooth(0.5, 1.65, stage) * (1 - smooth(6.65, 7.5, stage));
    const weights = FOCUS_ORDER.map((_, k) => 1 - smooth(0.32, 0.62, Math.abs(stage - (2.5 + k))));
    const anyFocus = Math.max(...weights);

    for (const p of parts) {
      const cfg = EXPLODE[p.piece];
      const len = p.centroid.length() || 1;
      const w = weights[FOCUS_ORDER.indexOf(p.piece)];
      p.mesh.position.set(
        (p.centroid.x / len) * cfg.radial * explode + cfg.offset[0] * explode,
        (p.centroid.y / len) * cfg.radial * explode + cfg.offset[1] * explode,
        p.z + cfg.offset[2] * explode + w * 0.35,
      );
    }
    FOCUS_ORDER.forEach((name, k) => setBrightness(name, 1 - anyFocus * 0.7 + weights[k] * 0.7));

    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;
    const rotationY = -0.5 * explode + pointer.x * 0.3;
    const rotationX = 0.16 * explode + pointer.y * 0.15;
    rig.rotation.y += (rotationY - rig.rotation.y) * 0.1;
    rig.rotation.x += (rotationX - rig.rotation.x) * 0.1;
    rig.position.y = -0.08 * explode;
    rig.updateMatrixWorld(true);

    // labels follow their anchors on screen
    const w = host.clientWidth, h = host.clientHeight;
    labels.forEach((el) => {
      const name = el.dataset.label as PieceName;
      const mesh = anchorPart.get(name)!;
      const [ax, ay] = ANCHOR[name];
      v.set(ax, ay, 0.08);
      mesh.localToWorld(v).project(camera);
      const sx = ((v.x + 1) / 2) * w, sy = ((1 - v.y) / 2) * h;
      // near the right edge the pill goes to the left of its dot so it never gets cut off
      const flip = sx > w * 0.62;
      el.toggleAttribute("data-flip", flip);
      el.style.transform = `translate(${sx}px, ${sy}px)${flip ? " translateX(-100%)" : ""}`;
      const k = FOCUS_ORDER.indexOf(name);
      const active = weights[k] > 0.5;
      el.style.opacity = String(explode * (active ? weights[k] : 0));
      el.toggleAttribute("data-active", active);
      el.inert = !active;
      el.tabIndex = active ? 0 : -1;
    });

    renderer.render(scene, camera);
    if (enabled && visible && (
      Math.abs(stage - targetStage) > .002 ||
      Math.abs(pointer.x - pointer.tx) + Math.abs(pointer.y - pointer.ty) > .01 ||
      Math.abs(rig.rotation.y - rotationY) + Math.abs(rig.rotation.x - rotationX) > .004
    )) requested = requestAnimationFrame(frame);
  }

  const refresh = () => {
    enabled = motion.matches && !host.hasAttribute("data-webgl-lost");
    section.toggleAttribute("data-animated", enabled);
    canvas.hidden = !enabled;
    if (!visible || !enabled) {
      cancelAnimationFrame(requested);
      requested = 0;
    }
    if (!enabled) {
      const focusedStep = steps.find((step) => step.dataset.step && labels.some(
        (label) => label === document.activeElement && label.dataset.label === step.dataset.step,
      ));
      labels.forEach((label) => { label.inert = true; label.tabIndex = -1; });
      focusedStep?.focus({ preventScroll: true });
    } else if (visible) {
      resize();
      stage = targetStage = readStep();
      schedule();
    }
  };
  try {
    resize();
    frame(previousTime);
    refresh();
  } catch {
    renderer.dispose();
    canvas.remove();
    delete section.dataset.animated;
    return;
  }

  labels.forEach((label) => label.addEventListener("click", () => {
    const step = steps.find((item) => item.dataset.step === label.dataset.label);
    step?.focus({ preventScroll: true });
    step?.scrollIntoView({ behavior: "instant" });
  }));
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  }).observe(host);
  new ResizeObserver(() => {
    if (visible && enabled) {
      resize();
      targetStage = readStep();
      schedule();
    }
  }).observe(host);
  addEventListener("scroll", () => {
    if (visible && enabled) {
      targetStage = readStep();
      schedule();
    }
  }, { passive: true });
  motion.addEventListener("change", refresh);
  canvas.addEventListener("webglcontextlost", refresh);
  canvas.addEventListener("webglcontextrestored", refresh);
}
