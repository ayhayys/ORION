// "Bedah Logo": as the visitor scrolls through the sticky #filosofi section the
// emblem comes apart into its five pieces, then each piece is spotlighted in
// turn with its meaning. Labels are HTML pinned to projected 3D anchor points.
import * as THREE from "three";
import { buildEmblem, createRenderer, createStage, type PieceName } from "./emblem-parts";

// scroll stages: 0 intro, 1 take apart, 2..6 one piece each, 7 all together
const STAGES = 8;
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

export function mountAnatomy(section: HTMLElement) {
  const host = section.querySelector<HTMLElement>("[data-anatomy-canvas]")!;
  const labels = [...section.querySelectorAll<HTMLElement>("[data-label]")];
  const steps = [...section.querySelectorAll<HTMLElement>("[data-step]")];
  const ticks = [...section.querySelectorAll<HTMLElement>("[data-tick]")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- scroll progress through the sticky section ----------
  let progress = 0;
  let shown = 0; // eased progress, so ordinary scrolling animates smoothly (label clicks snap it)
  const readProgress = () => {
    const r = section.getBoundingClientRect();
    const run = r.height - innerHeight;
    progress = run > 0 ? Math.min(1, Math.max(0, -r.top / run)) : 0;
  };
  const scrollToStage = (stage: number) => {
    const top = section.getBoundingClientRect().top + scrollY;
    const run = section.offsetHeight - innerHeight;
    // jump straight there (no smooth scroll through the stages in between: lighter on phones);
    // "instant" also overrides the page's scroll-behavior: smooth
    scrollTo({ top: top + ((stage + 0.5) / STAGES) * run, behavior: "instant" as ScrollBehavior });
  };
  labels.forEach((el) => el.addEventListener("click", () => {
    const k = FOCUS_ORDER.indexOf(el.dataset.label as PieceName);
    if (!reduced) {
      scrollToStage(2 + k);
      // land on the piece at once: skip the eased catch-up that would animate through the pieces between
      readProgress();
      shown = progress;
    }
    else section.scrollIntoView(); // reduced motion: everything is already laid out in place
  }));

  let activeStep = -1;
  const setStep = (i: number) => {
    if (i === activeStep) return;
    activeStep = i;
    steps.forEach((s, j) => s.toggleAttribute("data-active", j === i));
    ticks.forEach((t, j) => t.toggleAttribute("data-active", j <= i));
  };

  // ---------- 3D ----------
  const renderer = createRenderer(host);
  if (!renderer) {
    section.classList.add("no-webgl");
    return;
  }
  const fallback = section.querySelector<HTMLElement>("[data-anatomy-fallback]");
  if (fallback) fallback.style.opacity = "0";
  const { scene, under } = createStage(renderer);
  under.intensity = 4;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const rig = new THREE.Group();
  const { group, parts, setBrightness } = buildEmblem(renderer);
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
    renderer!.setSize(w, h, false);
    camera.aspect = w / h;
    // fit the taken-apart emblem (≈3.4 wide, ≈3.2 tall)
    const viewH = Math.max(4.4, 3.9 / camera.aspect);
    camera.position.set(0, 0, viewH / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }
  resize();
  new ResizeObserver(resize).observe(host);

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  host.addEventListener("pointermove", (e) => {
    const r = host.getBoundingClientRect();
    pointer.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  host.addEventListener("pointerleave", () => { pointer.tx = pointer.ty = 0; });

  const v = new THREE.Vector3();
  const clock = new THREE.Clock();

  let near = false;
  new IntersectionObserver(([e]) => { near = e.isIntersecting; }, { rootMargin: "200px" }).observe(section);

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    readProgress();
    shown += (progress - shown) * (reduced ? 1 : Math.min(1, dt * 7));
    // reduced motion: hold the taken-apart overview
    const stage = reduced ? 1.5 : shown * STAGES;
    setStep(Math.min(STAGES - 1, Math.floor(reduced ? 1 : stage)));

    const explode = smooth(0.5, 1.7, stage);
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
    const idle = reduced ? 0 : Math.sin(t * 0.4) * 0.05;
    rig.rotation.y += ((-0.5 * explode + pointer.x * 0.3 + idle) - rig.rotation.y) * 0.1;
    rig.rotation.x += ((0.16 * explode + pointer.y * 0.15) - rig.rotation.x) * 0.1;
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
      el.style.opacity = String(explode * (1 - anyFocus * 0.6 + weights[k] * 0.6));
      el.toggleAttribute("data-active", weights[k] > 0.5);
      el.tabIndex = explode > 0.5 ? 0 : -1;
    });

    renderer!.render(scene, camera);
  }

  section.dataset.animated = "";
  resize();
  renderer.setAnimationLoop(() => { if (near) frame(); });
}
