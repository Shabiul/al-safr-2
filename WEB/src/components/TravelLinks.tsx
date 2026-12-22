"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { BOOKING_FORMS, BOOK_TABS } from "@/data/updates";
import { sendBooking } from "@/app/(site)/actions";
import { formatDate } from "@/data/packages";
import { customFor, customKey, fieldCfg, type CustomField, type FieldCfg, type FormLabel } from "@/data/form-fields";
import { useSite } from "./ContentProvider";
import { PromoCodes } from "./SiteChrome";
import { SendOnWhatsApp } from "./WhatsApp";
import Coupon from "./Coupon";
import { navBottom, scrollToEl, snapToEl } from "./SmoothScroll";
import { Reveal, Scramble } from "./ui";

const CODES = [
  ["+91", "India"],
  ["+971", "UAE"],
  ["+92", "Pakistan"],
  ["+880", "Bangladesh"],
  ["+63", "Philippines"],
  ["+94", "Sri Lanka"],
  ["+977", "Nepal"],
  ["+966", "Saudi Arabia"],
  ["+974", "Qatar"],
  ["+44", "UK"],
  ["+1", "USA / Canada"],
];

/** hint for "Special requests" on each form; used while the CRM still has the stock hint, so a hint edited in the CRM wins everywhere */
const NOTES_HINT: Record<FormLabel, string> = {
  Flights: "Preferred airline, timings, seat or baggage needs",
  Trains: "Preferred train, seat type, luggage or accessibility needs",
  Hotels: "Bed type, floor, early check-in, dietary needs",
  Buses: "Seat preference, boarding point, luggage or any special help",
};

const PURPOSES = ["Visa application", "Onward / return travel proof", "Visa extension", "Passport renewal", "Actual travel", "Other"];
const RAIL_CLASSES = ["Any", "1st class", "2nd class"];
const ROOMS = ["1", "2", "3", "4", "5", "6"];
const MEALS = ["Room only", "Breakfast", "Half board", "Full board", "All inclusive"];
const BUS_TYPES = ["Any", "AC Sleeper", "AC Seater", "Non-AC Sleeper", "Non-AC Seater", "Volvo / Multi-axle"];

type Slide = { id: string; label: string; node: React.ReactNode };
/** today's date for the date pickers' min; read after mount because the page is prerendered (empty until then, so no min is set) */
const noop = () => () => {};
function useToday() {
  return useSyncExternalStore(noop, () => new Date().toISOString().slice(0, 10), () => "");
}
const pair = (l: string) => {
  const [name, iso = ""] = l.split("|").map((x) => x.trim());
  return { name, iso: iso.toLowerCase() };
};

