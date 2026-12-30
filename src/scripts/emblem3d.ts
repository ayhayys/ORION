// 3D ORION emblem: each logo piece (traced by scripts/trace-logo.py) is extruded
// on its own depth layer and textured with its original gradient. Around it:
// a twinkling starfield and the Orion constellation.
import * as THREE from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { buildEmblem, createStage, glowTexture, SKY } from "./emblem-parts";
import { createRenderer } from "./scene-renderer";

export function mountEmblem(host: HTMLElement, motion: MediaQueryList) {
  const renderer = createRenderer(host);
  if (!renderer) return null; // no WebGL: the static logo image stays visible
  const { scene, under } = createStage(renderer);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  const departure = { progress: 0 };
  const hero = host.closest("[data-hero]");
  if (hero) {
    gsap.registerPlugin(ScrollTrigger);
    gsap.to(departure, { progress: 1, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: 0.65 } });
  }

  // ---------- emblem ----------
  const rig = new THREE.Group();     // pointer tilt + float
  const { group: logo, parts } = buildEmblem(renderer);
  rig.add(logo);
  rig.position.y = 0.35;
  scene.add(rig);
  // how far each layer floats apart when the emblem "breathes" / is hovered
  const meshes = parts.map(({ mesh, z }) => ({ mesh, z, spread: (z - 0.12) * 2.2 }));

  // ---------- starfield ----------
  const starTex = glowTexture();
  const N = 520;
  const pos = new Float32Array(N * 3), phase = new Float32Array(N), size = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 14;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 9;
    pos[i * 3 + 2] = -2 - Math.random() * 6;
    phase[i] = Math.random() * Math.PI * 2;
    size[i] = 0.4 + Math.random() ** 3 * 2.2;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  starGeo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  starGeo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uMap: { value: starTex }, uScale: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aPhase; attribute float aSize;
      uniform float uTime; uniform float uScale; varying float vA;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position,1.0);
        vA = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 1.3 + aPhase));
        gl_PointSize = aSize * uScale * (9.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; varying float vA;
      void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(vec3(0.86,0.92,1.0), t.a * vA); }`,
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  // ---------- Orion constellation (behind the emblem) ----------
  // Betelgeuse, Bellatrix, Alnitak, Alnilam, Mintaka, Saiph, Rigel (simplified layout)
  const orion: [number, number][] = [[-1.05, 1.55], [0.95, 1.4], [-0.32, 0.05], [0.02, 0.12], [0.36, 0.2], [-0.85, -1.35], [1.0, -1.2]];
  const links = [[0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [0, 1]];
  const cGroup = new THREE.Group();
  cGroup.position.set(0, 0.35, -1.6);
  cGroup.scale.setScalar(1.4);
  const linePts: number[] = [];
  links.forEach(([a, b]) => linePts.push(...orion[a], 0, ...orion[b], 0));
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(linePts, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: SKY, transparent: true, opacity: 0.14 });
  cGroup.add(new THREE.LineSegments(lineGeo, lineMat));
  const cStarMat = new THREE.SpriteMaterial({ map: starTex, color: 0xdcebff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  orion.forEach(([x, y], i) => {
    const s = new THREE.Sprite(cStarMat);
    s.position.set(x, y, 0);
    s.scale.setScalar(i >= 2 && i <= 4 ? 0.1 : 0.14);
    cGroup.add(s);
  });
  scene.add(cGroup);

  // night-sky effects (stars, constellation) belong to the dark desktop panel;
  // on phones the panel matches the text panel above, so the emblem stands alone
  const nightFx = [stars, cGroup];
  const wide = matchMedia("(min-width: 1024px)");
  const syncPanel = () => nightFx.forEach((o) => { o.visible = wide.matches; });
  syncPanel();
  wide.addEventListener("change", syncPanel);

  // ---------- sizing ----------
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the emblem (≈2.6 wide) in view on any panel shape
    const viewH = Math.max(4.6, 2.9 / camera.aspect);
    camera.position.set(0, 0, viewH / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    starMat.uniforms.uScale.value = h / 600;
  }
  resize();
  new ResizeObserver(resize).observe(host);

  // ---------- interaction ----------
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const state = { spread: 0, hover: 0 };
  host.addEventListener("pointermove", (e) => {
    const r = host.getBoundingClientRect();
    pointer.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  // drag to turn the emblem around (mouse: both axes; finger: sideways only, so a vertical swipe
  // still scrolls the page, see touch-action on #emblem-host). Let go and it keeps spinning a little,
  // then settles back to face the front.
  const spin = { y: 0, x: 0, vy: 0, dragging: false, px: 0, py: 0, touch: false, idle: 0 };
  host.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !host.hasAttribute("data-emblem-ready")) return;
    spin.dragging = true;
    spin.touch = e.pointerType === "touch";
    spin.px = e.clientX;
    spin.py = e.clientY;
    spin.vy = 0;
    host.setPointerCapture(e.pointerId);
  });
  host.addEventListener("pointermove", (e) => {
    if (!spin.dragging) return;
    const dx = e.clientX - spin.px, dy = e.clientY - spin.py;
    spin.px = e.clientX;
    spin.py = e.clientY;
    const k = 7 / host.clientWidth; // a drag across the whole panel ≈ one full turn
    spin.y += dx * k;
    spin.vy = dx * k;
    if (!spin.touch) spin.x = THREE.MathUtils.clamp(spin.x + dy * k * 0.6, -0.7, 0.7);
    spin.idle = 0;
  });
  const release = () => { spin.dragging = false; };
  host.addEventListener("pointerup", release);
  host.addEventListener("pointercancel", release);

  host.addEventListener("pointerenter", () => gsap.to(state, { hover: 1, duration: 1.2, ease: "expo.out" }));
  host.addEventListener("pointerleave", () => {
    pointer.tx = pointer.ty = 0;
    gsap.to(state, { hover: 0, duration: 1.2, ease: "expo.out" });
  });

  // ---------- intro: pieces assemble from the constellation ----------
  const light = { v: 0 };
  meshes.forEach(({ mesh }, i) => {
    const a = (i / meshes.length) * Math.PI * 2;
    gsap.from(mesh.position, { x: Math.cos(a) * 2.2, y: Math.sin(a) * 1.6 + 0.6, z: mesh.position.z - 2.5,
      duration: 2.2, delay: 0.15 + i * 0.09, ease: "expo.out" });
    gsap.from(mesh.rotation, { x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 3, z: (Math.random() - 0.5) * 1.5,
      duration: 2.4, delay: 0.15 + i * 0.09, ease: "expo.out" });
    gsap.from(mesh.scale, { x: 0.4, y: 0.4, z: 0.4, duration: 2, delay: 0.15 + i * 0.09, ease: "expo.out" });
  });
  gsap.to(light, { v: 1, duration: 2.4, delay: 1.2, ease: "power2.out" });
  gsap.from(rig.rotation, { y: -0.9, duration: 3, ease: "expo.out" });

  let visible = false;
  let previousTime = performance.now();
  const hint = host.parentElement?.querySelector<HTMLElement>("[data-emblem-hint]");
  const refresh = () => {
    const active = motion.matches && !host.hasAttribute("data-webgl-lost");
    host.toggleAttribute("data-emblem-ready", active);
    renderer.domElement.hidden = !active;
    if (hint) hint.hidden = !active;
    if (!active) spin.dragging = false;
    previousTime = performance.now();
    renderer.setAnimationLoop(active && visible ? frame : null);
  };
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh(); }).observe(host);
  motion.addEventListener("change", refresh);
  renderer.domElement.addEventListener("webglcontextlost", refresh);
  renderer.domElement.addEventListener("webglcontextrestored", refresh);

  function frame(time: number) {
    const dt = Math.max(0, Math.min((time - previousTime) / 1000, .05));
    previousTime = time;
    const t = time / 1000;
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;

    // released: coast, then ease back to the nearest front-facing turn
    if (!spin.dragging) {
      spin.y += spin.vy;
      spin.vy *= 0.94;
      spin.idle += dt;
      if (Math.abs(spin.vy) < 0.002 && spin.idle > 1.4) {
        const front = Math.round(spin.y / (Math.PI * 2)) * Math.PI * 2;
        spin.y += (front - spin.y) * 0.035;
        spin.x += -spin.x * 0.05;
      }
    }
    const follow = spin.dragging ? 0 : 1; // the hover tilt pauses while dragging
    const sway = Math.sin(t * 0.35) * 0.18 * follow;
    const ease = spin.dragging ? 1 : 0.08;
    const travel = departure.progress;
    rig.rotation.y += ((pointer.x * 0.45 * follow + sway + spin.y + travel * 0.65) - rig.rotation.y) * ease;
    rig.rotation.x += ((pointer.y * 0.22 * follow + spin.x - travel * 0.14) - rig.rotation.x) * ease;
    rig.position.y = 0.35 + travel * 0.38 + Math.sin(t * 0.8) * 0.035;
    rig.scale.setScalar(1 + travel * 0.28);

    // layers drift apart slightly on hover, and breathe softly
    state.spread = state.hover * 0.55 + (Math.sin(t * 0.9) * 0.5 + 0.5) * 0.08;
    meshes.forEach(({ mesh, z, spread }) => {
      if (!gsap.isTweening(mesh.position)) mesh.position.z = z + spread * state.spread;
    });

    starMat.uniforms.uTime.value = t;
    lineMat.opacity = 0.14 * light.v;
    cGroup.rotation.z = Math.sin(t * 0.05) * 0.03;
    under.intensity = 6 * light.v;

    renderer.render(scene, camera);
  }

  refresh();
  return renderer;
}
