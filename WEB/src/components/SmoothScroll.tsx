"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import type Snap from "lenis/snap";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { MotionGlobalConfig } from "motion/react";
import { useIntroDone } from "@/lib/intro";
import { useReduceMotion } from "@/lib/theme";

let instance: Lenis | null = null;

/** px from the top of the window to the bottom of the pinned navbar */
export const navBottom = () => document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;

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

export default function SmoothScroll() {
  const lenis = useRef<Lenis | null>(null);
  const snap = useRef<Snap | null>(null);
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

  // "Reduce motion" from the display panel: native scrolling, motion skips straight to end states,
  // and GSAP tweens finish almost instantly (ScrollTrigger-scrubbed ones still follow the scroll)
  // Section snapping: after a wheel scroll, if you stop within about a fifth of a screen of a section's top, the page glides there
  // (just under the pinned navbar). Further than that it stays free, so tall sections are never a trap. Touch scrolling is left native.
  // "Reduce motion" turns it off.
  useEffect(() => {
    if (reduce) return;
    let off = false;
    let remove: (() => void)[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const build = () => {
      const s = snap.current;
      if (!s || off) return;
      remove.forEach((r) => r());
      const gap = navBottom() + 8;
      const y = window.scrollY;
      const targets = [...document.querySelectorAll<HTMLElement>("main > *, footer")].filter((el) => el.offsetHeight > 240 && getComputedStyle(el).position !== "fixed");
      remove = targets.map((el, i) => s.add(Math.max(0, Math.round(el.getBoundingClientRect().top + y - (i === 0 ? 0 : gap)))));
      s.resize();
    };
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(build, 400);
    };
    import("lenis/snap").then(({ default: SnapCls }) => {
      if (off || !lenis.current) return;
      snap.current = new SnapCls(lenis.current, { type: "proximity", distanceThreshold: "22%", duration: 0.9, debounce: 220 });
      build();
    });
    const ro = new ResizeObserver(later);
    ro.observe(document.body);
    window.addEventListener("load", later);
    return () => {
      off = true;
      clearTimeout(timer);
      ro.disconnect();
      window.removeEventListener("load", later);
      remove.forEach((r) => r());
      snap.current?.destroy();
      snap.current = null;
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
