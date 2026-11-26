import { notFound } from "next/navigation";
import { getViewer, type Profile } from "@/lib/supabase/server";
import PostCard, { POST_LIST_SELECT, type PostRow } from "@/components/PostCard";
import Flash from "@/components/Flash";
import { toggleFollow } from "@/app/actions";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  return { title: `@${username}` };
}

export default async function UserPage({
  params, searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { username } = await params;
  const sp = await searchParams;
  const { supabase, user } = await getViewer();

  const { data: p } = await supabase.from("profiles").select("*").eq("username", username.toLowerCase()).maybeSingle();
  if (!p) notFound();
  const person = p as Profile;

  const [{ count: followers }, { count: following }, { data: rows }, { data: mine }] = await Promise.all([
    supabase.from("follows").select("follower_id", { count: "exact", head: true }).eq("following_id", person.id),
    supabase.from("follows").select("following_id", { count: "exact", head: true }).eq("follower_id", person.id),
    supabase.from("posts").select(POST_LIST_SELECT).eq("author_id", person.id).eq("status", "approved")
      .order("published_at", { ascending: false }).limit(50),
    user
      ? supabase.from("follows").select("following_id").eq("follower_id", user.id).eq("following_id", person.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const posts = (rows ?? []) as unknown as PostRow[];
  const back = `/u/${person.username}`;

  return (
    <div className="narrow">
      <Flash error={sp.error} msg={sp.msg} />
      <section className="profile-head">
        <div className="avatar" aria-hidden>{(person.display_name || person.username).slice(0, 1).toUpperCase()}</div>
        <div className="grow">
          <h1>{person.display_name || person.username}</h1>
          <p className="muted">@{person.username}</p>
          {person.bio && <p>{person.bio}</p>}
          <p className="small">
            <strong>{followers ?? 0}</strong> followers · <strong>{following ?? 0}</strong> following · <strong>{posts.length}</strong> published
          </p>
        </div>
        {user && user.id !== person.id && (
          <form action={toggleFollow}>
            <input type="hidden" name="user_id" value={person.id} />
            <input type="hidden" name="back" value={back} />
            <button className={mine ? "btn btn-ghost" : "btn"}>{mine ? "Following" : "Follow"}</button>
          </form>
        )}
      </section>
      {posts.length === 0 ? <p className="muted">No published pieces yet.</p> : posts.map((x) => <PostCard key={x.id} post={x} />)}
    </div>
  );
}
