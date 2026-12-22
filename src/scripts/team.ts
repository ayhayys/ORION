// "Anggota": one division at a time swaps in place, like a product carousel.
// Switching division changes the background tone, title, motto, member chips,
// floating decor and the photo; chips (desktop) and arrows (phone) switch the member.
import gsap from "gsap";

const AUTOPLAY_MS = 6500;

export function initTeam(root: HTMLElement) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const qa = <T extends Element = HTMLElement>(sel: string) => [...root.querySelectorAll<T>(sel)];
  const tabs = qa<HTMLButtonElement>("[data-division]");
  const counter = q("[data-team-count]")!;
  const stage = q("[data-team-stage]")!;
  // division data rides on the tabs (content comes from the CMS at build time)
  const divisions = tabs.map((t) => ({
    id: t.dataset.id!, bg: t.dataset.bg!, glow: t.dataset.glow!,
    members: t.dataset.members!.split(" ").map((slug) => ({ slug })),
  }));

  // every member in order, so the arrows can walk across divisions
  const everyone = divisions.flatMap((d, di) => d.members.map((m) => ({ slug: m.slug, div: di })));
  let div = 0;
  let member = divisions[0].members[0].slug;

  /** Show `next` (and hide whatever is active in the same group). */
  function swap(group: string, id: string, enter?: (el: HTMLElement) => void) {
    const next = q(`[${group}="${id}"]`);
    const prev = q(`[${group}][data-active]`);
    if (!next || next === prev) return;
    prev?.removeAttribute("data-active");
    next.setAttribute("data-active", "");
    if (reduced) return;
    if (prev) gsap.to(prev, { autoAlpha: 0, duration: 0.3, ease: "power2.out", overwrite: true });
    gsap.fromTo(next, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6, ease: "power2.out", overwrite: true });
    enter?.(next);
  }

  function showMember(slug: string) {
    if (slug === member && q(`[data-photo="${slug}"][data-active]`)) return;
    member = slug;
    const prevPhoto = q("[data-photo][data-active]");
    const nextPhoto = q(`[data-photo="${slug}"]`)!;
    prevPhoto?.removeAttribute("data-active");
    nextPhoto.setAttribute("data-active", "");
    if (!reduced) {
      if (prevPhoto) gsap.to(prevPhoto, { autoAlpha: 0, y: 30, duration: 0.35, ease: "power2.in", overwrite: true });
      gsap.fromTo(nextPhoto, { autoAlpha: 0, y: 70, scale: 0.96 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 1.1, delay: 0.15, ease: "expo.out", overwrite: true });
    }
    swap("data-info", slug, (el) => gsap.from(el.children, { y: 14, duration: 0.7, stagger: 0.06, ease: "expo.out" }));
    swap("data-mhead", slug, (el) => gsap.from(el.children, { y: 12, duration: 0.7, stagger: 0.06, ease: "expo.out" }));
    qa<HTMLButtonElement>("[data-member]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.member === slug)));
  }

  function showDivision(i: number, focusTab = false, slug?: string) {
    i = (i + divisions.length) % divisions.length;
    if (i === div && q(`[data-title="${divisions[i].id}"][data-active]`)) {
      if (slug) showMember(slug);
      return;
    }
    div = i;
    const d = divisions[div];
    root.style.setProperty("--team-bg", d.bg);
    root.style.setProperty("--team-glow", d.glow);
    counter.textContent = String(div + 1).padStart(2, "0");
    tabs.forEach((t, j) => {
      t.setAttribute("aria-selected", String(j === div));
      t.tabIndex = j === div ? 0 : -1;
    });
    if (focusTab) tabs[div].focus();

    swap("data-title", d.id, (el) => gsap.from(el.querySelectorAll("[data-line]"), {
      yPercent: 110, duration: 1, stagger: 0.08, ease: "expo.out",
    }));
    swap("data-desc", d.id);
    swap("data-motto", d.id, (el) => gsap.from(el, { y: 16, duration: 0.8, ease: "expo.out" }));
    swap("data-chips", d.id, (el) => gsap.from(el.children, { y: 12, autoAlpha: 0, duration: 0.6, stagger: 0.05, ease: "expo.out" }));
    swap("data-decor", d.id, (el) => gsap.from(el.children, {
      autoAlpha: 0, scale: 0.3, x: () => gsap.utils.random(-60, 60), y: () => gsap.utils.random(-40, 40),
      duration: 1.2, stagger: 0.05, ease: "expo.out",
    }));
    showMember(slug ?? d.members[0].slug);
  }

  /** Next / previous member across all divisions (phone arrows and swipe). */
  function step(by: number) {
    const at = everyone.findIndex((p) => p.slug === member);
    const next = everyone[(at + by + everyone.length) % everyone.length];
    showDivision(next.div, false, next.slug);
  }

  // ---------- input ----------
  let userTookOver = false;
  const takeOver = () => { userTookOver = true; };
  tabs.forEach((t, j) => t.addEventListener("click", () => { takeOver(); showDivision(j); }));
  root.querySelector('[role="tablist"]')!.addEventListener("keydown", (e) => {
    const k = (e as KeyboardEvent).key;
    if (k !== "ArrowRight" && k !== "ArrowLeft") return;
    e.preventDefault();
    takeOver();
    showDivision(div + (k === "ArrowRight" ? 1 : -1), true);
  });
  qa<HTMLButtonElement>("[data-member]").forEach((b) => b.addEventListener("click", () => { takeOver(); showMember(b.dataset.member!); }));
  qa<HTMLButtonElement>("[data-step]").forEach((b) => b.addEventListener("click", () => { takeOver(); step(Number(b.dataset.step)); }));

  // swipe on the photo (phones)
  let sx = 0;
  stage.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 50) { takeOver(); step(dx < 0 ? 1 : -1); }
  });

  // floating decor drifts with the pointer (depth = how far)
  if (!reduced) {
    const floats = qa("[data-depth]");
    root.addEventListener("pointermove", (e) => {
      const r = root.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      floats.forEach((f) => {
        const d = Number(f.dataset.depth);
        gsap.to(f, { x: px * 40 * d, y: py * 30 * d, duration: 1.2, ease: "power3.out", overwrite: "auto" });
      });
    });
  }

  // ---------- autoplay (desktop): only while visible, not hovered, and until the visitor takes over ----------
  // phones stack text under the photo, so switching on its own would change what is being read
  if (!reduced && matchMedia("(min-width: 1024px)").matches) {
    let visible = false, hover = false;
    new IntersectionObserver(([e]) => { visible = e.intersectionRatio > 0.5; }, { threshold: [0, 0.5, 1] }).observe(root);
    root.addEventListener("pointerenter", () => { hover = true; });
    root.addEventListener("pointerleave", () => { hover = false; });
    setInterval(() => {
      if (visible && !hover && !userTookOver && !document.hidden) showDivision(div + 1);
    }, AUTOPLAY_MS);
  }
}
