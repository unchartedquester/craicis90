-- =====================================================================
-- craicis90.com database setup
-- Paste ALL of this into Supabase > SQL Editor > New query, then press Run.
-- Run it once, on a fresh project.
-- =====================================================================

-- ---------- Profiles (one per account) ----------
create table public.profiles (
  id           uuid primary key references auth.users on delete cascade,
  username     text unique not null check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default '' check (char_length(display_name) <= 60),
  bio          text not null default '' check (char_length(bio) <= 300),
  is_admin     boolean not null default false,
  created_at   timestamptz not null default now()
);

-- Create a profile automatically when someone signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  uname text;
begin
  uname := regexp_replace(lower(coalesce(new.raw_user_meta_data->>'username', '')), '[^a-z0-9_]', '', 'g');
  uname := left(uname, 20);
  if char_length(uname) < 3 then
    uname := 'user_' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;
  if exists (select 1 from public.profiles where username = uname) then
    uname := left(uname, 15) || '_' || substr(replace(new.id::text, '-', ''), 1, 4);
  end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, uname, left(coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), uname), 60));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Is the signed-in person the site owner / a moderator?
create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

-- ---------- Posts ----------
create type public.post_kind   as enum ('article', 'story', 'poem', 'debate');
create type public.post_status as enum ('pending', 'approved', 'rejected');

create table public.posts (
  id           bigint generated always as identity primary key,
  author_id    uuid not null references public.profiles on delete cascade,
  kind         public.post_kind not null,
  title        text not null check (char_length(title) between 1 and 200),
  body         text not null check (char_length(body) between 1 and 50000),
  tags         text[] not null default '{}' check (coalesce(array_length(tags, 1), 0) <= 10),
  status       public.post_status not null default 'pending',
  review_note  text check (char_length(review_note) <= 500),
  created_at   timestamptz not null default now(),
  reviewed_at  timestamptz,
  published_at timestamptz
);
create index posts_tags_idx on public.posts using gin (tags);
create index posts_feed_idx on public.posts (status, published_at desc);
create index posts_author_idx on public.posts (author_id);

-- Stamp review/publish times when the owner approves or rejects.
create function public.posts_on_review() returns trigger
language plpgsql as $$
begin
  if new.status is distinct from old.status then
    new.reviewed_at := now();
    if new.status = 'approved' and new.published_at is null then
      new.published_at := now();
    end if;
  end if;
  return new;
end $$;
create trigger posts_on_review before update on public.posts
  for each row execute function public.posts_on_review();

-- ---------- Comments ----------
create table public.comments (
  id         bigint generated always as identity primary key,
  post_id    bigint not null references public.posts on delete cascade,
  author_id  uuid not null references public.profiles on delete cascade,
  body       text not null check (char_length(body) between 1 and 2000),
  stance     text check (stance in ('for', 'against')),
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);
create index comments_post_idx on public.comments (post_id, created_at);

