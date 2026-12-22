// "Pemaparan Program Kerja": sticky stacking cards on every screen. Each card sticks below the
// navbar and the next one slides up over it; the covered card stays as it is.
// A card taller than the screen would hide its end under the next card, so it sticks higher
// instead: once its bottom edge is in view.
const GAP = 16; // px kept between a tall card's bottom and the screen edge

export function initStack(root: HTMLElement) {
  const list = root.querySelector<HTMLElement>("[data-stack-list]")!;
  const cards = [...list.children] as HTMLElement[];

  function place() {
    const base = parseFloat(getComputedStyle(list).getPropertyValue("--stick-base")) *
      parseFloat(getComputedStyle(document.documentElement).fontSize);
    for (const card of cards) {
      const h = card.firstElementChild!.getBoundingClientRect().height;
      card.style.setProperty("--stick", `${Math.min(base, innerHeight - h - GAP)}px`);
    }
  }

  let timer = 0;
  addEventListener("resize", () => { clearTimeout(timer); timer = window.setTimeout(place, 150); });
  document.fonts.ready.then(place);
  place();
}
