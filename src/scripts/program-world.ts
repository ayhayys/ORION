import * as THREE from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { createRenderer } from "./scene-renderer";

const materials = {
  navy: new THREE.MeshStandardMaterial({ color: 0x183758, roughness:.54, metalness:.22 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x5ba2e3, roughness:.4, metalness:.16 }),
  ice: new THREE.MeshStandardMaterial({ color: 0xe6f1fa, roughness:.55 }),
  mist: new THREE.MeshStandardMaterial({ color: 0xa4c8e0, roughness:.5, metalness:.25 }),
  silver: new THREE.MeshStandardMaterial({ color: 0xc9dae7, roughness:.24, metalness:.68 }),
};
type Material = keyof typeof materials;
function mesh(group: THREE.Object3D, geometry: THREE.BufferGeometry, material: Material, x: number, y: number, z: number) {
  const object = new THREE.Mesh(geometry, materials[material]);
  object.position.set(x,y,z); group.add(object); return object;
}
const box = (g:THREE.Group,w:number,h:number,d:number,m:Material,x=0,y=0,z=0) => mesh(g,new THREE.BoxGeometry(w,h,d),m,x,y,z);
const cylinder = (g:THREE.Object3D,r:number,h:number,m:Material,x=0,y=0,z=0) => mesh(g,new THREE.CylinderGeometry(r,r,h,40),m,x,y,z);

const builders: Record<string, (g: THREE.Group) => void> = {
  "jelajah-bersih": (g) => {
    [-.78,.78].forEach((x,i)=>{
      box(g,.93,1.15,.83,i ? "mist":"blue",x,.66,0);
      box(g,1.01,.13,.91,"navy",x,1.29,0);
      box(g,.48,.23,.025,"ice",x,.92,.427);
      box(g,.42,.056,.03,"navy",x,.92,.446);
      box(g,.66,.11,.08,"navy",x,.22,.44);
    });
  },
  "ngaji-ceria": (g) => {
    [-1,1].forEach((side)=>{
      const page = new THREE.Group();
      box(page,1.13,.12,1.55,"navy",side*.55,.2,0);
      box(page,1.03,.14,1.45,"ice",side*.52,.31,0);
      for(let i=0;i<5;i++) box(page,.72-(i===4?.22:0),.013,.024,"mist",side*.53,.385,-.46+i*.19);
      page.rotation.z=side*.11; g.add(page);
    });
    box(g,.065,.13,1.57,"blue",0,.25,0);
    g.rotation.x = -.16;
  },
  "tikungan-aman": (g) => {
    box(g,2.65,.12,.58,"navy",0,.12,.47);
    for(const x of [-.86,0,.86]) box(g,.4,.012,.035,"ice",x,.187,.47);
    cylinder(g,.055,1.64,"silver",0,.9,-.2);
    cylinder(g,.22,.09,"navy",0,.16,-.2);
    const mirror = cylinder(g,.71,.13,"blue",0,1.7,-.2); mirror.rotation.x=Math.PI/2;
    const face = cylinder(g,.62,.038,"silver",0,1.7,-.12); face.rotation.x=Math.PI/2;
    mesh(g,new THREE.TorusGeometry(.67,.046,12,48),"ice",0,1.7,-.085);
    const reflection = box(g,.42,.035,.018,"ice",-.13,1.89,-.09); reflection.rotation.z=.52;
  },
  "sekolah-rapi": (g) => {
    box(g,1.35,.12,1.0,"navy",0,.15,0);
    box(g,1.2,1.22,.85,"silver",0,.8,0);
    [-.47,-.23,0,.23,.47].forEach((x)=>box(g,.06,.99,.035,"navy",x,.8,.445));
    box(g,1.42,.14,1.03,"mist",0,1.47,0);
    box(g,.42,.09,.17,"navy",0,1.58,0);
  },
  "posyandu-peduli": (g) => {
    const phone = new THREE.Group();
    box(phone,.83,1.53,.13,"navy",0,.92,0);
    box(phone,.7,1.29,.018,"ice",0,.95,.075);
    box(phone,.35,.06,.02,"blue",0,1.4,.09);
    box(phone,.31,.1,.023,"blue",0,1.03,.092);
    box(phone,.10,.31,.023,"blue",0,1.03,.092);
    for (let i=0;i<3;i++) box(phone,.49-i*.05,.025,.02,"mist",0,.78-i*.11,.092);
    phone.position.x=-.52; phone.rotation.y=.16; g.add(phone);
    const leaflet=new THREE.Group();
    box(leaflet,.81,1.17,.035,"ice",0,.67,0);
    box(leaflet,.54,.18,.015,"blue",0,1.055,.023);
    for(let i=0;i<4;i++) box(leaflet,.55-(i%2)*.11,.034,.018,"mist",0,.83-i*.13,.026);
    leaflet.position.set(.66,0,.18); leaflet.rotation.y=-.24; g.add(leaflet);
  },
  "kelas-inspirasi": (g) => {
    box(g,1.8,.11,1.2,"silver",-.12,.17,.27);
    box(g,1.65,.99,.10,"navy",-.12,.69,-.29);
    box(g,1.47,.81,.018,"ice",-.12,.71,-.229);
    box(g,.82,.13,.019,"blue",-.26,.94,-.216);
    box(g,.46,.34,.019,"mist",.3,.69,-.216);
    for(let i=0;i<3;i++) box(g,1.15,.015,.063,"navy",-.12,.235,.08+i*.15);
    box(g,.43,.012,.21,"mist",-.12,.236,.65);
    const pencil=cylinder(g,.05,1.15,"blue",1.14,.16,.24); pencil.rotation.z=Math.PI/2.4;
  },
  "jumat-berkah": (g) => {
    [[-.68,.05,0],[.68,.05,.08],[0,.66,-.02]].forEach(([x,y,z],i)=>{
      box(g,1.04,.59,.86,i===2?"ice":"mist",x,y+.36,z);
      box(g,1.09,.09,.91,"navy",x,y+.68,z);
      box(g,.12,.6,.019,"blue",x,y+.36,z+.44);
      box(g,.14,.012,.91,"blue",x,y+.734,z);
    });
  },
};

