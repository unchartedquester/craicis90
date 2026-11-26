import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient, getViewer } from "@/lib/supabase/server";
import Flash from "@/components/Flash";
import { KINDS, type Kind, excerpt, timeAgo } from "@/lib/util";
import {
  addComment, deleteComment, deletePost, moderatePost, report, setCommentHidden, toggleFollow, toggleLike,
} from "@/app/actions";

type Post = {
  id: number; kind: Kind; title: string; body: string; tags: string[]; status: string;
  review_note: string | null; published_at: string | null; created_at: string; author_id: string;
  author: { id: string; username: string; display_name: string; bio: string } | null;
};
type Comment = {
  id: number; body: string; stance: "for" | "against" | null; hidden: boolean; created_at: string; author_id: string;
  author: { username: string; display_name: string } | null;
};

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("posts").select("title, body").eq("id", Number(id)).maybeSingle();
  return data ? { title: data.title, description: excerpt(data.body, 160) } : {};
}

export default async function PostPage({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id: idStr } = await params;
  const sp = await searchParams;
  const id = Number(idStr);
  if (!Number.isInteger(id)) notFound();

  const { supabase, user, profile } = await getViewer();
  const { data: postData } = await supabase
    .from("posts")
    .select("*, author:profiles(id, username, display_name, bio)")
    .eq("id", id)
    .maybeSingle();
  if (!postData) notFound();
  const post = postData as unknown as Post;

  const [{ count: likeCount }, { data: myLike }, { data: commentRows }, { data: myFollow }] = await Promise.all([
    supabase.from("likes").select("post_id", { count: "exact", head: true }).eq("post_id", id),
    user
      ? supabase.from("likes").select("post_id").eq("post_id", id).eq("user_id", user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("comments")
      .select("id, body, stance, hidden, created_at, author_id, author:profiles(username, display_name)")
      .eq("post_id", id)
      .order("created_at", { ascending: true }),
    user && user.id !== post.author_id
      ? supabase.from("follows").select("following_id").eq("follower_id", user.id).eq("following_id", post.author_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const comments = (commentRows ?? []) as unknown as Comment[];
  const isAuthor = user?.id === post.author_id;
  const isAdmin = !!profile?.is_admin;
  const back = `/post/${id}`;
  const k = KINDS[post.kind];
  const forCount = comments.filter((c) => c.stance === "for" && !c.hidden).length;
  const againstCount = comments.filter((c) => c.stance === "against" && !c.hidden).length;

  return (
    <div className="narrow">
      <Flash error={sp.error} msg={sp.msg} />

      {post.status !== "approved" && (
        <div className={`review-banner status-${post.status}`}>
          {post.status === "pending" ? (
            <p><strong>Waiting for review.</strong> Only you{isAdmin && !isAuthor ? " (as owner) and the author" : " and the owner"} can see this until it&apos;s approved.</p>
          ) : (
            <p><strong>Not published.</strong> {post.review_note ? `Note from the owner: ${post.review_note}` : "The owner didn't approve this piece."}</p>
          )}
        </div>
      )}

      <article className="post">
        <div className="card-meta">
          <Link href={`/?kind=${post.kind}`} className="kind-pill">{k.emoji} {k.label}</Link>
          <span className="muted">{timeAgo(post.published_at ?? post.created_at)}</span>
        </div>
        <h1 className="post-title">{post.title}</h1>
        {post.author && (
          <div className="byline">
            <Link href={`/u/${post.author.username}`}>
              <strong>{post.author.display_name || post.author.username}</strong>{" "}
              <span className="muted">@{post.author.username}</span>
            </Link>
            {user && !isAuthor && (
              <form action={toggleFollow}>
                <input type="hidden" name="user_id" value={post.author_id} />
                <input type="hidden" name="back" value={back} />
                <button className={myFollow ? "btn btn-small btn-ghost" : "btn btn-small"}>{myFollow ? "Following" : "Follow"}</button>
              </form>
            )}
          </div>
        )}
        <div className={`post-body kind-${post.kind}`}>{post.body}</div>
        {post.tags.length > 0 && (
          <div className="tags">
            {post.tags.map((t) => <Link key={t} href={`/?tag=${t}`} className="tag">#{t}</Link>)}
          </div>
        )}

        <div className="post-actions">
          {post.status === "approved" && (
            <form action={toggleLike}>
              <input type="hidden" name="post_id" value={id} />
              <input type="hidden" name="back" value={back} />
              <button className={myLike ? "like liked" : "like"} title={user ? "" : "Sign in to like"}>
                {myLike ? "♥" : "♡"} {likeCount ?? 0}
              </button>
            </form>
          )}
          {(isAuthor || isAdmin) && (
            <form action={deletePost}>
              <input type="hidden" name="id" value={id} />
              <button className="linklike danger">Delete</button>
            </form>
          )}
          {user && !isAuthor && post.status === "approved" && (
            <details className="report">
              <summary>Report</summary>
              <form action={report} className="stack">
                <input type="hidden" name="post_id" value={id} />
                <input type="hidden" name="back" value={back} />
                <input name="reason" placeholder="What's wrong with it?" maxLength={500} required />
                <button className="btn btn-small">Send report</button>
              </form>
            </details>
          )}
        </div>

        {isAdmin && (
          <div className="admin-box">
            <strong>Owner controls</strong>
            <form action={moderatePost} className="row">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="back" value={back} />
              <input name="note" placeholder="Note to author (optional)" maxLength={500} />
              {post.status !== "approved" && <button name="decision" value="approved" className="btn btn-small">Approve</button>}
              {post.status !== "rejected" && <button name="decision" value="rejected" className="btn btn-small btn-danger">{post.status === "approved" ? "Unpublish" : "Reject"}</button>}
            </form>
          </div>
        )}
      </article>

      {post.status === "approved" && (
        <section className="comments" id="comments">
          <h2>
            {post.kind === "debate" ? "Have your say" : "Comments"} <span className="muted">({comments.filter((c) => !c.hidden).length})</span>
          </h2>
          {post.kind === "debate" && (
            <div className="debate-bar">
              <div className="for" style={{ flex: forCount || 0.0001 }}>For · {forCount}</div>
              <div className="against" style={{ flex: againstCount || 0.0001 }}>Against · {againstCount}</div>
            </div>
          )}
          {user ? (
            <form action={addComment} className="stack comment-form">
              <input type="hidden" name="post_id" value={id} />
              {post.kind === "debate" && (
                <div className="row">
                  <label><input type="radio" name="stance" value="for" /> For</label>
                  <label><input type="radio" name="stance" value="against" /> Against</label>
                  <label><input type="radio" name="stance" value="" defaultChecked /> Undecided</label>
                </div>
              )}
              <textarea name="body" rows={3} maxLength={2000} placeholder="Be sound. Say something kind or constructive…" required />
              <button className="btn btn-small">Post comment</button>
            </form>
          ) : (
            <p className="muted"><Link href={`/login?next=${back}`}>Sign in</Link> to join the conversation.</p>
          )}
          <ul className="comment-list">
            {comments.map((c) => (
              <li key={c.id} className={c.hidden ? "comment hidden-comment" : "comment"}>
                <div className="card-meta">
                  {c.author && <Link href={`/u/${c.author.username}`}><strong>{c.author.display_name || c.author.username}</strong></Link>}
                  {c.stance && <span className={`stance stance-${c.stance}`}>{c.stance}</span>}
                  <span className="muted small">{timeAgo(c.created_at)}</span>
                  {c.hidden && <span className="status status-rejected">hidden</span>}
                </div>
                <p className="comment-body">{c.body}</p>
                <div className="comment-actions">
                  {(user?.id === c.author_id || isAdmin) && (
                    <form action={deleteComment}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="back" value={back} />
                      <button className="linklike small">Delete</button>
                    </form>
                  )}
                  {isAdmin && (
                    <form action={setCommentHidden}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="hidden" value={c.hidden ? "false" : "true"} />
                      <input type="hidden" name="back" value={back} />
                      <button className="linklike small">{c.hidden ? "Unhide" : "Hide"}</button>
                    </form>
                  )}
                  {user && user.id !== c.author_id && !c.hidden && (
                    <details className="report">
                      <summary className="small">Report</summary>
                      <form action={report} className="row">
                        <input type="hidden" name="comment_id" value={c.id} />
                        <input type="hidden" name="back" value={back} />
                        <input name="reason" placeholder="Reason" maxLength={500} required />
                        <button className="btn btn-small">Send</button>
                      </form>
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
