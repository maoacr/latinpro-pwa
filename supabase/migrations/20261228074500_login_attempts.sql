-- Login attempts: audit trail and lockout source for the username login.
--
-- ADR-0007  login rate limiting per username and per IP with temporary lockout;
--           failed and successful logins are audited. The password is NEVER stored
--           here (nor anywhere outside the auth.users hash).
-- ADR-0015  login goes through a server-side action that applies the lockout before
--           calling Supabase Auth; it reads and writes this table with the service role.
-- ADR-0016  RLS on every table; this one has no client access at all.

create table public.login_attempts (
  id bigint generated always as identity primary key,
  username text not null,
  ip inet,
  success boolean not null,
  at timestamptz not null default now()
);

comment on table public.login_attempts is
  'Every login attempt (ADR-0007): normalized username, client IP and outcome. No password. Service role only (ADR-0015).';
comment on column public.login_attempts.username is
  'Username as typed, trimmed and lowercased. It may not exist: failures for unknown usernames are recorded too.';
comment on column public.login_attempts.ip is
  'Client IP from the request headers, when available.';
comment on column public.login_attempts.success is
  'true only when the credentials were valid and the account is active.';

-- Lockout queries: recent attempts per username and per IP.
create index login_attempts_username_at_idx on public.login_attempts (username, at desc);
create index login_attempts_ip_at_idx on public.login_attempts (ip, at desc);

-- Service role only: RLS on with no policies for anon/authenticated, and no grants.
revoke all on table public.login_attempts from public, anon, authenticated;
grant all on table public.login_attempts to service_role;

alter table public.login_attempts enable row level security;
