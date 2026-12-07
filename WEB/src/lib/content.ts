// Server-side content store (alsafr.content in Supabase: one JSON value per section).
// Pages read it through a cache; a CRM save invalidates the "content" tag so static pages rebuild on the next visit.
// Sections never saved from the CRM fall back to the defaults in src/data/*.
import { cacheTag } from "next/cache";
import { sql } from "./db";
import { DEFAULT_CONTENT, derive, type Content } from "./content-shared";

async function read(): Promise<Content> {
  const rows = await sql<{ key: keyof Content; value: unknown }[]>`select key, value from alsafr.content`;
  const out: Record<string, unknown> = { ...DEFAULT_CONTENT };
  for (const r of rows) {
    const d = out[r.key];
    // one-object sections (forms, settings, display): fields added after the last save fall back to their defaults
    out[r.key] = d && !Array.isArray(d) && typeof d === "object" && r.value && !Array.isArray(r.value) && typeof r.value === "object" ? { ...d, ...r.value } : r.value;
  }
  return out as Content;
}

export async function getContent(): Promise<Content> {
  "use cache";
  cacheTag("content");
  return read();
}

export const getSite = async () => derive(await getContent());

/** uncached, for the editor (always shows what is stored) */
export const readContent = read;

export async function writeContent<K extends keyof Content>(key: K, value: Content[K], by?: string) {
  await sql`
    insert into alsafr.content (key, value, updated_by) values (${key}, ${sql.json(value as never)}, ${by ?? null})
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
}
