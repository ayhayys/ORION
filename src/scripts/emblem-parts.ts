// Shared 3D building blocks for the ORION emblem: renderer setup, lights and
// the emblem itself. Every traced shape becomes its own mesh, so the pieces
// can drift apart (hero) or be fully taken apart (logo anatomy section).
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import emblem from "../data/emblem.json";

type Piece = (typeof emblem.pieces)[number];
export type PieceName = Piece["name"];

export const SKY = new THREE.Color("#5ba2e3");
export const MIST = new THREE.Color("#a4c8e0");

function shapeFrom(s: { outer: number[][]; holes: number[][][] }) {
  const shape = new THREE.Shape(s.outer.map(([x, y]) => new THREE.Vector2(x, y)));
  shape.holes = s.holes.map((h) => new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  return shape;
}

// Planar UVs over the piece bounds, so caps, bevels and sides all sample the
// piece's own gradient (textures are edge-bled, so sampling outside is safe).
function uvGenerator(p: Piece) {
  const [x0, y0, x1, y1] = p.bounds;
  const w = x1 - x0, h = y1 - y0;
  const uv = (v: ArrayLike<number>, i: number) => {
    const x = v[i * 3], y = v[i * 3 + 1];
    return new THREE.Vector2(p.flip ? (x1 - x) / w : (x - x0) / w, (y - y0) / h);
  };
  return {
    generateTopUV: (_g: unknown, v: ArrayLike<number>, a: number, b: number, c: number) => [uv(v, a), uv(v, b), uv(v, c)],
    generateSideWallUV: (_g: unknown, v: ArrayLike<number>, a: number, b: number, c: number, d: number) =>
      [uv(v, a), uv(v, b), uv(v, c), uv(v, d)],
  };
}

export function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.25, "rgba(220,235,255,0.55)");
  grd.addColorStop(1, "rgba(160,200,240,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Canvas + renderer appended to `host`, or null when WebGL is unavailable. */
export function createRenderer(host: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 h-full w-full";
  canvas.setAttribute("aria-hidden", "true");
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  host.appendChild(canvas);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  return renderer;
}

/** Scene with soft studio reflections and the key / rim / under lights. */
export function createStage(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.3);
  key.position.set(2.5, 3, 5);
  const rim = new THREE.DirectionalLight(SKY, 7); // outlines the dark flames against the night panel
  rim.position.set(-3, 2, -4);
  const under = new THREE.PointLight(MIST, 6, 6, 1.6);
  under.position.set(0, -1.6, 1.2);
  scene.add(key, rim, under);
  return { scene, under };
}

export interface Part {
  mesh: THREE.Mesh;
  piece: PieceName;
  z: number;                 // resting depth layer
  centroid: THREE.Vector2;   // shape centre in emblem units
}

export interface PieceMaterials {
  face: THREE.MeshPhysicalMaterial;
  side: THREE.MeshStandardMaterial;
}

const FACE_COLOR = 0x5c5c5c;
const FACE_GLOW = 0.72;

/** One mesh per traced shape; materials are shared per piece so a piece can be dimmed as a whole. */
export function buildEmblem(renderer: THREE.WebGLRenderer) {
  const group = new THREE.Group();
  const loader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const materials = new Map<PieceName, PieceMaterials>();
  const parts: Part[] = [];

  for (const p of emblem.pieces) {
    let mats = materials.get(p.name);
    if (!mats) {
      const tex = loader.load(p.texture);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      mats = {
        // mostly self-lit so the brand gradient stays true; lights add depth only
        face: new THREE.MeshPhysicalMaterial({
          map: tex, color: FACE_COLOR, roughness: 0.62, metalness: 0, specularIntensity: 0.35, envMapIntensity: 0.25,
          clearcoat: 0.25, clearcoatRoughness: 0.4, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: FACE_GLOW,
        }),
        side: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.22, metalness: 0.75, envMapIntensity: 1.6 }),
      };
      materials.set(p.name, mats);
    }
    const uv = uvGenerator(p) as unknown as THREE.UVGenerator;
    for (const s of p.shapes) {
      const geo = new THREE.ExtrudeGeometry(shapeFrom(s), {
        depth: p.depth, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.012,
        bevelSegments: 4, curveSegments: 6, UVGenerator: uv,
      });
      geo.translate(0, 0, -p.depth / 2);
      const mesh = new THREE.Mesh(geo, [mats.face, mats.side]);
      mesh.position.z = p.z;
      group.add(mesh);
      const c = s.outer.reduce((acc, [x, y]) => acc.add(new THREE.Vector2(x, y)), new THREE.Vector2())
        .divideScalar(s.outer.length);
      parts.push({ mesh, piece: p.name as PieceName, z: p.z, centroid: c });
    }
  }

  /** 1 = normal, lower = dimmed (used to spotlight one piece). */
  function setBrightness(name: PieceName, v: number) {
    const m = materials.get(name);
    if (!m) return;
    m.face.emissiveIntensity = FACE_GLOW * v;
    m.face.color.setHex(FACE_COLOR).multiplyScalar(v);
    m.side.color.setScalar(0.25 + 0.75 * v);
  }

  return { group, parts, materials, setBrightness };
}
