"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { MotionGlobalConfig } from "motion/react";
import { useIntroDone } from "@/lib/intro";
import { useReduceMotion } from "@/lib/theme";

let instance: Lenis | null = null;

/** px from the top of the window to the bottom of the pinned navbar.
 *  Layout position, not getBoundingClientRect: the bar slides in after the intro, and a spot measured mid-slide stays wrong. */
export const navBottom = () => {
  const h = document.querySelector("header");
  return h ? h.offsetTop + h.offsetHeight : 0;
};

/** smooth-scroll to an element through Lenis (a plain window.scrollTo gets overridden by it) */
export const scrollToEl = (el: HTMLElement, offset = 0, onComplete?: () => void) => instance?.scrollTo(el, { offset, duration: 1.4, onComplete });

/** jump straight there, no animation (used to correct a landing spot after the layout moved) */
/** the logo's click on the home page: glide back to the hero and drop any #… from the address */
export const toTop = (e: { preventDefault: () => void }) => {
  if (location.pathname !== "/") return;
  e.preventDefault();
  history.replaceState(history.state, "", "/");
  if (instance) instance.scrollTo(0, { duration: 1.4 });
  else window.scrollTo({ top: 0, behavior: "smooth" });
};

export const snapToEl = (el: HTMLElement, offset = 0) => instance?.scrollTo(el, { offset, immediate: true, force: true });

/** where one step from `y` lands: the next (or previous) section top, just under the navbar.
 *  null = leave the gesture alone: inside a section taller than the screen the page scrolls normally until that section's end (or start) is on screen. */
function nextStop(y: number, dir: number, gap: number, max: number) {
  const secs = [...document.querySelectorAll<HTMLElement>("main > *, footer")]
    .filter((el) => el.offsetHeight > 240 && getComputedStyle(el).position !== "fixed")
    .map((el) => {
      const top = Math.round(el.getBoundingClientRect().top + y - gap);
      return { top: Math.min(max, Math.max(0, top)), bottom: top + el.offsetHeight + gap };
    })
    .sort((a, b) => a.top - b.top);
  const i = secs.findLastIndex((v) => v.top <= y + 10);
  const here = secs[Math.max(0, i)];
  if (dir > 0) {
    if (here.bottom - (y + window.innerHeight) > 40) return null; // more of this section below
    return secs.find((v) => v.top > y + 10)?.top ?? (y < max - 2 ? max : null);
  }
  if (y - here.top > 10) return null; // more of this section above
  return secs.findLast((v) => v.top < y - 10)?.top ?? null;
}

/** places where a wheel or swipe means something else: a field being typed in, a menu, a box with its own scrollbar */
function leftAlone(target: EventTarget | null, dir: number) {
  if (document.activeElement?.matches("input:not([type=checkbox]):not([type=radio]), textarea, select")) return true;
  if (!(target instanceof Element)) return false;
  if (target.closest("[data-lenis-prevent]")) return true;
  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
    if (dir > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
  }
  return false;
}

