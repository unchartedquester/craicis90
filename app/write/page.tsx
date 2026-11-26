import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase/server";
import Flash from "@/components/Flash";
import { KINDS } from "@/lib/util";
import { submitPost } from "@/app/actions";

export const metadata = { title: "Write" };

export default async function Write({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user } = await getViewer();
  if (!user) redirect("/login?next=/write&msg=" + encodeURIComponent("Sign in (or join) to start writing."));

  return (
    <div className="narrow">
      <h1>Write something</h1>
      <p className="muted">
        Everything is read over before it goes live, to keep the place free of hate. Have a look at the{" "}
        <Link href="/guidelines">guidelines</Link>.
      </p>
      <Flash error={sp.error} msg={sp.msg} />
      <form action={submitPost} className="stack write-form">
        <fieldset className="kind-picker">
          <legend>What is it?</legend>
          {Object.entries(KINDS).map(([k, v], i) => (
            <label key={k} className="kind-option">
              <input type="radio" name="kind" value={k} defaultChecked={i === 0} required />
              <span>{v.emoji} {v.label}</span>
            </label>
          ))}
        </fieldset>
        <label>
          Title
          <input name="title" maxLength={200} required placeholder="Give it a name" />
        </label>
        <label>
          Your piece
          <textarea name="body" rows={18} maxLength={50000} required
            placeholder={"Write away. Line breaks are kept, so poems look the way you wrote them.\n\nFor a debate, set out the question and your opening argument. Readers will pick For or Against when they comment."} />
        </label>
        <label>
          Hashtags <span className="muted small">(up to 10, e.g. #dublin #love #climate)</span>
          <input name="tags" placeholder="#hashtags" />
        </label>
        <button className="btn">Send for review</button>
      </form>
    </div>
  );
}