/** the "Book it yourself" section: a slider with one request form each for Flights, Hotels, Buses and Trains. Every submission becomes a lead in the CRM; the forms are managed in Website content -> Booking forms */
export default function TravelLinks() {
  const site = useSite();
  const forms = { ...BOOKING_FORMS, ...site.forms };
  const nodes: Record<string, React.ReactNode> = { flights: <DummyTicket f={forms} />, hotels: <Hotel f={forms} />, buses: <Bus f={forms} />, trains: <Rail f={forms} /> };
  const slides: Slide[] = BOOK_TABS.filter((t) => forms[t.on]).map((t) => ({ id: t.id, label: t.label, node: nodes[t.id] }));

  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const ids = slides.map((s) => s.id).join();
  const go = (i: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: Math.max(0, Math.min(slides.length - 1, i)) * el.clientWidth, behavior: "smooth" });
  };
  // navbar links ("/#book-hotels") open the matching slide: straight away when arriving from another page, and via an event when already here
  useEffect(() => {
    const open = (id: string, smooth: boolean) => {
      const el = track.current;
      const i = ids.split(",").indexOf(id);
      if (!el || i < 0) return;
      el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? "smooth" : "instant" });
      // always the same frame: the Trains / Flights / Hotels / Buses tabs sit just under the pinned navbar, the form below them.
      // Images and reveal animations can still move things during the scroll, so the spot is re-checked when it lands.
      const anchor = document.getElementById("book-tabs") ?? el;
      const offset = () => -(navBottom() + 16);
      scrollToEl(anchor, offset(), () => {
        if (Math.abs(anchor.getBoundingClientRect().top + offset()) > 3) snapToEl(anchor, offset());
      });
    };
    let first: ReturnType<typeof setTimeout> | undefined;
    if (location.hash.startsWith("#book-")) first = setTimeout(() => open(location.hash.replace("#book-", ""), false), 500);
    const on = (e: Event) => open((e as CustomEvent<string>).detail, true);
    window.addEventListener("book-tab", on);
    return () => {
      clearTimeout(first);
      window.removeEventListener("book-tab", on);
    };
  }, [ids]);
  if (!slides.length) return null;

  return (
    <div className="relative isolate overflow-hidden">
      {forms.bgImage && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- CRM-managed photo, any allowed host */}
          <img src={forms.bgImage} alt="" loading="lazy" className="absolute inset-0 -z-20 size-full object-cover" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-ink/75" />
        </>
      )}
      <section id="book" className="mx-auto max-w-[88rem] px-5 py-28 md:px-10">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <Scramble className="label mb-4 block text-glow">[ ↗ ] Book it yourself</Scramble>
            <Reveal as="h2" type="words" className="text-5xl font-semibold leading-[0.9] tracking-tight md:text-7xl">
              Just need one piece of the trip?
            </Reveal>
            <p className="mt-4 text-ice/60">
              Send us a flight, hotel, bus or train request — we reply on your number — or let us handle the whole journey.
            </p>
          </div>
          {slides.length > 1 && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => go(at - 1)}
                disabled={at === 0}
                aria-label="Previous"
                className="size-11 rounded-full border border-ice/15 transition-colors enabled:hover:border-glow enabled:hover:text-glow disabled:opacity-30"
              >
                ←
              </button>
              <button
                onClick={() => go(at + 1)}
                disabled={at === slides.length - 1}
                aria-label="Next"
                className="size-11 rounded-full border border-ice/15 transition-colors enabled:hover:border-glow enabled:hover:text-glow disabled:opacity-30"
              >
                →
              </button>
            </div>
          )}
        </div>

        {slides.length > 1 && (
          <div id="book-tabs" role="tablist" className="mb-5 flex flex-wrap gap-2">
            {slides.map((s, i) => (
              <button
                key={s.id}
                role="tab"
                aria-selected={i === at}
                onClick={() => go(i)}
                className={`rounded-full border px-5 py-2 text-sm font-medium transition-colors ${i === at ? "border-glow bg-glow text-ink" : "border-ice/15 hover:border-glow"}`}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}

        <div
          ref={track}
          onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          className="flex snap-x snap-mandatory items-start overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((s) => (
            <div key={s.id} className="w-full shrink-0 snap-center">
              {s.node}
            </div>
          ))}
        </div>

        {slides.length > 1 && (
          <div className="mt-5 flex justify-center gap-2">
            {slides.map((s, i) => (
              <button
                key={s.id}
                onClick={() => go(i)}
                aria-label={`Show ${s.label}`}
                className={`h-1.5 rounded-full transition-all ${i === at ? "w-8 bg-glow" : "w-3 bg-ice/20"}`}
              />
            ))}
          </div>
        )}
        <PromoCodes inside />
        <p className="mt-6 text-xs text-ice/40">Every request goes straight to our team, who reply on the number you give.</p>
      </section>
    </div>
  );
}

/* ---------- shared form bits ---------- */

const panel = "grid gap-8 rounded-[32px] border border-ice/10 bg-night p-5 shadow-[0_20px_50px_-30px_rgba(0,0,0,.35)] md:p-8";
const opt = "[&>option]:bg-ink";

function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-ice/60">{text}</span>
      {children}
    </label>
  );
}

