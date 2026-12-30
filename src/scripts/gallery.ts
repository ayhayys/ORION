// "Jurnal Lapangan": prints hung on a clothesline that runs from the bottom left into the distance
// at the top right. The section is tall and its stage sticks to the screen; scroll progress slides
// the prints along the line (one print per step), they sway on their pegs when the line moves, and
// a clicked print comes to the front, flat, with its story beside it.
// Without 3D (reduced motion) the prints stay a plain grid and open in the <dialog> lightbox.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

type Photo = { src: string; alt: string; title: string; caption: string; meta: string; href: string; summary: string };

// Line geometry, as fractions of the print width W (or of the viewport where noted).
const ROT_Y = -24; // deg: prints face down the line
const ROT_Z = 3;
const STEP = { x: 0.2692, y: -0.1658, z: -0.02 }; // from one print to the next, × W
const NEAR = -5; // prints this many steps in front of the current one are gone
const FAR = 8; // ... and this many behind

const layout = () => {
  const vw = innerWidth, vh = innerHeight;
  const W = vw * 0.52;
  return { W, H: W * 0.769, x: vw * 0.4, y: vh * 0.44, z: -0.084 * W,
    focus: { cx: vw * 0.71, cy: vh * 0.47, w: vw * 0.48 } };
};

export function initGallery(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>("[data-gallery-stage]")!;
  const world = root.querySelector<HTMLElement>("[data-gallery-world]")!;
  const items = [...root.querySelectorAll<HTMLElement>("[data-gallery-item]")];
  const sheets = items.map((el) => el.querySelector<HTMLElement>("[data-sheet]")!);
  const pegs = items.map((el) => el.querySelector<HTMLElement>("[data-peg]")!);
  const wire = root.querySelector<SVGPathElement>("[data-gallery-wire] path")!;
  const counter = root.querySelector<HTMLElement>("[data-gallery-count]")!;
  const photos: Photo[] = JSON.parse(root.querySelector("[data-gallery-data]")!.textContent!);
  const n = items.length;

  // ---------- flat fallback: lightbox ----------
  const dialog = root.querySelector<HTMLDialogElement>("[data-gallery-dialog]")!;
  const dImg = dialog.querySelector<HTMLImageElement>("[data-dialog-img]")!;
  const dField = (k: string) => dialog.querySelector<HTMLElement>(`[data-dialog-${k}]`)!;
  let shown = 0;
  function showInDialog(i: number) {
    shown = (i + n) % n;
    const p = photos[shown];
    dImg.src = p.src;
    dImg.alt = p.alt;
    dField("meta").textContent = p.meta;
    dField("title").textContent = p.title;
    dField("caption").textContent = p.caption;
    (dField("link") as HTMLAnchorElement).href = p.href;
  }
  dialog.querySelectorAll<HTMLButtonElement>("[data-dialog-step]").forEach((b) =>
    b.addEventListener("click", () => showInDialog(shown + Number(b.dataset.dialogStep))));
  dField("close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") showInDialog(shown + 1);
    if (e.key === "ArrowLeft") showInDialog(shown - 1);
  });

  const buttons = items.map((el) => el.querySelector<HTMLButtonElement>("[data-open]")!);
  let stopClothesline: (() => void) | undefined;
  let dialogTrigger: HTMLButtonElement | undefined;
  buttons.forEach((button, i) => button.addEventListener("click", () => {
    if (stopClothesline) return;
    dialogTrigger = button;
    showInDialog(i);
    dialog.showModal();
  }));
  dialog.addEventListener("close", () => {
    dialogTrigger?.focus({ preventScroll: true });
    dialogTrigger = undefined;
  });

  const desktop = matchMedia("(min-width: 900px) and (min-height: 650px) and (prefers-reduced-motion: no-preference)");
  if (n < 2 || typeof DOMMatrix === "undefined") return;
  const updateMode = () => {
    if (desktop.matches) {
      if (dialog.open) dialog.close();
      stopClothesline ??= mountClothesline();
    } else {
      stopClothesline?.();
      stopClothesline = undefined;
    }
  };
  desktop.addEventListener("change", updateMode);
  updateMode();

  function mountClothesline() {
    let L = layout();
    const events = new AbortController();
    const { signal } = events;
    let near = false;
    let frame = 0;
    function schedule() {
      if (near && !frame) frame = requestAnimationFrame(render);
    }
    const resize = () => {
      L = layout();
      world.style.setProperty("--w", `${L.W}px`);
      world.style.setProperty("--h", `${L.H}px`);
      schedule();
    };
    resize();
    root.setAttribute("data-3d", "");
    let target = 0; // print index the scroll asks for (float)
    let pos = 0; // smoothed
    let vel = 0;
    const st = ScrollTrigger.create({
      trigger: root, start: "top top", end: "bottom bottom",
      onUpdate: (self) => { target = self.progress * (n - 1); schedule(); },
      onRefresh: (self) => { target = self.progress * (n - 1); resize(); },
    });
    const scrollFor = (i: number) => st.start + (i / (n - 1)) * (st.end - st.start);

    const intro = { desc: root.querySelector<HTMLElement>("[data-gallery-desc]")!, info: root.querySelector<HTMLElement>("[data-gallery-info]")! };
    const iField = (k: string) => intro.info.querySelector<HTMLElement>(`[data-info-${k}]`)!;
    // t: the print's way from the line (0) to flat at the front (1); drop: its dip below the line
    // (×DROP×W); hide: how far the line, the pegs and the other prints have faded out
    const focus = { i: -1, t: 0, drop: 0, hide: 0, at: 0, busy: false };
    const DROP = 0.028;
    const sway = items.map(() => ({ a: 0, v: 0 })); // hanging swing per print (deg, deg/frame)
    const jaws = items.map(() => ({ v: 0 })); // 0 shut, 1 fully open
    const OPEN_DEG = 12; // as on the reference: a short squeeze, not a wide gape
    let tl: gsap.core.Timeline | null = null;

    function open(i: number) {
      const p = photos[i];
      iField("title").textContent = p.title;
      iField("meta").textContent = p.meta;
      iField("caption").textContent = p.caption;
      iField("summary").textContent = p.summary;
      (iField("link") as HTMLAnchorElement).href = p.href;
      focus.i = i;
      focus.at = scrollY;
      focus.busy = true;
      root.setAttribute("data-focus", "");
      tl?.kill();
      tl = gsap.timeline({
        onUpdate: schedule,
        onComplete: () => {
          focus.busy = false;
          if (root.contains(document.activeElement)) iField("close").focus({ preventScroll: true });
        },
      })
        .to(jaws[i], { v: 1, duration: 0.18, ease: "power2.out" }, 0.1)
        .to(focus, { drop: 1, duration: 0.12, ease: "power1.in" }, 0.38)
        .to(jaws[i], { v: 0, duration: 0.13, ease: "back.out(1.4)" }, 0.45)
        .to(focus, { t: 1, duration: 0.85, ease: "power2.inOut" }, 0.45)
        .to(focus, { hide: 1, duration: 0.45, ease: "power1.out" }, 0.5)
        .to(intro.desc, { autoAlpha: 0, y: -8, duration: 0.3 }, 0.35)
        .add(() => { intro.info.hidden = false; }, 0.75)
        .fromTo(intro.info, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: "expo.out" }, 0.75);
    }
    function close() {
      if (focus.i < 0 || !root.hasAttribute("data-focus")) return;
      const i = focus.i;
      focus.busy = true;
      root.removeAttribute("data-focus");
      tl?.kill();
      tl = gsap.timeline({
        onUpdate: schedule,
        onComplete: () => { focus.i = -1; focus.busy = false; schedule(); },
      })
        .to(intro.info, { autoAlpha: 0, duration: 0.25, onComplete: () => { intro.info.hidden = true; } }, 0)
        .to(focus, { hide: 0, duration: 0.35, ease: "power1.out" }, 0)
        .to(focus, { t: 0, duration: 0.55, ease: "power2.in" }, 0)
        .to(focus, { drop: 1, duration: 0.12, ease: "power1.out" }, 0.45)
        .to(jaws[i], { v: 1, duration: 0.12, ease: "power2.out" }, 0.55)
        .to(focus, { drop: 0, duration: 0.18, ease: "power2.out" }, 0.6)
        .add(() => { sway[i].v += 1.6; }, 0.6) // the landing swings it a little
        .to(jaws[i], { v: 0, duration: 0.13, ease: "back.out(1.4)" }, 0.75)
        .to(intro.desc, { autoAlpha: 1, y: 0, duration: 0.5 }, 0.5);
      if (root.contains(document.activeElement)) buttons[i].focus({ preventScroll: true });
    }
    buttons.forEach((b, i) => b.addEventListener("click", () => {
      if (focus.busy) return;
      if (focus.i === i) close();
      else if (focus.i < 0) open(i);
    }, { signal }));
    iField("close").addEventListener("click", close, { signal });
    root.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); }, { signal });
    addEventListener("scroll", () => {
      if (focus.i >= 0 && Math.abs(scrollY - focus.at) > 60) close();
    }, { passive: true, signal });
    // keyboard: tabbing to a print slides the line to it. Only for keyboard focus: a mouse press also
    // focuses the button, and sliding the line then would pull the print from under the pointer so
    // the click never lands (the print would only centre and need a second click)
    buttons.forEach((b, i) => b.addEventListener("focus", () => {
      if (focus.i >= 0 || !b.matches(":focus-visible")) return;
      const y = scrollFor(i);
      if (Math.abs(scrollY - y) > 4) scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
    }, { signal }));

    // ---------- hover: the intro line describes the print under the pointer ----------
    const descDefault = intro.desc.innerHTML;
    let hovered = -1;
    function describe(i: number) {
      if (i === hovered) return;
      hovered = i;
      if (i < 0) intro.desc.innerHTML = descDefault;
      else {
        const p = photos[i];
        intro.desc.replaceChildren();
        const t = document.createElement("strong");
        t.className = "block font-semibold text-ink";
        t.textContent = p.title;
        const d = document.createElement("span");
        d.className = "mt-1 block";
        d.textContent = [p.caption, p.summary].filter(Boolean).join(" · ");
        const m = document.createElement("span");
        m.className = "label mt-2 block text-[0.6rem] text-ink/45";
        m.textContent = p.meta;
        intro.desc.append(t, d, m);
      }
      if (focus.i < 0) gsap.fromTo(intro.desc, { autoAlpha: 0.2, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.35, ease: "power2.out", overwrite: true });
    }
    buttons.forEach((b, i) => {
      b.addEventListener("pointerenter", () => { if (focus.i < 0) describe(i); }, { signal });
      b.addEventListener("pointerleave", () => { if (focus.i < 0) describe(-1); }, { signal });
      b.addEventListener("focus", () => { if (focus.i < 0) describe(i); }, { signal });
      b.addEventListener("blur", () => { if (focus.i < 0) describe(-1); }, { signal });
    });

    // ---------- per frame ----------
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const clamp = gsap.utils.clamp;

    function render() {
      frame = 0;
      const prev = pos;
      pos += (target - pos) * 0.1;
      vel = vel * 0.8 + (pos - prev) * 0.2;
      const { W, H } = L;
      const ft = focus.t;

      const pegPoints: { k: number; peg: HTMLElement }[] = [];
      const pts: [number, number, number][] = []; // peg points for the wire: [k, x, y]
      const box = stage.getBoundingClientRect();

      const hide = focus.hide;
      let moving = Math.abs(target - pos) > .001 || Math.abs(vel) > .001;
      items.forEach((el, i) => {
        const focused = i === focus.i;
        // with a print out, the others slide away along the line as on the reference: those before it
        // to the near end, those after it into the distance (and their paper fades there)
        let k = i - pos;
        if (focus.i >= 0 && !focused) {
          const rel = i - focus.i;
          k = lerp(k, rel < 0 ? Math.min(k, -5.3 + rel * 0.06) : Math.max(k, 5.3 + rel * 0.06), hide);
        }
        const offLine = k < NEAR || k > FAR;
        const oLine = Math.min(clamp(0, 1, (FAR - k) / 2), clamp(0, 1, (k - NEAR) / 1.5));
        const x = L.x + k * STEP.x * W, y = L.y + k * STEP.y * W, z = L.z + k * STEP.z * W;
        const line = `translate3d(${x}px,${y}px,${z}px) rotateY(${ROT_Y}deg) rotateZ(${ROT_Z}deg) scale(0.98)`;
        const out = focused && ft > 0;

        // the item (and its peg) always hangs on the line; a print in focus moves inside it:
        // its own transform is line⁻¹ · (pose between the line and flat at the front)
        el.style.transform = line;
        const dy = focused ? focus.drop * DROP * W : 0;
        if (out || dy) {
          const f = L.focus, fs = f.w / W;
          const pose = `translate3d(${lerp(x, f.cx - W / 2, ft)}px,${lerp(y + dy, f.cy - H / 2, ft)}px,${lerp(z, 0, ft)}px) ` +
            `rotateY(${lerp(ROT_Y, 0, ft)}deg) rotateZ(${lerp(ROT_Z, 0, ft)}deg) scale(${lerp(0.98, fs, ft)})`;
          buttons[i].style.transform = new DOMMatrix(line).inverse().multiply(new DOMMatrix(pose)).toString();
        } else if (buttons[i].style.transform) {
          buttons[i].style.transform = "";
        }
        const oPhoto = focused ? Math.max(oLine, ft) : oLine * (1 - hide);
        const oPeg = oLine * (1 - hide);
        el.style.visibility = (offLine && !focused) || Math.max(oPhoto, oPeg) < 0.01 ? "hidden" : "visible";
        buttons[i].style.opacity = oPhoto.toFixed(3);
        // never `opacity` on the peg itself: it would flatten the 3D model; its faces fade instead
        pegs[i].style.setProperty("--peg-o", oPeg.toFixed(3));
        pegs[i].style.setProperty("--open", `${(jaws[i].v * OPEN_DEG).toFixed(2)}deg`);
        pegs[i].style.setProperty("--shadow", out ? String(1 - ft) : "1");
        el.style.setProperty("--veil", focused ? "0" : clamp(0, 0.35, k * 0.02 + 0.06).toFixed(3));

        // hanging sway: the line's motion swings the prints on their pegs
        const sw = sway[i];
        const want = clamp(-9, 9, -vel * 140) * (out ? 0 : 1);
        sw.v += (want - sw.a) * 0.05;
        sw.v *= 0.86;
        sw.a += sw.v;
        moving ||= Math.abs(sw.a) > .01 || Math.abs(sw.v) > .01;
        sheets[i].style.transform = `rotateX(${(sw.a * 0.5).toFixed(2)}deg) rotateZ(${(sw.a * 0.35).toFixed(2)}deg)`;

        if (el.style.visibility === "visible" && oPeg > 0.05) pegPoints.push({ k, peg: pegs[i] });
      });
      pegPoints.forEach(({ k, peg }) => {
        const rect = peg.getBoundingClientRect();
        pts.push([k, rect.left + rect.width / 2 - box.left, rect.top + rect.height * .3 - box.top]);
      });

      // the line: sagging between pegs, carried past the first and last one
      pts.sort((a, b) => a[0] - b[0]);
      if (pts.length > 1) {
        const ext = (a: number[], b: number[]) => [a[1] + (a[1] - b[1]) * 4, a[2] + (a[2] - b[2]) * 4];
        const start = ext(pts[0], pts[1]);
        const end = ext(pts[pts.length - 1], pts[pts.length - 2]);
        const line = [start, ...pts.map((p) => [p[1], p[2]]), end];
        let d = `M${line[0][0].toFixed(1)},${line[0][1].toFixed(1)}`;
        for (let j = 1; j < line.length; j++) {
          const [ax, ay] = line[j - 1], [bx, by] = line[j];
          const sag = Math.hypot(bx - ax, by - ay) * 0.06;
          d += ` Q${((ax + bx) / 2).toFixed(1)},${((ay + by) / 2 + sag).toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`;
        }
        wire.setAttribute("d", d);
      }
      wire.style.opacity = String(1 - focus.hide);
      const number = String(clamp(1, n, Math.round(focus.i >= 0 ? focus.i : pos) + 1)).padStart(2, "0");
      if (counter.textContent !== number) counter.textContent = number;
      if (moving) schedule();
    }
    const observer = new IntersectionObserver(([entry]) => {
      near = entry.isIntersecting;
      if (near) {
        schedule();
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    }, { rootMargin: "100px" });
    observer.observe(stage);

    return () => {
      const focused = focus.i >= 0 && intro.info.contains(document.activeElement) ? buttons[focus.i] : undefined;
      events.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
      st.kill();
      tl?.kill();
      gsap.killTweensOf(intro.desc);
      root.removeAttribute("data-3d");
      root.removeAttribute("data-focus");
      world.style.removeProperty("--w");
      world.style.removeProperty("--h");
      intro.info.hidden = true;
      intro.desc.innerHTML = descDefault;
      gsap.set([intro.info, intro.desc], { clearProps: "opacity,visibility,transform" });
      wire.style.removeProperty("opacity");
      wire.removeAttribute("d");
      items.forEach((item, i) => {
        item.style.removeProperty("visibility");
        item.style.removeProperty("transform");
        item.style.removeProperty("--veil");
        buttons[i].style.removeProperty("opacity");
        buttons[i].style.removeProperty("transform");
        sheets[i].style.removeProperty("transform");
        ["--peg-o", "--open", "--shadow"].forEach((prop) => pegs[i].style.removeProperty(prop));
      });
      focused?.focus({ preventScroll: true });
      ScrollTrigger.refresh();
    };
  }
}
