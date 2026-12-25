-- Apex schema. Run once in the SQL Editor of the APEX Supabase project (not Shahkar Prep's).
-- Only Apex's server reads these tables, using the secret key: RLS is on with no policies, so the public key sees nothing.
create table public.members (
  id uuid primary key references auth.users (id) on delete cascade,
  login text not null unique,
  created_at timestamptz not null default now()
);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique, -- shown as APX-12
  title text not null check (length(trim(title)) between 1 and 200),
  description text not null default '',
  type text not null default 'task' check (type in ('bug', 'task', 'story')),
  status text not null default 'todo' check (status in ('backlog', 'todo', 'in_progress', 'done')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  assignee_id uuid references public.members (id) on delete set null,
  created_by uuid references public.members (id) on delete set null,
  -- Set only on tickets that came from Shahkar Prep
  source text check (source in ('flag', 'feedback')),
  source_id uuid,
  source_status text,      -- Shahkar's status when we last saw it; a difference means it changed over there
  source_label text,       -- e.g. "Flag · Student name"
  source_created_at timestamptz,
  reply text,              -- the answer the student sees
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  done_at timestamptz,
  unique (source, source_id)
);
create index on public.tickets (status, done_at);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  author_id uuid references public.members (id) on delete set null,
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on public.comments (ticket_id, created_at);

create function public.touch_ticket() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status = 'done' then new.done_at := coalesce(new.done_at, now()); else new.done_at := null; end if;
  return new;
end $$;
create trigger touch before insert or update on public.tickets for each row execute function public.touch_ticket();

alter table public.members enable row level security;
alter table public.tickets enable row level security;
alter table public.comments enable row level security;
revoke all on public.members, public.tickets, public.comments from anon, authenticated;
grant all on public.members, public.tickets, public.comments to service_role;
