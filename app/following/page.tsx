import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase/server";
import PostCard, { POST_LIST_SELECT, type PostRow } from "@/components/PostCard";

export const metadata = { title: "Following" };

export default async function Following() {
  const { supabase, user } = await getViewer();
  if (!user) redirect("/login?next=/following");

  const { data: follows } = await supabase.from("follows").select("following_id").eq("follower_id", user.id);
  const ids = (follows ?? []).map((f) => f.following_id as string);

  let posts: PostRow[] = [];
  if (ids.length) {
    const { data } = await supabase
      .from("posts")
      .select(POST_LIST_SELECT)
      .eq("status", "approved")
      .in("author_id", ids)
      .order("published_at", { ascending: false })
      .limit(50);
    posts = (data ?? []) as unknown as PostRow[];
  }

  return (
    <div className="narrow">
      <h1>From people you follow</h1>
      {ids.length === 0 ? (
        <div className="empty">
          <p>You&apos;re not following anyone yet. Find writers you like on the <Link href="/">main feed</Link> and hit Follow on their profile.</p>
        </div>
      ) : posts.length === 0 ? (
        <p className="muted">Nothing new from them yet.</p>
      ) : (
        posts.map((p) => <PostCard key={p.id} post={p} />)
      )}
    </div>
  );
}
