import Link from "next/link";
import { KINDS, type Kind, countOf, excerpt, timeAgo } from "@/lib/util";

export type PostRow = {
  id: number;
  kind: Kind;
  title: string;
  body: string;
  tags: string[];
  status?: string;
  published_at: string | null;
  created_at?: string;
  author?: { username: string; display_name: string } | null;
  likes?: unknown;
  comments?: unknown;
};

export const POST_LIST_SELECT =
  "id, kind, title, body, tags, status, published_at, created_at, author:profiles(username, display_name), likes(count), comments(count)";

export default function PostCard({ post, showStatus = false }: { post: PostRow; showStatus?: boolean }) {
  const k = KINDS[post.kind];
  return (
    <article className={`card kind-${post.kind}`}>
      <div className="card-meta">
        <Link href={`/?kind=${post.kind}`} className="kind-pill">
          {k.emoji} {k.label}
        </Link>
        {post.author && (
          <Link href={`/u/${post.author.username}`} className="muted">
            {post.author.display_name || post.author.username}
          </Link>
        )}
        <span className="muted">{timeAgo(post.published_at ?? post.created_at ?? null)}</span>
        {showStatus && post.status && <span className={`status status-${post.status}`}>{post.status}</span>}
      </div>
      <h2 className="card-title">
        <Link href={`/post/${post.id}`}>{post.title}</Link>
      </h2>
      <p className={post.kind === "poem" ? "card-excerpt poem-excerpt" : "card-excerpt"}>
        {post.kind === "poem" ? post.body.split("\n").slice(0, 4).join("\n") : excerpt(post.body)}
      </p>
      <div className="card-foot">
        <div className="tags">
          {post.tags.map((t) => (
            <Link key={t} href={`/?tag=${t}`} className="tag">#{t}</Link>
          ))}
        </div>
        <span className="muted small">
          ♥ {countOf(post.likes)} · 💬 {countOf(post.comments)}
        </span>
      </div>
    </article>
  );
}
