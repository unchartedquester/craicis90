"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createClient, getViewer } from "@/lib/supabase/server";
import { isKind, parseTags, safePath } from "@/lib/util";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const withMsg = (path: string, key: "error" | "msg", text: string) =>
  `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(text)}`;

async function requireUser(back: string) {
  const v = await getViewer();
  if (!v.user) redirect(withMsg(`/login?next=${encodeURIComponent(back)}`, "msg", "Sign in first, so."));
  return v as typeof v & { user: NonNullable<typeof v.user> };
}

async function requireAdmin() {
  const v = await getViewer();
  if (!v.profile?.is_admin) redirect("/");
  return v;
}

// ---------------- Accounts ----------------

export async function signUp(fd: FormData) {
  const email = str(fd, "email");
  const password = String(fd.get("password") ?? "");
  const username = str(fd, "username").toLowerCase();
  const display_name = str(fd, "display_name").slice(0, 60);

  if (!/^[a-z0-9_]{3,20}$/.test(username))
    redirect(withMsg("/signup", "error", "Usernames are 3–20 letters, numbers or underscores."));
  if (password.length < 8) redirect(withMsg("/signup", "error", "Password needs at least 8 characters."));
  if (fd.get("agree") !== "on") redirect(withMsg("/signup", "error", "Please agree to the community guidelines."));

  const supabase = await createClient();
  const { data: taken } = await supabase.from("profiles").select("id").eq("username", username).maybeSingle();
  if (taken) redirect(withMsg("/signup", "error", "That username is taken."));

  const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { username, display_name: display_name || username },
      emailRedirectTo: `${origin}/auth/callback`,
    },
  });
  if (error) redirect(withMsg("/signup", "error", error.message));
  if (data.session) redirect(withMsg("/", "msg", `Fáilte, ${display_name || username}! You're in.`));
  redirect(withMsg("/login", "msg", "Check your email for a link to confirm your account."));
}

export async function signIn(fd: FormData) {
  const next = safePath(fd.get("next"));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: str(fd, "email"),
    password: String(fd.get("password") ?? ""),
  });
  if (error) redirect(withMsg(`/login?next=${encodeURIComponent(next)}`, "error", error.message));
  redirect(next);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function updateProfile(fd: FormData) {
  const { supabase, user } = await requireUser("/me");
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: str(fd, "display_name").slice(0, 60), bio: str(fd, "bio").slice(0, 300) })
    .eq("id", user.id);
  redirect(withMsg("/me", error ? "error" : "msg", error ? error.message : "Profile saved."));
}

// ---------------- Posts ----------------

