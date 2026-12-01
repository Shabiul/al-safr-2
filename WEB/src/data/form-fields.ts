// Every field of the Trains / Flights / Hotels / Buses request forms, and the extra fields the team adds.
// The CRM edits both (Website content -> Form fields); the forms and the server read the same merged result,
// so a field switched off is neither shown nor demanded. Client-safe.

export type FormKey = "trains" | "flights" | "hotels" | "buses" | "contact";

/** a field that is built into a form. `name` is what the form posts. */
export type BuiltinField = { id: string; label: string; placeholder: string; required: boolean; enabled: boolean };
type Def = BuiltinField & { form: FormKey; name: string; locked?: boolean };

const d = (form: FormKey, key: string, name: string, label: string, placeholder = "", required = false, locked = false): Def => ({
  id: `${form}.${key}`,
  form,
  name,
  label,
  placeholder,
  required,
  enabled: true,
  locked,
});

export const FIELD_DEFS: Def[] = [
  d("trains", "popular", "country", "Popular global destinations"),
  d("trains", "country", "country", "Country to visit (rail passes)", "", true),
  d("trains", "from", "from", "From (origin city / station)", "Enter origin city or station", true),
  d("trains", "to", "to", "To (destination city / station)", "Enter destination city or station", true),
  d("trains", "date", "date", "Departure date", "", true),
  d("trains", "time", "time", "Departure time"),
  d("trains", "pax", "adults", "Pax information"),
  d("trains", "nationality", "nationality", "Nationality or residency", "", true),
  d("trains", "railClass", "railClass", "Travel class"),
  d("trains", "passengers", "passengers", "Passenger names", "One per line, as on the passport"),

  d("flights", "trip", "trip", "One way / Round trip"),
  d("flights", "from", "from", "From", "From where?", true),
  d("flights", "to", "to", "To", "To where?", true),
  d("flights", "date", "date", "Departure", "", true),
  d("flights", "return", "return", "Return date", "", true),
  d("flights", "travellers", "adults", "Travellers"),
  d("flights", "class", "class", "Class"),
  d("flights", "purpose", "purpose", "Purpose", "", true),
  d("flights", "nationality", "nationality", "Nationality", "", true),
  d("flights", "passengers", "passengers", "Passenger names", "One per line, exactly as on the passport", true),

  d("hotels", "to", "to", "City or hotel", "Where are you staying?", true),
  d("hotels", "date", "date", "Check-in", "", true),
  d("hotels", "return", "return", "Check-out", "", true),
  d("hotels", "guests", "adults", "Guests"),
  d("hotels", "class", "class", "Hotel class"),
  d("hotels", "rooms", "rooms", "Rooms", "", true),
  d("hotels", "meals", "meals", "Meals"),

  d("buses", "from", "from", "From", "From where?", true),
  d("buses", "to", "to", "To", "To where?", true),
  d("buses", "date", "date", "Travel date", "", true),
  d("buses", "pax", "adults", "Passengers"),
  d("buses", "busType", "busType", "Bus type"),
  d("buses", "pickup", "pickup", "Pickup point", "Stop, area or landmark"),

  d("contact", "name", "name", "Full name", "As on your passport / ID", true),
  d("contact", "email", "email", "Email", "you@example.com", true),
  // the team needs a number to answer every request, so this one can be renamed but never switched off
  d("contact", "phone", "phone", "Mobile no", "Mobile no", true, true),
  d("contact", "currency", "currency", "Quotation currency", "", true),
  d("contact", "notes", "notes", "Special requests", "Preferred airline, timings, seats, anything else"),
  d("contact", "coupon", "coupon", "Coupon / discount code", "e.g. EARLY27"),
];

export const FIELD_IDS = FIELD_DEFS.map((f) => f.id);

/** what the CRM stores and starts from */
export const FORM_FIELDS: BuiltinField[] = FIELD_DEFS.map(({ id, label, placeholder, required, enabled }) => ({ id, label, placeholder, required, enabled }));

export type FieldCfg = Def;

/** the registry with the CRM's edits on top; fields added to the code later still appear with their defaults */
export function fieldCfg(stored: BuiltinField[] | undefined): Map<string, FieldCfg> {
  const byId = new Map((stored ?? []).map((s) => [s.id, s]));
  return new Map(
    FIELD_DEFS.map((def) => {
      const s = byId.get(def.id);
      const merged: FieldCfg = s
        ? { ...def, label: s.label || def.label, placeholder: s.placeholder ?? def.placeholder, required: s.required ?? def.required, enabled: s.enabled ?? def.enabled }
        : def;
      return [def.id, def.locked ? { ...merged, enabled: true, required: true } : merged];
    }),
  );
}

/* ---------- fields the team adds ---------- */

export const CUSTOM_FORMS = ["All forms", "Trains", "Flights", "Hotels", "Buses"] as const;
export const CUSTOM_TYPES = ["Short text", "Long text", "Number", "Date", "Dropdown", "Checkbox", "Email"] as const;
export const CUSTOM_SECTIONS = ["Trip details", "Your details"] as const;

export type CustomField = {
  enabled?: boolean;
  label: string;
  forms: string[];
  type: (typeof CUSTOM_TYPES)[number];
  options: string[];
  placeholder: string;
  required: boolean;
  section: (typeof CUSTOM_SECTIONS)[number];
};

/** the name the field posts under, from its label */
export const customKey = (c: Pick<CustomField, "label">) =>
  `x_${c.label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 40)}`;

export type FormLabel = "Trains" | "Flights" | "Hotels" | "Buses";

export const customFor = (list: CustomField[] | undefined, form: FormLabel, section?: CustomField["section"]) =>
  (list ?? []).filter(
    (c) => c.enabled !== false && c.label && (c.forms.includes("All forms") || c.forms.includes(form)) && (!section || (c.section || "Trip details") === section),
  );
