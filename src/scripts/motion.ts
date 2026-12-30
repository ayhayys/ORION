import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export function initMotion() {
  const progress = document.querySelector<HTMLElement>("[data-journey-progress]");
  if (progress) gsap.to(progress, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: true } });

  gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", (context) => {
    const title = document.getElementById("hero-title");
    if (title && title.getBoundingClientRect().top < innerHeight) {
      const unmask = () => title.removeAttribute("data-entering");
      title.setAttribute("data-entering", "");
      gsap.from("[data-hero-line] > span", {
        yPercent: 112, duration: 1.1, ease: "expo.out", stagger: 0.09, clearProps: "transform",
        onComplete: unmask, onInterrupt: unmask,
      });
      gsap.fromTo("[data-hero] [data-reveal]", { opacity: 0, y: 18 }, {
        opacity: 1, y: 0, duration: 0.85, ease: "expo.out", stagger: 0.08, delay: 0.2,
        clearProps: "opacity,transform",
      });
    }

    const reveal = context.add("reveal", (el: HTMLElement) => {
      gsap.fromTo(el, { opacity: .45, y: 12 }, {
        opacity: 1, y: 0, duration: .46, ease: "power2.out", clearProps: "opacity,transform",
      });
    });
    gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
      if (el.closest("[data-hero]") || el.getBoundingClientRect().top < innerHeight * .92) return;
      ScrollTrigger.create({ trigger: el, start: "top 94%", once: true, onEnter: () => {
        if (el.getBoundingClientRect().top >= innerHeight * .15 && !el.contains(document.activeElement)) reveal(el);
      }});
    });

    gsap.to("[data-lineart]", {
      yPercent: -12, ease: "none",
      scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "bottom top", scrub: 0.65 },
    });
    const closing = document.querySelector<HTMLElement>("[data-closing]");
    if (closing) gsap.fromTo(closing.querySelector(".closing-emblem"), { scale: 0.75, rotation: -10, y: 36 },
      { scale: 1, rotation: 0, y: 0, ease: "none", scrollTrigger: { trigger: closing, start: "top bottom", end: "center center", scrub: 0.7 } });
    return () => title?.removeAttribute("data-entering");
  });
}