function Pills({ value, options, onChange }: { value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          aria-pressed={o === value}
          className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${o === value ? "border-glow bg-glow text-ink" : "border-ice/15 hover:border-glow"}`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/** adults / seniors / children steppers in a dropdown; posts adults, seniors and children */
function Pax({ seniors = true }: { seniors?: boolean }) {
  const [n, setN] = useState({ adults: 1, seniors: 0, children: 0 });
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const rows = [
    ["adults", "Adults", "12+ years", 1],
    ...(seniors ? [["seniors", "Seniors", "60+ years", 0] as const] : []),
    ["children", "Children", "0–11 years", 0],
  ] as const;
  const total = n.adults + n.seniors + n.children;
  return (
    <div ref={box} className="relative">
      {rows.map(([k]) => (
        <input key={k} type="hidden" name={k} value={n[k]} />
      ))}
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="field flex items-center justify-between text-left">
        <span>
          {total} traveller{total > 1 ? "s" : ""}
        </span>
        <span aria-hidden className="text-ice/50">
          ▾
        </span>
      </button>
      {open && (
        <div className="absolute inset-x-0 top-full z-20 mt-2 space-y-3 rounded-2xl border border-ice/15 bg-ink p-4 shadow-2xl">
          {rows.map(([k, name, hint, min]) => (
            <div key={k} className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">{name}</p>
                <p className="text-xs text-ice/50">{hint}</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label={`Fewer ${name}`}
                  onClick={() => setN({ ...n, [k]: Math.max(min, n[k] - 1) })}
                  className="size-8 rounded-full border border-ice/20 hover:border-glow"
                >
                  −
                </button>
                <span className="w-4 text-center tabular-nums">{n[k]}</span>
                <button
                  type="button"
                  aria-label={`More ${name}`}
                  onClick={() => setN({ ...n, [k]: Math.min(9, n[k] + 1) })}
                  className="size-8 rounded-full border border-ice/20 hover:border-glow"
                >
                  +
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- fields: label, hint, required and on/off come from the CRM (Website content -> Form fields) ---------- */

/** the settings of one built-in field, or null when the CRM switched it off */
function useFields() {
  const { formFields } = useSite();
  const cfg = useMemo(() => fieldCfg(formFields), [formFields]);
  return (id: string): FieldCfg | null => {
    const c = cfg.get(id);
    return c && c.enabled ? c : null;
  };
}

function Fld({ c, className, children }: { c: FieldCfg | null; className?: string; children: (c: FieldCfg) => React.ReactNode }) {
  if (!c) return null;
  return (
    <div className={className}>
      <Label text={`${c.label}${c.required ? " *" : ""}`}>{children(c)}</Label>
    </div>
  );
}

function Choice({ name, options, c, defaultValue }: { name: string; options: readonly string[]; c: FieldCfg; defaultValue?: string }) {
  return (
    <select name={name} required={c.required} defaultValue={defaultValue ?? (c.required ? options[0] : "")} className={`field ${opt}`}>
      {!c.required && <option value="">{c.placeholder || "No preference"}</option>}
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );
}

/** the team's own questions for this form and section */
function Extra({ form, section }: { form: FormLabel; section: CustomField["section"] }) {
  const list = customFor(useSite().customFields, form, section);
  if (!list.length) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {list.map((x) => {
        const name = customKey(x);
        const text = `${x.label}${x.required ? " *" : ""}`;
        if (x.type === "Checkbox")
          return (
            <label key={name} className="flex items-center gap-3 text-sm sm:col-span-2">
              <input type="checkbox" name={name} value="Yes" required={x.required} className="size-4 accent-[var(--glow)]" />
              {text}
            </label>
          );
        return (
          <div key={name} className={x.type === "Long text" ? "sm:col-span-2" : ""}>
            <Label text={text}>
              {x.type === "Long text" ? (
                <textarea name={name} rows={2} required={x.required} placeholder={x.placeholder} className="field resize-none" />
              ) : x.type === "Dropdown" ? (
                <select name={name} required={x.required} defaultValue="" className={`field ${opt}`}>
                  <option value="" disabled={x.required}>
                    {x.placeholder || "Choose…"}
                  </option>
                  {x.options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ) : (
                <input
                  name={name}
                  type={x.type === "Number" ? "number" : x.type === "Date" ? "date" : x.type === "Email" ? "email" : "text"}
                  required={x.required}
                  placeholder={x.placeholder}
                  className="field"
                />
              )}
            </Label>
          </div>
        );
      })}
    </div>
  );
}

/** the customer's own details, the same on every form */
function Contact({ form }: { form: FormLabel }) {
  const F = useFields();
  const phone = F("contact.phone")!;
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Fld c={F("contact.name")}>{(c) => <input name="name" required={c.required} placeholder={c.placeholder} autoComplete="name" className="field" />}</Fld>
        <Fld c={F("contact.email")}>{(c) => <input name="email" type="email" required={c.required} placeholder={c.placeholder} autoComplete="email" className="field" />}</Fld>
      </div>
      <div className="grid grid-cols-[8.5rem_1fr] gap-3">
        <Label text="Country code">
          <select name="code" defaultValue="+91" className={`field ${opt}`}>
            {CODES.map(([c, n]) => (
              <option key={n} value={c}>
                {n} ({c})
              </option>
            ))}
          </select>
        </Label>
        <Label text={`${phone.label} *`}>
          <input name="phone" type="tel" inputMode="tel" required placeholder={phone.placeholder} autoComplete="tel-national" className="field" />
        </Label>
      </div>
      <Extra form={form} section="Your details" />
    </div>
  );
}

/** quotation currency and special requests */
function Wishes({ form }: { form: FormLabel }) {
  const F = useFields();
  const currencies = { ...BOOKING_FORMS, ...useSite().forms }.currencies;
  return (
    <>
      <Fld c={F("contact.currency")}>{(c) => <Choice name="currency" options={currencies.length ? currencies : ["INR (₹)"]} c={c} />}</Fld>
      <Fld c={F("contact.notes")}>{(c) => <textarea name="notes" rows={2} required={c.required} placeholder={c.placeholder === "Tell us anything else we should know" || c.placeholder === "Preferred airline, timings, seats, anything else" ? NOTES_HINT[form] : c.placeholder} className="field resize-none" />}</Fld>
    </>
  );
}

const STEPS = ["Travel Details", "Traveller Info", "Preferences", "Review & Submit"];
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** what the visitor filled in, read off the steps themselves so fields added in the CRM show up too */
function summary(form: HTMLFormElement) {
  const rows: [string, string][] = [];
  form.querySelectorAll<HTMLElement>("[data-review], [data-step] label").forEach((el) => {
    if (el instanceof HTMLInputElement) {
      if (el.value) rows.push([el.dataset.review!, el.value]);
      return;
    }
    const c = el.querySelector<Control>("input:not([type=hidden]), select, textarea");
    const tick = c instanceof HTMLInputElement && c.type === "checkbox";
    const name = (tick ? el.textContent : el.querySelector("span")?.textContent)?.replace(/ \*$/, "") ?? "";
    // the traveller picker is a button with hidden inputs behind it
    const value = tick ? (c.checked ? "Yes" : "") : c ? (c.type === "date" && c.value ? formatDate(c.value) : c.value) : (el.querySelector("button span")?.textContent ?? "");
    if (value.trim()) rows.push([name, value]);
  });
  return rows;
}

/** wraps a form: honeypot, the four steps, posting, and the thank-you state. Every step stays mounted, so the post carries all fields */
function BookingForm({ kind, trip, traveller, prefs, cta, done }: { kind: "dummy" | "rail" | "hotel" | "bus"; trip: React.ReactNode; traveller: React.ReactNode; prefs: React.ReactNode; cta: string; done: string }) {
  const [state, send, pending] = useActionState(sendBooking, { ok: false });
  const coupon = useFields()("contact.coupon");
  const service = ({ dummy: "Flights", rail: "Trains", hotel: "Hotels", bus: "Buses" } as const)[kind];
  const [step, setStep] = useState(0);
  const [rows, setRows] = useState<[string, string][]>([]);
  const form = useRef<HTMLFormElement>(null);
  const last = step === STEPS.length - 1;
  const go = (i: number) => {
    if (i === STEPS.length - 1) setRows(summary(form.current!));
    setStep(i);
    // a shorter step must not leave the visitor looking below the form
    const top = form.current!;
    if (top.getBoundingClientRect().top < navBottom()) scrollToEl(top, -(navBottom() + 16));
  };
  /** moves on only when this step's fields pass the browser's own checks */
  const next = () => {
    const fields = form.current!.querySelectorAll<Control>(`[data-step="${step}"] :is(input, select, textarea)`);
    if ([...fields].every((c) => c.reportValidity())) go(step + 1);
  };
  if (state.ok)
    return (
      <div role="status" className="flex min-h-80 flex-col items-center justify-center gap-3 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-glow text-2xl text-ink">✓</span>
        <p className="text-2xl font-semibold">Request received</p>
        <p className="max-w-sm text-sm text-ice/60">{done}</p>
        <SendOnWhatsApp text={state.wa} />
      </div>
    );
  return (
    <form
      ref={form}
      // not `action=`: React would empty the fields after a refused send (e.g. a bad coupon)
      onSubmit={(e) => {
        e.preventDefault();
        if (!last) return next();
        const data = new FormData(e.currentTarget);
        startTransition(() => send(data));
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !last && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          next();
        }
      }}
      className="space-y-5"
    >
      <input type="hidden" name="kind" value={kind} />
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />

      <ol className="flex">
        {STEPS.map((name, i) => (
          <li key={name} className="relative flex-1 text-center">
            {i > 0 && <span aria-hidden className={`absolute right-1/2 top-4 h-0.5 w-full ${i <= step ? "bg-glow" : "bg-ice/15"}`} />}
            <button type="button" disabled={i >= step} onClick={() => go(i)} aria-current={i === step ? "step" : undefined} className="relative flex w-full flex-col items-center gap-1.5">
              <span className={`flex size-8 items-center justify-center rounded-full text-sm font-semibold ${i <= step ? "bg-glow text-ink" : "bg-[color-mix(in_srgb,var(--ice)_15%,var(--ink))] text-ice/60"}`}>
                {i < step ? "✓" : i + 1}
              </span>
              <span className={`text-[11px] leading-tight ${i === step ? "font-semibold" : "text-ice/50"}`}>{name}</span>
            </button>
          </li>
        ))}
      </ol>

      <div data-step="0" className={step === 0 ? "space-y-3" : "hidden"}>
        {trip}
      </div>
      <div data-step="1" className={step === 1 ? "space-y-3" : "hidden"}>
        {traveller}
      </div>
      <div data-step="2" className={step === 2 ? "space-y-3" : "hidden"}>
        {prefs}
        {coupon && <Coupon use={{ service }} label={coupon.label} placeholder={coupon.placeholder} />}
      </div>
      {last && (
        <dl className="divide-y divide-ice/10 rounded-2xl border border-ice/10 px-4 text-sm">
          {rows.map(([k, v], i) => (
            <div key={i} className="flex justify-between gap-4 py-2">
              <dt className="text-ice/60">{k}</dt>
              <dd className="min-w-0 whitespace-pre-line break-words text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      )}

      {state.error && (
        <p role="alert" className="text-sm text-sand">
          {state.error}
        </p>
      )}
      <div className="flex gap-3">
        {step > 0 && (
          <button type="button" onClick={() => go(step - 1)} className="rounded-xl border border-ice/20 px-5 py-3.5 text-sm font-semibold transition-colors hover:border-glow">
            ← Previous
          </button>
        )}
        {/* keys keep React from reusing the Next button as the submit button under the same click */}
        {last ? (
          <button key="send" disabled={pending} className="flex-1 rounded-xl bg-glow py-3.5 text-sm font-semibold text-ink transition-opacity hover:opacity-90 disabled:opacity-60">
            {pending ? "Sending…" : cta}
          </button>
        ) : (
          <button key="next" type="button" onClick={next} className="flex-1 rounded-xl bg-glow py-3.5 text-sm font-semibold text-ink transition-opacity hover:opacity-90">
            Next: {STEPS[step + 1]} →
          </button>
        )}
      </div>
    </form>
  );
}

/* ---------- dummy ticket ---------- */

type Forms = typeof BOOKING_FORMS;

function DummyTicket({ f }: { f: Forms }) {
  const today = useToday();
  const F = useFields();
  const tripOn = !!F("flights.trip");
  const [pick, setTrip] = useState("One Way");
  const trip = tripOn ? pick : "One Way";
  const [dep, setDep] = useState("");
  const classes = f.dummyClasses.length ? f.dummyClasses : ["Economy"];
  const nats = f.nationalities.length ? f.nationalities : ["Other"];
  return (
    <div className={`${panel} lg:grid-cols-[1fr_minmax(0,34rem)] lg:items-stretch`}>
      {/* photos set in the CRM take the whole column; the heading text only shows when there are none */}
      {hasPics(f.flightsImages) ? (
        <Photos list={f.flightsImages} fill />
      ) : (
        <div className="flex flex-col justify-center text-center lg:px-6">
          <p className="text-3xl font-light text-sand md:text-5xl">{f.dummyEyebrow}</p>
          <h3 className="mt-3 text-3xl font-bold leading-tight tracking-tight md:text-5xl">{f.dummyHeadline}</h3>
          <p className="mt-3 text-3xl font-bold tracking-tight text-glow md:text-5xl">{f.dummyPromise}</p>
          <p className="mt-4 text-xl font-semibold md:text-2xl">{f.dummyTag}</p>
          <div className="mx-auto mt-8 max-w-md space-y-1 text-sm text-ice/60">
            {f.dummyBlurb.split("\n").map((l, i) => (
              <p key={i} className={i === 0 ? "font-semibold text-ice" : ""}>
                {l}
              </p>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-3xl border border-ice/10 bg-ink/40 p-5 md:p-6">
        <BookingForm
          kind="dummy"
          cta={f.flightsCta}
          done="Our team will contact you on the number you gave, usually within 30 minutes."
          trip={<>
          <input type="hidden" name="trip" value={trip} data-review="Trip" />
          {tripOn && <Pills value={trip} options={["One Way", "Round Trip"]} onChange={setTrip} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <Fld c={F("flights.from")}>{(c) => <input name="from" required={c.required} placeholder={c.placeholder} autoComplete="off" className="field" />}</Fld>
            <Fld c={F("flights.to")}>{(c) => <input name="to" required={c.required} placeholder={c.placeholder} autoComplete="off" className="field" />}</Fld>
            <Fld c={F("flights.date")}>
              {(c) => <input name="date" type="date" required={c.required} min={today} value={dep} onChange={(e) => setDep(e.target.value)} className="field" />}
            </Fld>
            {trip === "Round Trip" && (
              <Fld c={F("flights.return")}>{(c) => <input name="return" type="date" required={c.required} min={dep || today} className="field" />}</Fld>
            )}
            <Fld c={F("flights.purpose")}>{(c) => <Choice name="purpose" options={PURPOSES} c={c} />}</Fld>
          </div>
          <Extra form="Flights" section="Trip details" />
          </>}
          traveller={<>
          <Contact form="Flights" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Fld c={F("flights.nationality")}>{(c) => <Choice name="nationality" options={nats} c={c} />}</Fld>
            <Fld c={F("flights.travellers")}>{() => <Pax seniors={false} />}</Fld>
            <Fld c={F("flights.passengers")} className="sm:col-span-2">
              {(c) => <textarea name="passengers" required={c.required} rows={2} placeholder={c.placeholder} className="field resize-none" />}
            </Fld>
          </div>
          </>}
          prefs={<>
          <Fld c={F("flights.class")}>{(c) => <Choice name="class" options={classes} c={c} />}</Fld>
          <Wishes form="Flights" />
          </>}
        />
      </div>
    </div>
  );
}

/* ---------- rail ---------- */

const PRODUCTS = [
  ["Train Ticket (Europe)", "Travel across Europe"],
  ["Rail Passes (Europe)", "Flexible passes for Europe"],
  ["Train Ticket (Global)", "Travel beyond Europe"],
] as const;

function Flag({ iso }: { iso: string }) {
  return iso ? (
    // eslint-disable-next-line @next/next/no-img-element -- tiny flag from flagcdn
    <img src={`https://flagcdn.com/w40/${iso}.png`} alt="" width={28} height={20} loading="lazy" className="h-5 w-7 rounded-sm object-cover" />
  ) : null;
}