export function mountProgramWorld(stage: HTMLElement, section: HTMLElement, motion: MediaQueryList) {
  const host = stage.querySelector<HTMLElement>("[data-program-world]")!;
  const created = createRenderer(host);
  if (!created) return;
  const renderer = created;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, .1, 30);
  scene.add(new THREE.HemisphereLight(0xe0efff, 0x183758, 1.65));
  const key = new THREE.DirectionalLight(0xf3f8ff, 3.1);
  key.position.set(-4, 6, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x79b5f0, 2.35);
  rim.position.set(3, 3, -4);
  scene.add(rim);
  const plinth = cylinder(scene, 1, .11, "navy", 0, -.055, 0);

  const models = new Map<string, { group: THREE.Group; bounds: THREE.Sphere }>();
  const orbit = { progress: 0, offset: 0 };
  const entrance = { progress: 1 };
  let active: { group: THREE.Group; bounds: THREE.Sphere } | undefined;
  let current = "";
  let visible = false;
  let requested = 0;

  function render() {
    requested = 0;
    if (!active || !visible || !motion.matches || host.hasAttribute("data-webgl-lost")) return;
    const { center, radius } = active.bounds;
    const arc = .33 + orbit.progress * .38 + orbit.offset;
    const lens = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(1, camera.aspect);
    const distance = radius * 1.18 / lens;
    const height = center.y * .88;
    camera.position.set(Math.sin(arc) * distance, height + distance * .32, Math.cos(arc) * distance);
    camera.lookAt(center.x, height, center.z);
    active.group.scale.setScalar(.86 + .14 * entrance.progress);
    active.group.rotation.y = -.24 * (1 - entrance.progress);
    renderer.render(scene, camera);
    stage.setAttribute("data-world-ready", "");
  }

  function schedule() {
    if (visible && motion.matches && !requested && !host.hasAttribute("data-webgl-lost")) {
      requested = requestAnimationFrame(render);
    }
  }

  function resize() {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height || !motion.matches) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < .95 ? 43 : 35;
    camera.updateProjectionMatrix();
    schedule();
  }

  function show(id: string) {
    if (id === current) return;
    current = id;
    if (active) scene.remove(active.group);
    let model = models.get(id);
    if (!model) {
      const group = new THREE.Group();
      const build = builders[id];
      if (build) build(group);
      else box(group, 1.1, 1.1, 1.1, "blue", 0, .61, 0);
      model = { group, bounds: new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere()) };
      models.set(id, model);
    }
    active = model;
    scene.add(model.group);
    const baseSize = Math.min(1.18, model.bounds.radius * .68);
    plinth.scale.set(baseSize, 1, baseSize);
    gsap.fromTo(entrance, { progress: .15 }, { progress: 1, duration: .5, ease: "power3.out", overwrite: true, onUpdate: schedule });
    schedule();
  }

  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) resize();
  }).observe(host);
  motion.addEventListener("change", resize);
  renderer.domElement.addEventListener("webglcontextrestored", resize);
  gsap.registerPlugin(ScrollTrigger);
  gsap.to(orbit, { progress: 1, ease: "none", onUpdate: schedule,
    scrollTrigger: { trigger: section, start: "top bottom", end: "bottom top", scrub: .55 } });
  host.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const rect = host.getBoundingClientRect();
    gsap.to(orbit, { offset: ((event.clientX - rect.left) / rect.width - .5) * .2, duration: .45, overwrite: "auto", onUpdate: schedule });
  });
  host.addEventListener("pointerleave", () =>
    gsap.to(orbit, { offset: 0, duration: .4, overwrite: "auto", onUpdate: schedule }));
  return { show };
}
