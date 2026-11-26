import Link from "next/link";
import Flash from "@/components/Flash";
import { signUp } from "@/app/actions";

export const metadata = { title: "Join" };

export default async function Signup({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <div className="auth-box">
      <h1>Join the craic</h1>
      <p className="muted">Free, and it takes a minute.</p>
      <Flash error={sp.error} msg={sp.msg} />
      <form action={signUp} className="stack">
        <label>Display name<input name="display_name" maxLength={60} placeholder="e.g. Siobhán M." /></label>
        <label>
          Username <span className="muted small">(3–20 letters, numbers, _)</span>
          <input name="username" required pattern="[A-Za-z0-9_]{3,20}" autoComplete="username" />
        </label>
        <label>Email<input type="email" name="email" required autoComplete="email" /></label>
        <label>Password <span className="muted small">(8+ characters)</span><input type="password" name="password" minLength={8} required autoComplete="new-password" /></label>
        <label className="check">
          <input type="checkbox" name="agree" required /> I&apos;ve read the <Link href="/guidelines" target="_blank">community guidelines</Link> and won&apos;t post hate.
        </label>
        <button className="btn">Create account</button>
      </form>
      <p className="muted">Already have one? <Link href="/login">Sign in</Link></p>
    </div>
  );
}
