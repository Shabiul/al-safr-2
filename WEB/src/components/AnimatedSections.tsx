"use client";

import { useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { gsap, useGSAP } from "@/lib/gsap";
import { useSite } from "./ContentProvider";

/** Four columns of trip photos sliding past each other on scroll, with a pinned statement in the middle. */
export function PhotoWall() {
  const { packages } = useSite();
  const root = useRef<HTMLElement>(null);
  const columns = useMemo(() => {
    const imgs = packages.map((p) => ({ src: p.image, alt: `${p.place}, ${p.country}`, slug: p.slug }));
    return [0, 1, 2, 3].map((c) => [...imgs.filter((_, i) => i % 4 === c), ...imgs.filter((_, i) => i % 4 === c)].slice(0, 7));
  }, [packages]);
  const countries = new Set(packages.map((p) => p.country)).size;

  useGSAP(
    () => {
      gsap.utils.toArray<HTMLElement>("[data-col-wall]").forEach((col, i) => {
        gsap.fromTo(
          col,
          { yPercent: i % 2 ? -30 : 0 },
          { yPercent: i % 2 ? 0 : -30, ease: "none", scrollTrigger: { trigger: root.current, start: "top bottom", end: "bottom top", scrub: 0.6 } },
        );
      });
      gsap.from("[data-wall-text] > *", { y: 60, opacity: 0, stagger: 0.12, duration: 1.2, ease: "expo.out", scrollTrigger: { trigger: root.current, start: "top 60%" } });
    },
    { scope: root },
  );

  return (
    <section ref={root} id="collection" className="relative h-[130vh] overflow-hidden">
      <div className="absolute inset-0 grid grid-cols-2 gap-3 px-3 md:grid-cols-4 md:gap-4 md:px-4 [mask-image:linear-gradient(transparent,#000_15%,#000_85%,transparent)]">
        {columns.map((col, i) => (
          <div key={i} data-col-wall className={`flex flex-col gap-3 md:gap-4 ${i > 1 ? "hidden md:flex" : ""}`}>
            {col.map((im, k) => (
              <Link key={k} href={`/packages/${im.slug}`} className="group relative aspect-[3/4] shrink-0 overflow-hidden rounded-3xl">
                <Image src={im.src} alt={im.alt} fill sizes="(max-width: 768px) 50vw, 25vw" className="object-cover transition-transform duration-700 group-hover:scale-110" />
              </Link>
            ))}
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--ink)_92%,transparent)_0%,color-mix(in_srgb,var(--ink)_60%,transparent)_35%,transparent_70%)]" />
      <div data-wall-text className="pointer-events-none sticky top-0 flex h-screen flex-col items-center justify-center px-6 text-center">
        <p className="label mb-6 text-glow">[ ◎ ] The collection</p>
        <p className="font-wide text-[9vw] font-extrabold uppercase leading-[0.9] tracking-[-0.03em] sm:text-6xl md:text-8xl">
          {packages.length} journeys.
          <br />
          <span className="text-glow">{countries} countries.</span>
          <br />
          One desk.
        </p>
        <Link href="/packages" className="label pointer-events-auto mt-10 rounded-full bg-ice px-7 py-4 text-ink transition-colors hover:bg-glow">
          Browse every tour →
        </Link>
      </div>
    </section>
  );
}
