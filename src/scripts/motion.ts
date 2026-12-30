import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export function initMotion() {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const progress = document.querySelector<HTMLElement>("[data-journey-progress]");
  if (progress) gsap.to(progress, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: reduced ? true : 0.35 } });
  if (reduced) return;

  // hero headline: each line rises out of its mask
  gsap.from("[data-hero-line] > span", {
    yPercent: 105, duration: 1.1, ease: "expo.out", stagger: 0.09, delay: 0.05,
  });
  gsap.fromTo("[data-hero] [data-reveal]", { opacity: 0, y: 18 }, {
    opacity: 1, y: 0, duration: 0.85, ease: "expo.out", stagger: 0.08, delay: 0.3,
  });

  // everything else fades up as it scrolls into view
  gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
    if (el.closest("[data-hero]")) return;
    gsap.fromTo(el, { opacity: 0, y: 20 }, {
      opacity: 1, y: 0, duration: 0.7, ease: "power3.out",
      delay: Math.min(Number(el.dataset.delay ?? 0), 0.2),
      scrollTrigger: { trigger: el, start: "top 92%", once: true },
    });
  });

  // subtle parallax of the constellation line art in the hero
  gsap.to("[data-lineart]", {
    yPercent: -12, ease: "none",
    scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "bottom top", scrub: 0.65 },
  });
  const closing = document.querySelector<HTMLElement>("[data-closing]");
  if (closing) gsap.fromTo(closing.querySelector(".closing-emblem"), { scale: 0.75, rotation: -10, y: 36 }, { scale: 1, rotation: 0, y: 0, ease: "none", scrollTrigger: { trigger: closing, start: "top bottom", end: "center center", scrub: 0.7 } });
}