function Rail({ f }: { f: Forms }) {
  const today = useToday();
  const F = useFields();
  const [p, setP] = useState(0);
  const [country, setCountry] = useState("");
  const globals = f.railCountries.map(pair);
  const passes = f.railPassCountries.map(pair);
  const nats = f.nationalities.length ? f.nationalities : ["Other"];
  const popular = F("trains.popular");
  return (
    <div className={`${panel} gap-8`}>
      <Photos list={f.trainsImages} wide />
      <div role="tablist" className="grid gap-3 md:grid-cols-3">
        {PRODUCTS.map(([name, sub], i) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={i === p}
            onClick={() => {
              setP(i);
              setCountry("");
            }}
            className={`flex items-center gap-3 rounded-2xl border px-5 py-4 text-left transition-colors ${i === p ? "border-glow bg-glow/10" : "border-ice/10 hover:border-glow/60"}`}
          >
            <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${i === p ? "border-glow" : "border-ice/30"}`}>
              {i === p && <span className="size-2.5 rounded-full bg-glow" />}
            </span>
            <span>
              <span className="block font-semibold">
                {name}
                {i === 2 && <span className="ml-2 rounded-md bg-glow px-1.5 py-0.5 align-middle text-[10px] font-bold text-ink">NEW</span>}
              </span>
              <span className="block text-xs text-ice/55">{sub}</span>
            </span>
          </button>
        ))}
      </div>

      <BookingForm
        key={p}
        kind="rail"
        cta={p === 1 ? f.trainsPassCta : f.trainsCta}
        done="Our rail desk will send you options and prices on the number you gave."
        trip={<>
        <input type="hidden" name="product" value={PRODUCTS[p][0]} data-review="Ticket type" />
        {p === 2 && popular && (
          <div className="rounded-2xl bg-ice/5 p-4">
            <p className="mb-3 text-sm font-semibold">{popular.label}</p>
            <div className="flex flex-wrap gap-2">
              {globals.map((g) => (
                <button
                  key={g.name}
                  type="button"
                  onClick={() => setCountry(g.name)}
                  aria-pressed={country === g.name}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors ${country === g.name ? "border-glow bg-glow/10" : "border-ice/15 hover:border-glow"}`}
                >
                  <Flag iso={g.iso} />
                  {g.name}
                </button>
              ))}
            </div>
            <input type="hidden" name="country" value={country} data-review="Country" />
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {p === 1 ? (
            <Fld c={F("trains.country")}>{(c) => <Choice name="country" options={passes.map((x) => x.name)} c={c} defaultValue={passes[0]?.name} />}</Fld>
          ) : (
            <>
              <Fld c={F("trains.from")}>{(c) => <input name="from" required={c.required} placeholder={c.placeholder} autoComplete="off" className="field" />}</Fld>
              <Fld c={F("trains.to")}>{(c) => <input name="to" required={c.required} placeholder={c.placeholder} autoComplete="off" className="field" />}</Fld>
            </>
          )}
          <Fld c={(() => { const c = F("trains.date"); return c && p === 1 ? { ...c, label: "Valid from" } : c; })()}>
            {(c) => <input name="date" type="date" required={c.required} min={today} className="field" />}
          </Fld>
          {p !== 1 && <Fld c={F("trains.time")}>{(c) => <input name="time" type="time" required={c.required} defaultValue="06:00" className="field" />}</Fld>}
        </div>
        <Extra form="Trains" section="Trip details" />
        </>}
        traveller={<>
        <Contact form="Trains" />
        <div className="grid gap-4 md:grid-cols-2">
          <Fld c={F("trains.nationality")}>{(c) => <Choice name="nationality" options={nats} c={c} />}</Fld>
          <Fld c={F("trains.pax")}>{() => <Pax />}</Fld>
          <Fld c={F("trains.passengers")} className="md:col-span-2">
            {(c) => <textarea name="passengers" required={c.required} rows={2} placeholder={c.placeholder} className="field resize-none" />}
          </Fld>
        </div>
        {f.railNotice && F("trains.nationality") && (
          <p className="rounded-xl border border-sand/40 bg-sand/10 px-4 py-3 text-xs text-ice/75">ⓘ {f.railNotice}</p>
        )}
        </>}
        prefs={<>
        <Fld c={F("trains.railClass")}>{(c) => <Choice name="railClass" options={RAIL_CLASSES} c={c} />}</Fld>
        <Wishes form="Trains" />
        </>}
      />
    </div>
  );
}

