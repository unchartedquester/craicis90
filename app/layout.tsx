import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { getViewer } from "@/lib/supabase/server";
import { signOut } from "./actions";

export const metadata: Metadata = {
  title: { default: "Craic Is 90 · stories, poems, articles & debates", template: "%s · Craic Is 90" },
  description: "A community space to share articles, short stories, poems and debates. The craic was ninety.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://craicis90.com"),
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { supabase, profile } = await getViewer();
  let pending = 0;
  if (profile?.is_admin) {
    const [{ count: p }, { count: r }] = await Promise.all([
      supabase.from("posts").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabase.from("reports").select("id", { count: "exact", head: true }).eq("resolved", false),
    ]);
    pending = (p ?? 0) + (r ?? 0);
  }

  return (
    <html lang="en-IE">
      <body>
        <header className="site-header">
          <div className="wrap header-row">
            <Link href="/" className="brand">
              Craic <span>Is</span> 90
            </Link>
            <nav className="nav">
              <Link href="/">Read</Link>
              {profile && <Link href="/following">Following</Link>}
              <Link href="/write" className="btn btn-small">Write</Link>
              {profile?.is_admin && (
                <Link href="/admin" className="queue-link">
                  Queue{pending > 0 && <span className="badge">{pending}</span>}
                </Link>
              )}
              {profile ? (
                <>
                  <Link href="/me">@{profile.username}</Link>
                  <form action={signOut}>
                    <button className="linklike" type="submit">Sign out</button>
                  </form>
                </>
              ) : (
                <>
                  <Link href="/login">Sign in</Link>
                  <Link href="/signup">Join</Link>
                </>
              )}
            </nav>
          </div>
        </header>
        <main className="wrap main">{children}</main>
        <footer className="site-footer">
          <div className="wrap">
            <p>
              Craic Is 90 · a home for your words. Every piece is read by a human before it goes live.{" "}
              <Link href="/guidelines">Community guidelines</Link>
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