export async function submitPost(fd: FormData) {
  const { supabase, user } = await requireUser("/write");
  const kind = str(fd, "kind");
  const title = str(fd, "title");
  const body = String(fd.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  const tags = parseTags(str(fd, "tags"));

  if (!isKind(kind)) redirect(withMsg("/write", "error", "Pick what kind of piece this is."));
  if (!title || title.length > 200) redirect(withMsg("/write", "error", "Give it a title (up to 200 characters)."));
  if (!body || body.length > 50000) redirect(withMsg("/write", "error", "The piece can't be empty (or over 50,000 characters)."));

  const { data, error } = await supabase
    .from("posts")
    .insert({ author_id: user.id, kind, title, body, tags })
    .select("id")
    .single();
  if (error) redirect(withMsg("/write", "error", error.message));
  redirect(withMsg(`/post/${data.id}`, "msg", "Sent for review! It'll go live once it's approved."));
}

export async function deletePost(fd: FormData) {
  const id = Number(fd.get("id"));
  const { supabase } = await requireUser(`/post/${id}`);
  await supabase.from("posts").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect(withMsg("/me", "msg", "Post deleted."));
}

export async function toggleLike(fd: FormData) {
  const postId = Number(fd.get("post_id"));
  const back = safePath(fd.get("back"), `/post/${postId}`);
  const { supabase, user } = await requireUser(back);
  const { data: existing } = await supabase
    .from("likes")
    .select("post_id")
    .eq("post_id", postId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (existing) await supabase.from("likes").delete().eq("post_id", postId).eq("user_id", user.id);
  else await supabase.from("likes").insert({ post_id: postId, user_id: user.id });
  revalidatePath(back);
  redirect(back);
}

// ---------------- Follows ----------------

export async function toggleFollow(fd: FormData) {
  const target = str(fd, "user_id");
  const back = safePath(fd.get("back"));
  const { supabase, user } = await requireUser(back);
  if (target === user.id) redirect(back);
  const { data: existing } = await supabase
    .from("follows")
    .select("following_id")
    .eq("follower_id", user.id)
    .eq("following_id", target)
    .maybeSingle();
  if (existing) await supabase.from("follows").delete().eq("follower_id", user.id).eq("following_id", target);
  else await supabase.from("follows").insert({ follower_id: user.id, following_id: target });
  revalidatePath(back);
  redirect(back);
}

// ---------------- Comments ----------------

export async function addComment(fd: FormData) {
  const postId = Number(fd.get("post_id"));
  const back = `/post/${postId}`;
  const { supabase, user } = await requireUser(back);
  const body = str(fd, "body");
  const stanceRaw = str(fd, "stance");
  const stance = stanceRaw === "for" || stanceRaw === "against" ? stanceRaw : null;
  if (!body || body.length > 2000) redirect(withMsg(back, "error", "Comments are 1–2,000 characters."));
  const { error } = await supabase.from("comments").insert({ post_id: postId, author_id: user.id, body, stance });
  if (error) redirect(withMsg(back, "error", error.message));
  redirect(`${back}#comments`);
}

export async function deleteComment(fd: FormData) {
  const id = Number(fd.get("id"));
  const back = safePath(fd.get("back"));
  const { supabase } = await requireUser(back);
  await supabase.from("comments").delete().eq("id", id);
  redirect(withMsg(back, "msg", "Comment deleted."));
}

// ---------------- Reports ----------------

export async function report(fd: FormData) {
  const back = safePath(fd.get("back"));
  const { supabase, user } = await requireUser(back);
  const postId = fd.get("post_id") ? Number(fd.get("post_id")) : null;
  const commentId = fd.get("comment_id") ? Number(fd.get("comment_id")) : null;
  const reason = str(fd, "reason").slice(0, 500) || "No reason given";
  const { error } = await supabase
    .from("reports")
    .insert({ reporter_id: user.id, post_id: postId, comment_id: commentId, reason });
  // A duplicate report from the same person is fine to ignore.
  if (error && error.code !== "23505") redirect(withMsg(back, "error", error.message));
  redirect(withMsg(back, "msg", "Thanks, the owner will take a look."));
}

// ---------------- Moderation (owner only) ----------------

export async function moderatePost(fd: FormData) {
  const { supabase } = await requireAdmin();
  const id = Number(fd.get("id"));
  const decision = str(fd, "decision");
  const back = safePath(fd.get("back"), "/admin");
  if (decision !== "approved" && decision !== "rejected" && decision !== "pending") redirect(back);
  const { error } = await supabase
    .from("posts")
    .update({ status: decision, review_note: str(fd, "note").slice(0, 500) || null })
    .eq("id", id);
  revalidatePath("/", "layout");
  const label = decision === "approved" ? "Published!" : decision === "rejected" ? "Rejected." : "Moved back to the queue.";
  redirect(withMsg(back, error ? "error" : "msg", error ? error.message : label));
}

export async function setCommentHidden(fd: FormData) {
  const { supabase } = await requireAdmin();
  const back = safePath(fd.get("back"), "/admin");
  await supabase
    .from("comments")
    .update({ hidden: fd.get("hidden") === "true" })
    .eq("id", Number(fd.get("id")));
  redirect(back);
}

export async function resolveReport(fd: FormData) {
  const { supabase } = await requireAdmin();
  await supabase.from("reports").update({ resolved: true }).eq("id", Number(fd.get("id")));
  redirect(withMsg("/admin", "msg", "Report closed."));
}