-- ---------- Likes ----------
create table public.likes (
  user_id    uuid not null references public.profiles on delete cascade,
  post_id    bigint not null references public.posts on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index likes_post_idx on public.likes (post_id);

-- ---------- Follows ----------
create table public.follows (
  follower_id  uuid not null references public.profiles on delete cascade,
  following_id uuid not null references public.profiles on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index follows_following_idx on public.follows (following_id);

-- ---------- Reports (readers flag posts or comments) ----------
create table public.reports (
  id          bigint generated always as identity primary key,
  reporter_id uuid not null references public.profiles on delete cascade,
  post_id     bigint references public.posts on delete cascade,
  comment_id  bigint references public.comments on delete cascade,
  reason      text not null check (char_length(reason) between 1 and 500),
  resolved    boolean not null default false,
  created_at  timestamptz not null default now(),
  check ((post_id is null) <> (comment_id is null)),
  unique (reporter_id, post_id),
  unique (reporter_id, comment_id)
);

-- Hide a comment automatically once 3 different people report it.
create function public.auto_hide_reported_comment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.comment_id is not null
     and (select count(*) from public.reports where comment_id = new.comment_id and not resolved) >= 3 then
    update public.comments set hidden = true where id = new.comment_id;
  end if;
  return new;
end $$;
create trigger reports_auto_hide after insert on public.reports
  for each row execute function public.auto_hide_reported_comment();

-- ---------- Trending hashtags ----------
create function public.trending_tags(lim int default 20)
returns table (tag text, uses bigint)
language sql stable as $$
  select t as tag, count(*) as uses
  from public.posts, unnest(tags) as t
  where status = 'approved' and published_at > now() - interval '90 days'
  group by t
  order by uses desc, t
  limit lim
$$;
grant execute on function public.trending_tags(int) to anon, authenticated;

-- =====================================================================
-- Security rules (Row Level Security). These are what stop people from
-- publishing without approval, editing other people's work, etc.
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.posts    enable row level security;
alter table public.comments enable row level security;
alter table public.likes    enable row level security;
alter table public.follows  enable row level security;
alter table public.reports  enable row level security;

-- Profiles: anyone can read; you can edit only your own name and bio.
create policy "profiles readable" on public.profiles for select using (true);
create policy "edit own profile" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (display_name, bio) on public.profiles to authenticated;

-- Posts: the public sees approved posts only. Authors see their own.
-- New posts are always 'pending'. Only the owner can change status.
create policy "read posts" on public.posts for select
  using (status = 'approved' or author_id = auth.uid() or public.is_admin());
create policy "submit posts" on public.posts for insert
  with check (author_id = auth.uid());
create policy "owner reviews posts" on public.posts for update
  using (public.is_admin()) with check (public.is_admin());
create policy "delete own posts" on public.posts for delete
  using (author_id = auth.uid() or public.is_admin());
revoke insert, update, delete on public.posts from anon, authenticated;
grant insert (author_id, kind, title, body, tags) on public.posts to authenticated;
grant update (status, review_note) on public.posts to authenticated;
grant delete on public.posts to authenticated;

-- Comments: only on approved posts. Hidden comments disappear for everyone
-- except their author and the owner.
create policy "read comments" on public.comments for select
  using (not hidden or author_id = auth.uid() or public.is_admin());
create policy "write comments" on public.comments for insert
  with check (author_id = auth.uid()
              and exists (select 1 from public.posts p where p.id = post_id and p.status = 'approved'));
create policy "owner hides comments" on public.comments for update
  using (public.is_admin()) with check (public.is_admin());
create policy "delete own comments" on public.comments for delete
  using (author_id = auth.uid() or public.is_admin());
revoke insert, update, delete on public.comments from anon, authenticated;
grant insert (post_id, author_id, body, stance) on public.comments to authenticated;
grant update (hidden) on public.comments to authenticated;
grant delete on public.comments to authenticated;

-- Likes
create policy "read likes" on public.likes for select using (true);
create policy "like" on public.likes for insert
  with check (user_id = auth.uid()
              and exists (select 1 from public.posts p where p.id = post_id and p.status = 'approved'));
create policy "unlike" on public.likes for delete using (user_id = auth.uid());
revoke insert, update, delete on public.likes from anon;
revoke update on public.likes from authenticated;

-- Follows
create policy "read follows" on public.follows for select using (true);
create policy "follow" on public.follows for insert with check (follower_id = auth.uid());
create policy "unfollow" on public.follows for delete using (follower_id = auth.uid());
revoke insert, update, delete on public.follows from anon;
revoke update on public.follows from authenticated;

-- Reports: anyone signed in can report; only the owner can read them.
create policy "file report" on public.reports for insert with check (reporter_id = auth.uid());
create policy "owner reads reports" on public.reports for select using (public.is_admin());
create policy "owner resolves reports" on public.reports for update
  using (public.is_admin()) with check (public.is_admin());
revoke insert, update, delete on public.reports from anon;
revoke insert, update, delete on public.reports from authenticated;
grant insert (reporter_id, post_id, comment_id, reason) on public.reports to authenticated;
grant update (resolved) on public.reports to authenticated;

-- =====================================================================
-- AFTER you have signed up on the site yourself, make yourself the owner:
--   update public.profiles set is_admin = true where username = 'YOUR_USERNAME';
-- =====================================================================
