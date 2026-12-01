"use server";

import { createLead } from "@/lib/crm";
import { getContent } from "@/lib/content";
import { BOOKING_FORMS, promoScope, promoValid, type PromoUse } from "@/data/updates";
import { customFor, customKey, fieldCfg } from "@/data/form-fields";

/** wa = pre-written WhatsApp message the visitor can send to the team right after submitting */
export type EnquiryState = { ok: boolean; error?: string; wa?: string };

const waText = (id: string, lines: (string | false | undefined)[]) =>
  ["Hi Al-Safar, I just sent an enquiry on your website.", ...lines.filter(Boolean), `Ref: ${id.slice(0, 8)}`].join("\n");

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (f: FormData, k: string, max: number) =>
  String(f.get(k) ?? "")
    .trim()
    .slice(0, max);

/** the visitor's coupon, checked against the CRM's promo codes; returns the note line for the lead, or an error */
async function coupon(f: FormData, use: PromoUse): Promise<{ line?: string; error?: string; data?: { code: string; discount: string; usedOn: string } }> {
  const c = text(f, "coupon", 30).toUpperCase();
  if (!c) return {};
  const { promos, packages } = await getContent();
  const p = promos.find((x) => x.code.toUpperCase() === c);
  // a switched-off code answers exactly like an unknown one
  if (!p || p.active === false) return { error: "That coupon code isn't valid. Check it, or leave the box empty." };
  if (p.endsAt && new Date(p.endsAt).getTime() < Date.now()) return { error: "That coupon code has expired. Leave the box empty to send without it." };
  if (!promoValid(p, use)) return { error: `That coupon code can't be used here. ${promoScope(p, (s) => packages.find((x) => x.slug === s)?.title)}.` };
  return { line: `Coupon: ${p.code} (${p.off || p.title})`, data: { code: p.code.toUpperCase(), discount: p.off || p.title, usedOn: "service" in use ? use.service : "Package" } };
}

