export const KINDS = {
  article: { label: "Article", plural: "Articles", emoji: "📰" },
  story: { label: "Short story", plural: "Short stories", emoji: "📖" },
  poem: { label: "Poem", plural: "Poems", emoji: "🪶" },
  debate: { label: "Debate", plural: "Debates", emoji: "⚖️" },
} as const;
export type Kind = keyof typeof KINDS;
export const isKind = (k: unknown): k is Kind =>
  typeof k === "string" && k in KINDS;

/** "#Dublin, #craic poetry" -> ["dublin", "craic", "poetry"] */
export function parseTags(input: string): string[] {
  const tags = input
    .split(/[\s,]+/)
    .map((t) => t.replace(/^#+/, "").toLowerCase().replace(/[^a-z0-9_]/g, ""))
    .filter((t) => t.length >= 2 && t.length <= 30);
  return Array.from(new Set(tags)).slice(0, 10);
}

/** Only allow redirecting back to a page on this site. */
export function safePath(p: unknown, fallback = "/"): string {
  return typeof p === "string" && p.startsWith("/") && !p.startsWith("//") ? p : fallback;
}

export function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en-IE", { day: "numeric", month: "short", year: "numeric" });
}

export function excerpt(body: string, n = 220): string {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > n ? flat.slice(0, n).replace(/\s\S*$/, "") + "…" : flat;
}

/** PostgREST returns embedded counts as [{ count: n }]. */
export const countOf = (x: unknown): number =>
  Array.isArray(x) && x[0] && typeof x[0].count === "number" ? x[0].count : 0;
