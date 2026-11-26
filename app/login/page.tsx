import Link from "next/link";
import Flash from "@/components/Flash";
import { signIn } from "@/app/actions";
import { safePath } from "@/lib/util";

export const metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <div className="auth-box">
      <h1>Welcome back</h1>
      <Flash error={sp.error} msg={sp.msg} />
      <form action={signIn} className="stack">
        <input type="hidden" name="next" value={safePath(sp.next)} />
        <label>Email<input type="email" name="email" required autoComplete="email" /></label>
        <label>Password<input type="password" name="password" required autoComplete="current-password" /></label>
        <button className="btn">Sign in</button>
      </form>
      <p className="muted">New here? <Link href="/signup">Make an account</Link></p>
    </div>
  );
}
