-- ═══════════════════════════════════════════════════════════════════
-- heroone.art · Studio: totals for the period before the one on screen
--
-- Lets each Studio tile show its change against the previous period
-- (for example the 30 days before the last 30). Counts are made the same
-- way as heroone_studio_stats, so the two always agree.
-- Read-only. Safe to run more than once in Supabase -> SQL Editor.
--
--   heroone_studio_previous(int, text)     signed-in admins only       /studio
-- ═══════════════════════════════════════════════════════════════════

create or replace function public.heroone_studio_previous(p_days int default 30, p_track text default null)
returns jsonb
language plpgsql stable security definer set search_path = heroone, public
as $$
declare
  span  interval    := make_interval(days => greatest(1, least(p_days, 3650)));
  upto  timestamptz := now() - span;
  since timestamptz := now() - span - span;
  result jsonb;
begin
  if not public.heroone_is_studio_admin() then
    raise exception 'not authorised' using errcode = '42501';
  end if;

  with ev as (
    select * from heroone.events
    where ts >= since and ts < upto
      and (p_track is null or track_id = p_track or type = 'pageview')
  ),
  listens as (
    select listen_id,
           bool_or(type = 'stream_30s') as streamed,
           bool_or(type = 'complete')   as completed,
           max(coalesce(listened_s, 0)) as listened_s,
           min(coalesce(visitor_id, ip_hash)) as who
    from ev where listen_id is not null and type <> 'pageview'
    group by listen_id
    having bool_or(type = 'play')
  )
  select jsonb_build_object(
    'range_days', p_days,
    'from', since,
    'to', upto,
    'totals', jsonb_build_object(
      'pageviews',       (select count(*) from ev where type = 'pageview'),
      'visitors',        (select count(distinct coalesce(visitor_id, ip_hash)) from ev where type = 'pageview'),
      'plays',           (select count(*) from listens),
      'streams_30s',     (select count(*) from listens where streamed),
      'completions',     (select count(*) from listens where completed),
      'listeners',       (select count(distinct who) from listens),
      'listening_hours', (select round((coalesce(sum(listened_s), 0) / 3600.0)::numeric, 1) from listens)
    )
  ) into result;

  return result;
end;
$$;

revoke all on function public.heroone_studio_previous(int, text) from public, anon;
grant execute on function public.heroone_studio_previous(int, text) to authenticated;
