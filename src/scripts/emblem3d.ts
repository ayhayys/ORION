// 3D ORION emblem: each logo piece (traced by scripts/trace-logo.py) is extruded
// on its own depth layer and textured with its original gradient. Around it:
// a twinkling starfield, the Orion constellation and a beam of light falling
// to the ground ("sayap yang turun menyentuh desa").
import * as THREE from "three";
import gsap from "gsap";
import { buildEmblem, createRenderer, createStage, glowTexture, MIST, SKY } from "./emblem-parts";

export function mountEmblem(host: HTMLElement) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = createRenderer(host);
  if (!renderer) return null; // no WebGL: the static logo image stays visible
  const { scene, under } = createStage(renderer);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);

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

  // ---------- beam of light down to the ground ----------
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uColor: { value: MIST }, uIntensity: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float uTime; uniform vec3 uColor; uniform float uIntensity;
      void main(){
        float edge = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x);
        float core = pow(edge, 3.0);
        float fall = smoothstep(0.0, 0.25, vUv.y) * (0.55 + 0.45 * vUv.y);
        float shimmer = 0.85 + 0.15 * sin(vUv.y * 24.0 + uTime * 3.0);
        float a = core * fall * shimmer * uIntensity;
        gl_FragColor = vec4(uColor * 1.4, a * 0.55);
      }`,
  });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.25), beamMat);
  beam.position.set(0, -1.32, -0.05);
  scene.add(beam);

  const floorMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: SKY }, uIntensity: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uIntensity;
      void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.2);
      gl_FragColor = vec4(uColor, a * 0.45 * uIntensity); }`,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.6), floorMat);
  floor.rotation.x = -Math.PI / 2.15;
  floor.position.set(0, -1.95, 0);
  scene.add(floor);

  // dust falling through the beam
  const D = 140;
  const dPos = new Float32Array(D * 3), dSpeed = new Float32Array(D);
  for (let i = 0; i < D; i++) {
    dPos[i * 3] = (Math.random() - 0.5) * 0.5 * Math.random();
    dPos[i * 3 + 1] = -0.7 - Math.random() * 1.25;
    dPos[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
    dSpeed[i] = 0.08 + Math.random() * 0.22;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: starTex, color: 0xcfe4f7, size: 0.035, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  // night-sky effects (stars, constellation, beam, glow, dust) belong to the dark desktop panel;
  // on phones the panel matches the text panel above, so the emblem stands alone
  const nightFx = [stars, cGroup, beam, floor, dust];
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
    // keep emblem + beam (≈4.3 units tall, ≈2.6 wide) in view on any panel shape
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
  host.addEventListener("pointerenter", () => gsap.to(state, { hover: 1, duration: 1.2, ease: "expo.out" }));
  host.addEventListener("pointerleave", () => {
    pointer.tx = pointer.ty = 0;
    gsap.to(state, { hover: 0, duration: 1.2, ease: "expo.out" });
  });

  // ---------- intro: pieces assemble from the constellation ----------
  const light = { v: 0 };
  if (reduced) {
    light.v = 1;
  } else {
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
  }

  // ---------- loop (paused while off-screen) ----------
  const clock = new THREE.Clock();
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(host);

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;

    const sway = reduced ? 0 : Math.sin(t * 0.35) * 0.18;
    rig.rotation.y += ((pointer.x * 0.45 + sway) - rig.rotation.y) * 0.08;
    rig.rotation.x += ((pointer.y * 0.22) - rig.rotation.x) * 0.08;
    rig.position.y = 0.35 + (reduced ? 0 : Math.sin(t * 0.8) * 0.035);

    // layers drift apart slightly on hover, and breathe softly
    state.spread = state.hover * 0.55 + (reduced ? 0 : (Math.sin(t * 0.9) * 0.5 + 0.5) * 0.08);
    meshes.forEach(({ mesh, z, spread }) => {
      if (!gsap.isTweening(mesh.position)) mesh.position.z = z + spread * state.spread;
    });

    starMat.uniforms.uTime.value = t;
    beamMat.uniforms.uTime.value = t;
    beamMat.uniforms.uIntensity.value = light.v;
    floorMat.uniforms.uIntensity.value = light.v;
    dustMat.opacity = 0.85 * light.v;
    lineMat.opacity = 0.14 * light.v;
    cGroup.rotation.z = reduced ? 0 : Math.sin(t * 0.05) * 0.03;
    under.intensity = 6 * light.v;

    if (!reduced) {
      for (let i = 0; i < D; i++) {
        dPos[i * 3 + 1] -= dSpeed[i] * dt;
        if (dPos[i * 3 + 1] < -1.95) dPos[i * 3 + 1] = -0.7;
      }
      dustGeo.attributes.position.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }

  if (reduced) {
    // static render once textures are in
    THREE.DefaultLoadingManager.onLoad = () => frame();
    frame();
  } else {
    renderer.setAnimationLoop(() => { if (visible) frame(); });
  }
  return renderer;
}