/* ---------- hotels ---------- */

function Hotel({ f }: { f: Forms }) {
  const today = useToday();
  const F = useFields();
  const [inn, setInn] = useState("");
  const stars = f.hotelStars.length ? f.hotelStars : ["Any"];
  return (
    <div className={`${panel} lg:grid-cols-[1fr_minmax(0,34rem)] lg:items-stretch`}>
      {/* photos set in the CRM take the whole column; the heading text only shows when there are none */}
      {hasPics(f.hotelsImages) ? (
        <Photos list={f.hotelsImages} fill />
      ) : (
        <div className="flex flex-col justify-center text-center lg:px-6">
          <p className="text-3xl font-light text-sand md:text-5xl">Need a room?</p>
          <h3 className="mt-3 text-3xl font-bold leading-tight tracking-tight md:text-5xl">Hotels, villas &amp; apartments</h3>
          <p className="mx-auto mt-6 max-w-md text-sm text-ice/60">Tell us where and when. We compare stays and send you the best options and prices.</p>
        </div>
      )}
      <div className="rounded-3xl border border-ice/10 bg-ink/40 p-5 md:p-6">
        <BookingForm
          kind="hotel"
          cta={f.hotelsCta}
          done="Our team will send hotel options and prices on the number you gave."
          trip={<>
          <div className="grid gap-4 sm:grid-cols-2">
            <Fld c={F("hotels.to")} className="sm:col-span-2">
              {(c) => <input name="to" required={c.required} placeholder={c.placeholder} autoComplete="off" className="field" />}
            </Fld>
            <Fld c={F("hotels.date")}>
              {(c) => <input name="date" type="date" required={c.required} min={today} value={inn} onChange={(e) => setInn(e.target.value)} className="field" />}
            </Fld>
            <Fld c={F("hotels.return")}>{(c) => <input name="return" type="date" required={c.required} min={inn || today} className="field" />}</Fld>
            <Fld c={F("hotels.rooms")}>{(c) => <Choice name="rooms" options={ROOMS} c={c} />}</Fld>
          </div>
          <Extra form="Hotels" section="Trip details" />
          </>}
          traveller={<>
          <Contact form="Hotels" />
          <Fld c={F("hotels.guests")}>{() => <Pax seniors={false} />}</Fld>
          </>}
          prefs={<>
          <div className="grid gap-4 sm:grid-cols-2">
            <Fld c={F("hotels.class")}>{(c) => <Choice name="class" options={stars} c={c} />}</Fld>
            <Fld c={F("hotels.meals")}>{(c) => <Choice name="meals" options={MEALS} c={c} />}</Fld>
          </div>
          <Wishes form="Hotels" />
          </>}
        />
      </div>
    </div>
  );
}

