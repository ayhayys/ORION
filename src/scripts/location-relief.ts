import * as THREE from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { createRenderer } from "./scene-renderer";

const height = (x: number, z: number) => {
  const bump = (cx: number, cz: number, w: number, h: number) => h * Math.exp(-((x-cx)**2 + (z-cz)**2) / w);
  const edge = Math.min(1, Math.max(0, (6-Math.abs(x)) * 1.3), Math.max(0, (4-Math.abs(z)) * 1.3));
  return 0.06 + edge * (bump(-3,-2,7,2.2) + bump(3,-1.8,5,2.8) + bump(4,2,4,0.75) + 0.11*Math.sin(x*1.9)*Math.cos(z*2));
};

export function mountRelief(root: HTMLElement, preference: MediaQueryList) {
  const host = root.querySelector<HTMLElement>("[data-relief-world]")!;
  const renderer = createRenderer(host);
  if (!renderer) return;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
  scene.add(new THREE.HemisphereLight(0xc8e6ff, 0x173058, 2.2));
  const key = new THREE.DirectionalLight(0xe1f1ff, 2.8);
  key.position.set(-7, 11, 8);
  scene.add(key);

  const geometry = new THREE.PlaneGeometry(12, 8, 50, 36).rotateX(-Math.PI / 2);
  const vertices = geometry.attributes.position;
  const colors = new Float32Array(vertices.count * 3);
  const low = new THREE.Color("#315b77"), middle = new THREE.Color("#5486a5"), high = new THREE.Color("#b8d5e5");
  const color = new THREE.Color();
  for (let i = 0; i < vertices.count; i++) {
    const x=vertices.getX(i), z=vertices.getZ(i), y=height(x,z);
    vertices.setY(i,y);
    color.copy(y < 1.15 ? low : middle).lerp(y < 1.15 ? middle : high, Math.min(1, y < 1.15 ? y / 1.15 : (y-1.15)/1.65));
    color.toArray(colors,i*3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  scene.add(new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.95, flatShading:true })));
  const base = new THREE.Mesh(new THREE.BoxGeometry(12,.25,8),new THREE.MeshStandardMaterial({ color:0x10274a, roughness:.65 }));
  base.position.y = -.075; scene.add(base);

  const trail = new THREE.CatmullRomCurve3([[-5.4,3.25],[-3.1,1.8],[-1.2,0.8],[.8,1.5],[2.8,2.3],[5.5,1.9]].map(([x,z])=>new THREE.Vector3(x,height(x,z)+.07,z)));
  const route = new THREE.Mesh(new THREE.TubeGeometry(trail,70,.035,5,false),new THREE.MeshStandardMaterial({color:0xcfe6f5,emissive:0x5ba2e3,emissiveIntensity:.35}));
  scene.add(route);
  const building = new THREE.MeshStandardMaterial({color:0xdceaf6, roughness:.85});
  const roof = new THREE.MeshStandardMaterial({color:0x244474, roughness:.8});
  const wallGeo = new THREE.BoxGeometry(.38,.27,.33), roofGeo = new THREE.ConeGeometry(.30,.22,4);
  [[-3.75,2.25],[-2.75,2.05],[-1.6,1.5],[-.8,2.1],[.45,2.2],[1.5,2.4],[3.2,2.8],[4.25,2.5]].forEach(([x,z],i)=>{
    const y=height(x,z);
    const house=new THREE.Group();
    const walls=new THREE.Mesh(wallGeo,building); walls.position.y=.135;
    const top=new THREE.Mesh(roofGeo,roof); top.position.y=.35; top.rotation.y=Math.PI/4;
    house.add(walls,top); house.position.set(x,y,z); house.rotation.y=i*.33; scene.add(house);
  });
  const treeGeo = new THREE.ConeGeometry(.13,.42,5), treeMat = new THREE.MeshStandardMaterial({color:0x244e64,roughness:1});
  const trees = new THREE.InstancedMesh(treeGeo,treeMat,42), matrix = new THREE.Matrix4();
  for(let i=0;i<42;i++) {
    const x = Math.sin(i*2.399)*5.4, z = Math.cos(i*1.817)*3.55;
    matrix.makeTranslation(x,height(x,z)+.21,z); trees.setMatrixAt(i,matrix);
  }
  scene.add(trees);

  const motion = { progress: 0 };
  let visible = false;
  function render() {
    if (!visible || !preference.matches || host.hasAttribute("data-webgl-lost")) return;
    const angle = 0.88 - motion.progress * 0.64;
    const distance = 17.5 - motion.progress * 1.8;
    camera.position.set(Math.sin(angle)*distance, 9.2-motion.progress*1.7, Math.cos(angle)*distance);
    camera.lookAt(0,.65,0);
    renderer.render(scene,camera);
  }
  function resize() {
    if (!host.clientWidth || !host.clientHeight) return;
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.fov = camera.aspect < 1.2 ? 49 : 34;
    camera.updateProjectionMatrix();
    render();
  }
  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) resize();
  }).observe(root);
  preference.addEventListener("change", () => {
    renderer.domElement.hidden = !preference.matches;
    root.toggleAttribute("data-relief-ready", preference.matches);
    if (preference.matches) resize();
  });
  renderer.domElement.addEventListener("webglcontextrestored", resize);
  gsap.registerPlugin(ScrollTrigger);
  gsap.to(motion, { progress:1, ease:"none", onUpdate:render, scrollTrigger:{ trigger:root,start:"top bottom",end:"bottom top",scrub:.75 } });
  root.setAttribute("data-relief-ready", "");
}
