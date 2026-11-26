import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase/server";
import Flash from "@/components/Flash";
import { KINDS, type Kind, timeAgo } from "@/lib/util";
import { moderatePost, resolveReport, setCommentHidden } from "@/app/actions";

export const metadata = { title: "Moderation queue" };

type Pending = {
  id: number; kind: Kind; title: string; body: string; tags: string[]; created_at: string;
  author: { username: string; display_name: string } | null;
};
type Report = {
  id: number; reason: string; created_at: string;
  reporter: { username: string } | null;
  post: { id: number; title: string; status: string } | null;
  comment: { id: number; body: string; post_id: number; hidden: boolean } | null;
};

export default async function Admin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, profile } = await getViewer();
  if (!profile?.is_admin) redirect("/");

  const [{ data: pendingRows }, { data: reportRows }] = await Promise.all([
    supabase
      .from("posts")
      .select("id, kind, title, body, tags, created_at, author:profiles(username, display_name)")
      .eq("status", "pending")
      .order("created_at", { ascending: true }),
    supabase
      .from("reports")
      .select("id, reason, created_at, reporter:profiles(username), post:posts(id, title, status), comment:comments(id, body, post_id, hidden)")
      .eq("resolved", false)
      .order("created_at", { ascending: true }),
  ]);
  const pending = (pendingRows ?? []) as unknown as Pending[];
  const reports = (reportRows ?? []) as unknown as Report[];

  return (
    <div className="narrow">
      <h1>Moderation queue</h1>
      <Flash error={sp.error} msg={sp.msg} />

      <h2>Waiting for approval <span className="muted">({pending.length})</span></h2>
      {pending.length === 0 && <p className="muted">All caught up. 🎉</p>}
      {pending.map((p) => (
        <article key={p.id} className="card queue-item">
          <div className="card-meta">
            <span className="kind-pill">{KINDS[p.kind].emoji} {KINDS[p.kind].label}</span>
            {p.author && <Link href={`/u/${p.author.username}`}>@{p.author.username}</Link>}
            <span className="muted">submitted {timeAgo(p.created_at)}</span>
          </div>
          <h3><Link href={`/post/${p.id}`}>{p.title}</Link></h3>
          <details>
            <summary>Read the full piece</summary>
            <div className={`post-body kind-${p.kind}`}>{p.body}</div>
          </details>
          {p.tags.length > 0 && <div className="tags">{p.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
          <form action={moderatePost} className="row">
            <input type="hidden" name="id" value={p.id} />
            <input name="note" placeholder="Note to author if rejecting (optional)" maxLength={500} className="grow" />
            <button name="decision" value="approved" className="btn btn-small">Approve &amp; publish</button>
            <button name="decision" value="rejected" className="btn btn-small btn-danger">Reject</button>
          </form>
        </article>
      ))}

      <h2>Reports from readers <span className="muted">({reports.length})</span></h2>
      {reports.length === 0 && <p className="muted">No open reports.</p>}
      {reports.map((r) => (
        <div key={r.id} className="card">
          <p className="small muted">
            Reported by @{r.reporter?.username ?? "someone"} {timeAgo(r.created_at)}: <em>“{r.reason}”</em>
          </p>
          {r.post && (
            <p>Post: <Link href={`/post/${r.post.id}`}>{r.post.title}</Link> <span className="muted small">({r.post.status})</span></p>
          )}
          {r.comment && (
            <>
              <blockquote className="comment-body">{r.comment.body}</blockquote>
              <p className="small"><Link href={`/post/${r.comment.post_id}#comments`}>See it in context</Link>{r.comment.hidden && " · already hidden"}</p>
            </>
          )}
          <div className="row">
            {r.post && r.post.status === "approved" && (
              <form action={moderatePost}>
                <input type="hidden" name="id" value={r.post.id} />
                <input type="hidden" name="decision" value="rejected" />
                <input type="hidden" name="note" value="Removed after a report." />
                <button className="btn btn-small btn-danger">Unpublish post</button>
              </form>
            )}
            {r.comment && (
              <form action={setCommentHidden}>
                <input type="hidden" name="id" value={r.comment.id} />
                <input type="hidden" name="hidden" value={r.comment.hidden ? "false" : "true"} />
                <button className="btn btn-small btn-ghost">{r.comment.hidden ? "Unhide comment" : "Hide comment"}</button>
              </form>
            )}
            <form action={resolveReport}>
              <input type="hidden" name="id" value={r.id} />
              <button className="btn btn-small btn-ghost">Close report</button>
            </form>
          </div>
        </div>
      ))}
    </div>
  );
}