/* ---------- buses ---------- */

function Bus({ f }: { f: Forms }) {
  const today = useToday();
  const F = useFields();
  return (
    <div className={`${panel} lg:grid-cols-[1fr_minmax(0,34rem)] lg:items-stretch`}>
      {/* photos set in the CRM take the whole column; the heading text only shows when there are none */}
      {hasPics(f.busesImages) ? (
        <Photos list={f.busesImages} fill />
      ) : (
        <div className="flex flex-col justify-center text-center lg:px-6">
          <p className="text-3xl font-light text-sand md:text-5xl">Going by road?</p>
          <h3 className="mt-3 text-3xl font-bold leading-tight tracking-tight md:text-5xl">Intercity &amp; overnight buses</h3>
          <p className="mx-auto mt-6 max-w-md text-sm text-ice/60">Give us the route and the day. We find the seats and confirm with you.</p>
        </div>
      )}
      <div className="rounded-3xl border border-ice/10 bg-ink/40 p-5 md:p-6">
        <BookingForm
          kind="bus"
          cta={f.busesCta}
          done="Our team will confirm bus options and fares on the number you gave."
          trip={<>
          <div className="grid gap-4 sm:grid-cols-2">
            <Fld c={F("buses.from")}>{(c) => <input name="from" required={c.required} placeholder={c.placeholder} autoComplete="off" className="field" />}</Fld>
            <Fld c={F("buses.to")}>{(c) => <input name="to" required={c.required} placeholder={c.placeholder} autoComplete="off" className="field" />}</Fld>
            <Fld c={F("buses.date")}>{(c) => <input name="date" type="date" required={c.required} min={today} className="field" />}</Fld>
            <Fld c={F("buses.pickup")}>{(c) => <input name="pickup" required={c.required} placeholder={c.placeholder} autoComplete="off" className="field" />}</Fld>
          </div>
          <Extra form="Buses" section="Trip details" />
          </>}
          traveller={<>
          <Contact form="Buses" />
          <Fld c={F("buses.pax")}>{() => <Pax seniors={false} />}</Fld>
          </>}
          prefs={<>
          <Fld c={F("buses.busType")}>{(c) => <Choice name="busType" options={BUS_TYPES} c={c} />}</Fld>
          <Wishes form="Buses" />
          </>}
        />
      </div>
    </div>
  );
}

