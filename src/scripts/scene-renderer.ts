import * as THREE from "three";

/** Canvas + renderer appended to `host`, or null when WebGL is unavailable. */
export function createRenderer(host: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 h-full w-full";
  canvas.setAttribute("aria-hidden", "true");
  const compact = matchMedia("(max-width: 899px), (pointer: coarse)").matches;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: compact ? "low-power" : "default" });
  } catch {
    return null;
  }
  host.appendChild(canvas);
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    host.dataset.webglLost = "";
  });
  canvas.addEventListener("webglcontextrestored", () => { delete host.dataset.webglLost; });
  renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1.25 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  return renderer;
}
