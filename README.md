# Craic Is 90 (craicis90.com)

A community writing site: people sign up, post articles, short stories, poems and debates with #hashtags, and every piece waits in a moderation queue until the owner approves it. Readers can follow writers, like posts, comment, take sides in debates, and report anything nasty.

Built with **Next.js** (the website) on **Vercel** and **Supabase** (accounts + database). All three have free plans that are plenty for starting out.

---

## Going live: step by step

You'll need about 45 minutes. You don't need to install anything on your computer.

### 1. Put the code on GitHub

1. Make a free account at **github.com** if you don't have one.
2. Click **+** (top right) → **New repository**. Name it `craicis90`, choose **Private**, and click **Create repository**.
3. On the next page click **uploading an existing file**.
4. Unzip `craicis90.zip`, open the `craicis90` folder, select **everything inside it** and drag it onto the GitHub page. (Make sure the `app`, `components`, `lib` and `supabase` folders come along.)
5. Click **Commit changes**.

### 2. Set up the database (Supabase)

1. Go to **supabase.com** → **Start your project** → sign in with GitHub.
2. **New project**. Name: `craicis90`. Make up a strong database password and save it somewhere. Region: **West EU (Ireland)**. Click **Create new project** and wait a minute or two.
3. In the left menu open **SQL Editor** → **New query**.
4. Open the file `supabase/schema.sql`, copy **all** of it, paste it in, and click **Run**. You should see "Success. No rows returned".
5. Click the **Connect** button at the top of the page (or go to **Project Settings → API Keys**). Copy two things into a note:
   - the **Project URL** (looks like `https://abcd1234.supabase.co`)
   - the **anon / publishable** key (a long string, it is safe to put in a website)

   Never copy the **service_role / secret** key anywhere.

### 3. Put the site online (Vercel)

1. Go to **vercel.com** → **Sign Up** → **Continue with GitHub** (the free "Hobby" plan).
2. Click **Add New… → Project**, find `craicis90` and click **Import**.
3. Open **Environment Variables** and add these three:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | your Project URL from step 2 |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | your anon / publishable key |
   | `NEXT_PUBLIC_SITE_URL` | `https://craicis90.com` |

4. Click **Deploy**. After a couple of minutes you get a link like `craicis90.vercel.app`. The site works there already.

### 4. Point craicis90.com at it (GoDaddy)

1. In Vercel, open your project → **Settings → Domains**. Type `craicis90.com` and click **Add**. When asked, choose the option that also adds `www.craicis90.com` (redirecting to `craicis90.com`).
2. Vercel will now show the DNS records it wants (an **A** record for `@` and a **CNAME** for `www`). Keep that page open.
3. In another tab sign in to **godaddy.com** → **My Products** → next to craicis90.com click **DNS** (or **Manage DNS**).
4. Find the **A** record with name **@** (it may point to "Parked"). Click the pencil, set **Value** to the IP address Vercel showed you (often `76.76.21.21`), and save. If there's more than one A record for @, delete the extras.
5. Find the **CNAME** with name **www**. Edit it so the **Value** is what Vercel showed (often `cname.vercel-dns.com`). Save.
6. If GoDaddy has **Forwarding** turned on for the domain, turn it off.
7. Go back to Vercel. Within 5–60 minutes the domains turn green ("Valid Configuration") and Vercel adds the padlock (HTTPS) for you.

### 5. Tell Supabase the site's address

In Supabase: **Authentication → URL Configuration**.

- **Site URL**: `https://craicis90.com`
- **Redirect URLs**: click **Add URL** and add `https://craicis90.com/**`, and also `https://craicis90.vercel.app/**` (use your real vercel.app address).

This makes the "confirm your email" links come back to your site.

### 6. Make yourself the owner

1. Go to `https://craicis90.com/signup` and make your own account. Confirm your email.
2. In Supabase open **SQL Editor → New query**, paste this with your username, and **Run**:

   ```sql
   update public.profiles set is_admin = true where username = 'yourusername';
   ```

3. Refresh the site. You'll see **Queue** in the top menu. That's your moderation page.

### 7. Emails (worth doing before you invite people)

Supabase's built-in email sender only sends a handful of sign-up emails per hour, which is fine for testing but not for a launch. Pick one:

- **Easiest:** Supabase → **Authentication → Sign In / Providers → Email** → turn off **Confirm email**. People can sign up and start straight away (they still can't publish anything without your approval).
- **Better:** make a free account at **resend.com**, verify craicis90.com there (it gives you a few DNS records to add in GoDaddy, the same way as step 4), then in Supabase → **Authentication → Emails → SMTP Settings** paste in Resend's SMTP details. Free for 3,000 emails a month.

---

## Running it day to day

- **Approving posts:** click **Queue**. Each waiting piece has **Read the full piece**, then **Approve & publish** or **Reject** (you can add a note the writer will see).
- **Reports:** readers can report posts and comments. They show up under the queue too. You can unpublish a post, hide a comment, or just close the report.
- **Comments** go up straight away so conversations flow. A comment reported by 3 different people hides itself until you look at it.
- **Taking something down later:** open any post while signed in as owner and use **Owner controls → Unpublish**.
- **Adding a helper moderator:** run the same `update … set is_admin = true` line with their username.

## Good to know about the free plans

- **Supabase free** pauses a project after a week with **no visits at all**. If that happens, log in to Supabase and click **Restore**. Once people are using the site it won't pause.
- Free limits (500 MB database, 50,000 monthly users on Supabase; generous traffic on Vercel Hobby) are far more than a new site needs. Text posts are tiny.
- **Changing things later:** any edit to the files on GitHub makes Vercel rebuild and update the site automatically within a couple of minutes.

## For developers

```bash
cp .env.example .env.local   # fill in your Supabase URL and anon key
npm install
npm run dev                  # http://localhost:3000
```

- `supabase/schema.sql`: tables and the security rules (Row Level Security). The rules are what enforce "nothing is public until approved", so they hold even if someone calls the database directly.
- `app/actions.ts`: everything that changes data (sign up, post, like, follow, comment, report, moderate).
- `app/admin/page.tsx`: the moderation queue.