/* ---------- photos beside the forms (CRM: Booking forms -> photos) ---------- */

const hasPics = (list: string[] | undefined) => !!list?.some(Boolean);

function Photos({ list, wide = false, fill = false }: { list: string[] | undefined; wide?: boolean; fill?: boolean }) {
  const pics = (list ?? []).filter(Boolean);
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (pics.length < 2) return;
    const id = setInterval(() => setAt((n) => (n + 1) % pics.length), 4500);
    return () => clearInterval(id);
  }, [pics.length]);
  if (!pics.length) return null;
  return (
    <div className={`relative overflow-hidden rounded-3xl bg-ice/5 ${fill ? "h-56 sm:h-72 lg:h-auto lg:min-h-[26rem]" : wide ? "aspect-[16/7] md:aspect-[21/5]" : "mx-auto mt-8 aspect-[16/9] w-full max-w-md"}`}>
      {pics.map((src, i) => (
        <Image
          key={src + i}
          src={src}
          alt=""
          fill
          sizes={wide ? "(min-width: 1024px) 1300px, 100vw" : "(min-width: 1024px) 700px, 100vw"}
          className={`object-cover transition-opacity duration-1000 ${i === at % pics.length ? "opacity-100" : "opacity-0"}`}
        />
      ))}
      {pics.length > 1 && (
        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
          {pics.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setAt(i)}
              aria-label={`Show photo ${i + 1}`}
              className={`h-1.5 rounded-full transition-all ${i === at % pics.length ? "w-6 bg-white" : "w-1.5 bg-white/60"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
