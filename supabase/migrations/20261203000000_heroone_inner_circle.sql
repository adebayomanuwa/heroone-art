-- ═══════════════════════════════════════════════════════════════════
-- heroone.art · Inner Circle subscribers
--
-- Lives inside the private `heroone` schema alongside tracks, events
-- and bookings. Safe to run more than once in Supabase -> SQL Editor.
--
--   heroone_subscribe(jsonb)               server only (service role)  /api/subscribe
--   heroone_studio_subscribers(int)        signed-in admins only       /studio
-- ═══════════════════════════════════════════════════════════════════

create schema if not exists heroone;
revoke all on schema heroone from public, anon, authenticated;

create table if not exists heroone.subscribers (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  email         text not null,
  email_norm    text generated always as (lower(trim(email))) stored,
  page          text,
  referrer_host text,
  utm_source    text,
  utm_medium    text,
  utm_campaign  text,
  country       text,
  city          text,
  status        text not null default 'active' check (status in ('active', 'unsubscribed'))
);

create unique index if not exists subscribers_email_norm_uidx on heroone.subscribers (email_norm);
create index if not exists subscribers_created_idx on heroone.subscribers (created_at desc);

alter table heroone.subscribers enable row level security;
revoke all on heroone.subscribers from public, anon, authenticated;

create or replace function public.heroone_subscribe(p_row jsonb)
returns void
language plpgsql volatile security definer set search_path = heroone, public
as $$
declare
  v_email text := trim(coalesce(p_row ->> 'email', ''));
begin
  if v_email = '' then
    raise exception 'email required';
  end if;

  insert into heroone.subscribers (email, page, referrer_host, utm_source, utm_medium, utm_campaign, country, city, status)
  values (
    v_email,
    nullif(p_row ->> 'page', ''),
    nullif(p_row ->> 'referrer_host', ''),
    nullif(p_row ->> 'utm_source', ''),
    nullif(p_row ->> 'utm_medium', ''),
    nullif(p_row ->> 'utm_campaign', ''),
    nullif(p_row ->> 'country', ''),
    nullif(p_row ->> 'city', ''),
    'active'
  )
  on conflict (email_norm) do update set
    updated_at = now(),
    status = 'active',
    page = coalesce(excluded.page, heroone.subscribers.page),
    country = coalesce(excluded.country, heroone.subscribers.country),
    city = coalesce(excluded.city, heroone.subscribers.city);
end;
$$;

revoke all on function public.heroone_subscribe(jsonb) from public, anon, authenticated;
grant execute on function public.heroone_subscribe(jsonb) to service_role;

create or replace function public.heroone_studio_subscribers(p_limit int default 200)
returns jsonb
language plpgsql stable security definer set search_path = heroone, public
as $$
begin
  if not public.heroone_is_studio_admin() then
    raise exception 'not authorised' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'created_at', s.created_at,
        'email', s.email,
        'page', s.page,
        'source', coalesce(nullif(s.utm_source, ''), nullif(s.referrer_host, ''), 'direct'),
        'country', s.country,
        'city', s.city,
        'status', s.status
      ) order by s.created_at desc
    )
    from (
      select * from heroone.subscribers
      order by created_at desc
      limit greatest(1, least(p_limit, 2000))
    ) s
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.heroone_studio_subscribers(int) from public, anon;
grant execute on function public.heroone_studio_subscribers(int) to authenticated;
