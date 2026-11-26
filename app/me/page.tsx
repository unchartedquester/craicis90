import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase/server";
import PostCard, { POST_LIST_SELECT, type PostRow } from "@/components/PostCard";
import Flash from "@/components/Flash";
import { updateProfile } from "@/app/actions";

export const metadata = { title: "My stuff" };

export default async function Me({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, user, profile } = await getViewer();
  if (!user || !profile) redirect("/login?next=/me");

  const { data } = await supabase
    .from("posts")
    .select(POST_LIST_SELECT + ", review_note")
    .eq("author_id", user.id)
    .order("created_at", { ascending: false });
  const posts = (data ?? []) as unknown as (PostRow & { review_note: string | null })[];

  return (
    <div className="narrow">
      <Flash error={sp.error} msg={sp.msg} />
      <h1>Hello, {profile.display_name || profile.username}</h1>
      <p><Link href={`/u/${profile.username}`}>View your public profile →</Link></p>

      <h2>Your pieces</h2>
      {posts.length === 0 && <p className="muted">Nothing yet. <Link href="/write">Write your first piece</Link>.</p>}
      {posts.map((p) => (
        <div key={p.id}>
          <PostCard post={p} showStatus />
          {p.status === "rejected" && p.review_note && <p className="small muted review-note">Owner&apos;s note: {p.review_note}</p>}
        </div>
      ))}

      <h2>Edit profile</h2>
      <form action={updateProfile} className="stack">
        <label>Display name<input name="display_name" defaultValue={profile.display_name} maxLength={60} /></label>
        <label>Bio<textarea name="bio" defaultValue={profile.bio} maxLength={300} rows={3} /></label>
        <button className="btn btn-small">Save</button>
      </form>
    </div>
  );
}