export default function SmoothScroll() {
  const lenis = useRef<Lenis | null>(null);
  const introDone = useIntroDone();
  const pathname = usePathname();
  const reduce = useReduceMotion();

  useEffect(() => {
    const l = new Lenis({ autoRaf: false, lerp: 0.09, anchors: true });
    lenis.current = instance = l;
    l.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => l.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      l.destroy();
    };
  }, []);

  // Home page: one wheel / swipe / arrow key = one section. Every section starts just under the navbar; a section longer than
  // the screen scrolls normally until its end is on screen, so nothing is skipped or shrunk. Typing in a field, inner scrollers and sideways swipes are
  // left alone, and "Reduce motion" turns the whole thing off (native scrolling).
  useEffect(() => {
    if (reduce || pathname !== "/") return;
    const root = document.documentElement;
    root.classList.add("stepping"); // globals.css: short sections fill the screen
    const refresh = setTimeout(() => ScrollTrigger.refresh(), 300);
    let busy = false;
    let lastWheel = 0;
    let lastStep = 0;
    let start: { x: number; y: number; done: boolean; mine: boolean | null } | null = null;

    /** where this gesture goes, or null when it should scroll the page normally */
    const target = (dir: number) => {
      const l = lenis.current;
      return !l || l.isStopped ? null : nextStop(window.scrollY, dir, navBottom() + 8, l.limit);
    };
    const step = (to: number) => {
      const l = lenis.current;
      if (!l || busy) return;
      busy = true;
      lastStep = Date.now();
      const free = () => (busy = false);
      l.scrollTo(to, { duration: 0.9, lock: true, force: true, onComplete: free });
      setTimeout(free, 1300); // onComplete never fires if something else takes over the scroll
    };
    const block = (e: Event) => {
      e.preventDefault();
      e.stopPropagation(); // Lenis listens further up and would scroll as well
    };
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || leftAlone(e.target, e.deltaY)) return;
      const now = Date.now();
      // the jump and the trackpad's trailing flick must not scroll on into the next section
      if (busy || now - lastStep < 1100) return block(e);
      const to = target(Math.sign(e.deltaY));
      if (to === null) return;
      block(e);
      // a trackpad keeps sending for a second after one flick: wait for a pause
      const fresh = now - lastWheel > 180 || now - lastStep > 1400;
      lastWheel = now;
      if (fresh) step(to);
    };
    const touchstart = (e: TouchEvent) => {
      start = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, done: false, mine: null } : null;
    };
    const touchmove = (e: TouchEvent) => {
      if (!start || e.touches.length > 1) return;
      const dx = start.x - e.touches[0].clientX;
      const dy = start.y - e.touches[0].clientY;
      // decided on the first move: once the browser starts scrolling it cannot be taken back
      if (start.mine === null) start.mine = Math.abs(dy) >= Math.abs(dx) && !leftAlone(e.target, dy) && (busy || target(Math.sign(dy)) !== null);
      if (!start.mine) return;
      block(e);
      if (!start.done && Math.abs(dy) > 40) {
        start.done = true;
        const to = target(Math.sign(dy));
        if (to !== null) step(to);
      }
    };
    const key = (e: KeyboardEvent) => {
      const dir = e.key === "PageDown" || e.key === "ArrowDown" || (e.key === " " && !e.shiftKey) ? 1 : e.key === "PageUp" || e.key === "ArrowUp" || e.key === " " ? -1 : 0;
      if (!dir || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.("input, textarea, select, button, a, [role=menu]")) return;
      const to = target(dir);
      if (to === null) return;
      e.preventDefault();
      step(to);
    };

    const opts = { capture: true, passive: false } as const;
    window.addEventListener("wheel", wheel, opts);
    window.addEventListener("touchstart", touchstart, opts);
    window.addEventListener("touchmove", touchmove, opts);
    window.addEventListener("keydown", key);
    return () => {
      clearTimeout(refresh);
      root.classList.remove("stepping");
      window.removeEventListener("wheel", wheel, opts);
      window.removeEventListener("touchstart", touchstart, opts);
      window.removeEventListener("touchmove", touchmove, opts);
      window.removeEventListener("keydown", key);
    };
  }, [reduce, pathname]);

  useEffect(() => {
    if (lenis.current) lenis.current.options.smoothWheel = !reduce;
    MotionGlobalConfig.skipAnimations = reduce;
    gsap.globalTimeline.timeScale(reduce ? 20 : 1);
  }, [reduce]);

  useEffect(() => {
    if (introDone) lenis.current?.start();
    else lenis.current?.stop();
  }, [introDone]);

  useEffect(() => {
    lenis.current?.scrollTo(0, { immediate: true, force: true });
    // new page = new layout heights
    const id = setTimeout(() => ScrollTrigger.refresh(), 200);
    return () => clearTimeout(id);
  }, [pathname]);

  return null;
}
