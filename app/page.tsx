import Link from "next/link";
import { getViewer } from "@/lib/supabase/server";
import PostCard, { POST_LIST_SELECT, type PostRow } from "@/components/PostCard";
import Flash from "@/components/Flash";
import { KINDS, isKind } from "@/lib/util";

const PAGE_SIZE = 20;

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const kind = isKind(sp.kind) ? sp.kind : null;
  const tag = sp.tag ? sp.tag.toLowerCase().replace(/[^a-z0-9_]/g, "") : null;
  const q = sp.q?.trim().slice(0, 100) || null;
  const page = Math.max(1, Number(sp.page) || 1);

  const { supabase, profile } = await getViewer();

  let query = supabase
    .from("posts")
    .select(POST_LIST_SELECT)
    .eq("status", "approved")
    .order("published_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  if (kind) query = query.eq("kind", kind);
  if (tag) query = query.contains("tags", [tag]);
  if (q) query = query.ilike("title", `%${q.replace(/[%_,()]/g, " ")}%`);

  const [{ data: rows, error }, { data: trending }] = await Promise.all([
    query,
    supabase.rpc("trending_tags", { lim: 20 }),
  ]);
  const posts = ((rows ?? []) as unknown as PostRow[]).slice(0, PAGE_SIZE);
  const hasMore = (rows?.length ?? 0) > PAGE_SIZE;

  const link = (over: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    const merged = { kind, tag, q, ...over };
    Object.entries(merged).forEach(([k, v]) => v != null && v !== "" && p.set(k, String(v)));
    const s = p.toString();
    return s ? `/?${s}` : "/";
  };

  return (
    <>
      <Flash error={sp.error} msg={sp.msg} />
      {!profile && page === 1 && !kind && !tag && !q && (
        <section className="hero">
          <h1>The craic was ninety.</h1>
          <p>
            A home for your articles, short stories, poems and debates. Write something, tag it, and once
            it&apos;s had a read-over it goes out to everyone.
          </p>
          <div className="hero-actions">
            <Link href="/signup" className="btn">Start writing</Link>
            <a href="#feed" className="btn btn-ghost">Have a read</a>
          </div>
        </section>
      )}

      <div className="layout" id="feed">
        <section>
          <div className="filters">
            <Link href={link({ kind: null, page: null })} className={!kind ? "chip active" : "chip"}>All</Link>
            {Object.entries(KINDS).map(([k, v]) => (
              <Link key={k} href={link({ kind: k, page: null })} className={kind === k ? "chip active" : "chip"}>
                {v.emoji} {v.plural}
              </Link>
            ))}
          </div>
          {(tag || q) && (
            <p className="muted">
              {tag && <>Showing <strong>#{tag}</strong>. </>}
              {q && <>Titles matching <strong>“{q}”</strong>. </>}
              <Link href={link({ tag: null, q: null, page: null })}>Clear</Link>
            </p>
          )}
          {error && <p className="flash flash-error">Couldn&apos;t load posts: {error.message}</p>}
          {posts.length === 0 && !error && (
            <div className="empty">
              <p>Nothing here yet. Why not be the first?</p>
              <Link href="/write" className="btn">Write something</Link>
            </div>
          )}
          {posts.map((p) => (
            <PostCard key={p.id} post={p} />
          ))}
          <div className="pager">
            {page > 1 && <Link href={link({ page: page - 1 })}>← Newer</Link>}
            {hasMore && <Link href={link({ page: page + 1 })}>Older →</Link>}
          </div>
        </section>

        <aside className="sidebar">
          <form action="/" className="search">
            {kind && <input type="hidden" name="kind" value={kind} />}
            <input name="q" placeholder="Search titles…" defaultValue={q ?? ""} aria-label="Search titles" />
          </form>
          <h3>Trending hashtags</h3>
          <div className="tags">
            {(trending ?? []).length === 0 && <p className="muted small">No hashtags yet. Start one!</p>}
            {(trending as { tag: string; uses: number }[] | null)?.map((t) => (
              <Link key={t.tag} href={link({ tag: t.tag, page: null })} className={tag === t.tag ? "tag active" : "tag"}>
                #{t.tag} <span className="muted">{t.uses}</span>
              </Link>
            ))}
          </div>
          <div className="side-note">
            <h3>How it works</h3>
            <ol>
              <li>Make a free account.</li>
              <li>Write your piece and add some #hashtags.</li>
              <li>It&apos;s read over to make sure it&apos;s not hateful.</li>
              <li>It goes live for everyone to like, comment on and share.</li>
            </ol>
          </div>
        </aside>
      </div>
    </>
  );
}
