// Everything on the public site that the CRM can edit. Client-safe (no Node APIs).
// The values in src/data/* are only the defaults; once the team saves a section, alsafr.content wins.
import { featured as defaultFeatured, packages as defaultPackages, type Package } from "@/data/packages";
import { ALERTS, BOOKING_FORMS, BOOK_LINKS, EVENTS, HOT_DEAL_ENDS, NEWS, NOTIFICATIONS, PROMOS, type Alert, type BookingForms, type BookLink, type Event, type News, type Note, type Promo } from "@/data/updates";
import { DEFAULT_PREFS, type Prefs } from "./theme-boot";
import { FORM_FIELDS, type BuiltinField, type CustomField } from "@/data/form-fields";
import { img } from "@/data/img";

export type Settings = { heroImage: string; hotDealEnds: string; featured: string[]; whatsapp?: string; /** set on the public site once hotDealEnds has passed */ dealsOver?: boolean };

export type Content = {
  packages: Package[];
  alerts: Alert[];
  promos: Promo[];
  notifications: Note[];
  news: News[];
  events: Event[];
  forms: BookingForms;
  bookLinks: BookLink[];
  formFields: BuiltinField[];
  customFields: CustomField[];
  display: Prefs;
  settings: Settings;
};

export const DEFAULT_CONTENT: Content = {
  packages: defaultPackages,
  alerts: ALERTS,
  promos: PROMOS,
  notifications: NOTIFICATIONS,
  news: NEWS,
  events: EVENTS,
  forms: BOOKING_FORMS,
  bookLinks: BOOK_LINKS,
  formFields: FORM_FIELDS,
  customFields: [],
  display: DEFAULT_PREFS,
  settings: { heroImage: img("1514958566123-9ec36678c8c6", 2400), hotDealEnds: HOT_DEAL_ENDS, featured: defaultFeatured.map((p) => p.slug) },
};

/** content plus the lists the site derives from it */
export function derive(c: Content) {
  // the whole public site works from this list, so a package switched off in the CRM disappears everywhere at once
  const packages = c.packages.filter((p) => p.enabled !== false);
  return {
    ...c,
    packages,
    categories: ["All", ...new Set(packages.map((p) => p.category))] as string[],
    deals: c.settings.dealsOver ? [] : packages.filter((p) => p.was),
    alerts: c.settings.dealsOver ? c.alerts.filter((a) => a.tone !== "deal") : c.alerts,
    featured: c.settings.featured.map((s) => packages.find((p) => p.slug === s)).filter((p): p is Package => !!p),
    departureMonths: [...new Set(packages.flatMap((p) => p.departures.map((d) => d.slice(0, 7))))].sort(),
    countries: [...new Set(packages.map((p) => p.country))],
  };
}

export type Site = ReturnType<typeof derive>;