const PHONE = /^[0-9 ()-]{6,18}$/;
const CODE = /^\+\d{1,4}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** public: the Flights / Hotels / Buses / Trains forms in "Book it yourself"; the request lands in the CRM as a lead with every field in the notes */
export async function sendBooking(_: EnquiryState, f: FormData): Promise<EnquiryState> {
  if (text(f, "website", 200)) return { ok: true };
  const kind = text(f, "kind", 10);
  if (kind !== "dummy" && kind !== "rail" && kind !== "hotel" && kind !== "bus")
    return { ok: false, error: "Something went wrong. Please reload and try again." };
  const content = await getContent();
  const cfg = fieldCfg(content.formFields);
  const form = ({ dummy: "flights", rail: "trains", hotel: "hotels", bus: "buses" } as const)[kind];
  const label = ({ dummy: "Flights", rail: "Trains", hotel: "Hotels", bus: "Buses" } as const)[kind];
  const passOnly = kind === "rail" && text(f, "product", 40).startsWith("Rail Passes");
  const roundTrip = text(f, "trip", 20) === "Round Trip";
  /** a field the visitor actually saw: switched on in the CRM and part of the option they picked */
  const shown = (id: string) => {
    const c = cfg.get(id);
    if (!c?.enabled) return null;
    if (id === "flights.return" && !roundTrip) return null;
    if (id === "trains.country" && !passOnly) return null;
    if (["trains.from", "trains.to", "trains.time", "trains.popular"].includes(id) && passOnly) return null;
    if (id === "trains.popular") return null; // optional quick picks
    return c;
  };
  // required fields follow the CRM (Website content -> Form fields); steppers, coupon and phone are checked on their own
  for (const c of cfg.values()) {
    if (c.form !== form && c.form !== "contact") continue;
    const s = shown(c.id);
    if (!s?.required || ["adults", "coupon", "trip", "phone"].includes(s.name)) continue;
    if (!text(f, s.name, 600)) return { ok: false, error: `Please fill in: ${s.label}.` };
  }
  const val = (id: string, name: string, max: number) => (shown(id) ? text(f, name, max) : "");
  const name = val("contact.name", "name", 100);
  const email = val("contact.email", "email", 200).toLowerCase();
  if (email && !EMAIL.test(email)) return { ok: false, error: "That email doesn't look right." };
  const code = text(f, "code", 6);
  const phone = text(f, "phone", 20);
  if (!CODE.test(code) || !PHONE.test(phone)) return { ok: false, error: "Please enter a valid mobile number." };
  const from = val(`${form}.from`, "from", 80);
  const to = val(`${form}.to`, "to", 80);
  const date = val(`${form}.date`, "date", 10);
  if (date && !DATE.test(date)) return { ok: false, error: "Please choose a valid date." };
  const back = val(`${form}.return`, "return", 10);
  if (back && (!DATE.test(back) || (date && back < date))) return { ok: false, error: "The return / check-out date must be after the first date." };
  const passengers = val(`${form}.passengers`, "passengers", 600)
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean)
    .join(", ");
  const adults = Math.min(20, Math.max(1, Math.round(Number(f.get("adults"))) || 1));
  const others = Math.min(20, Math.max(0, Math.round(Number(f.get("seniors"))) || 0)) + Math.min(20, Math.max(0, Math.round(Number(f.get("children"))) || 0));
  const rows: [string, string][] =
    kind === "hotel"
      ? [
          ["Stay in", to],
          ["Check-in", date],
          ["Check-out", back],
          ["Hotel class", val("hotels.class", "class", 30)],
          ["Rooms", val("hotels.rooms", "rooms", 2)],
          ["Meals", val("hotels.meals", "meals", 30)],
        ]
      : kind === "bus"
        ? [
            ["From", from],
            ["To", to],
            ["Travel date", date],
            ["Bus type", val("buses.busType", "busType", 40)],
            ["Pickup point", val("buses.pickup", "pickup", 120)],
          ]
        : kind === "dummy"
          ? [
              ["Trip", val("flights.trip", "trip", 20)],
              ["From", from],
              ["To", to],
              ["Departure", date],
              ["Return", back],
              ["Class", val("flights.class", "class", 30)],
              ["Purpose", val("flights.purpose", "purpose", 60)],
              ["Nationality", val("flights.nationality", "nationality", 40)],
              ["Passengers", passengers],
            ]
          : [
              ["Rail product", text(f, "product", 40)],
              ["Country", text(f, "country", 80)],
              ["From", from],
              ["To", to],
              ["Date", `${date} ${val("trains.time", "time", 5)}`.trim()],
              ["Nationality", val("trains.nationality", "nationality", 40)],
              ["Travel class", val("trains.railClass", "railClass", 20)],
              ["Passengers", passengers],
            ];
  // the team's own questions for this form
  for (const x of customFor(content.customFields, label)) {
    let v = text(f, customKey(x), 1000);
    if (x.type === "Checkbox") v = v ? "Yes" : "";
    if (!v) {
      if (x.required) return { ok: false, error: `Please fill in: ${x.label}.` };
      continue;
    }
    const bad =
      (x.type === "Number" && !Number.isFinite(Number(v))) ||
      (x.type === "Date" && !DATE.test(v)) ||
      (x.type === "Email" && !EMAIL.test(v)) ||
      (x.type === "Dropdown" && !x.options.includes(v));
    if (bad) return { ok: false, error: `Please check: ${x.label}.` };
    rows.push([x.label, v]);
  }
  const cp = shown("contact.coupon") ? await coupon(f, { service: label }) : {};
  if (cp.error) return { ok: false, error: cp.error };
  const cur = val("contact.currency", "currency", 20);
  if (cur) {
    if (!{ ...BOOKING_FORMS, ...content.forms }.currencies.includes(cur)) return { ok: false, error: "Please choose a valid quotation currency." };
    rows.push(["Quotation currency", cur]);
  }
  const extra = val("contact.notes", "notes", 2000);
  if (extra) rows.push(["Special requests", extra]);
  const lead = await createLead({
    name: name || `${label} request`,
    email,
    phone: `${code} ${phone}`,
    source: ({ dummy: "Dummy ticket form", rail: "Rail form", hotel: "Hotel form", bus: "Bus form" } as const)[kind],
    packageSlug: null,
    departure: date || "Flexible",
    travellers: Math.min(50, adults + others),
    notes: [...rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), ...(cp.line ? [cp.line] : [])].join("\n"),
    coupon: cp.data,
  });
  return { ok: true, wa: waText(lead.id, [name && `Name: ${name}`, `Service: ${label}`, ...rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`)]) };
}

/** public: the package page's enquiry form posts here and the lead lands in the CRM */
export async function sendEnquiry(_: EnquiryState, f: FormData): Promise<EnquiryState> {
  // bots fill the hidden "website" field; pretend it worked
  if (text(f, "website", 200)) return { ok: true };
  const name = text(f, "name", 100);
  const email = text(f, "email", 200).toLowerCase();
  const travellers = Math.round(Number(f.get("travellers")));
  if (!name) return { ok: false, error: "Please add your name." };
  if (!EMAIL.test(email)) return { ok: false, error: "That email doesn't look right." };
  if (!(travellers >= 1 && travellers <= 20)) return { ok: false, error: "Travellers must be between 1 and 20." };
  const slug = text(f, "package", 120);
  const pkg = (await getContent()).packages.find((x) => x.slug === slug);
  const cp = await coupon(f, { pkg: { slug, category: pkg?.category ?? "" } });
  if (cp.error) return { ok: false, error: cp.error };
  // ponytail: no rate limiting; put the site behind a WAF or add a per-IP limit if spam shows up
  const lead = await createLead({
    name,
    email,
    phone: text(f, "phone", 40),
    source: "Website enquiry",
    packageSlug: text(f, "package", 120) || null,
    departure: text(f, "date", 40) || "Flexible",
    travellers,
    notes: [text(f, "notes", 2000), cp.line].filter(Boolean).join("\n"),
    coupon: cp.data,
  });
  return { ok: true, wa: waText(lead.id, [`Name: ${name}`, pkg && `Package: ${pkg.title}, ${pkg.country}`, `Date: ${text(f, "date", 40) || "Flexible"}`, `Travellers: ${travellers}`]) };
}
