import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export function initMotion() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // hero headline: each line rises out of its mask
  gsap.from("[data-hero-line] > span", {
    yPercent: 110, duration: 1.3, ease: "expo.out", stagger: 0.09, delay: 0.1,
  });
  gsap.to("[data-hero] [data-reveal]", {
    opacity: 1, y: 0, duration: 1.1, ease: "expo.out", stagger: 0.08, delay: 0.45,
    startAt: { y: 18 },
  });

  // everything else fades up as it scrolls into view
  gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
    if (el.closest("[data-hero]")) return;
    gsap.fromTo(el, { opacity: 0, y: 28 }, {
      opacity: 1, y: 0, duration: 1.1, ease: "expo.out",
      delay: Number(el.dataset.delay ?? 0),
      scrollTrigger: { trigger: el, start: "top 88%", once: true },
    });
  });

  // subtle parallax of the constellation line art in the hero
  gsap.to("[data-lineart]", {
    yPercent: -12, ease: "none",
    scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "bottom top", scrub: true },
  });
}
