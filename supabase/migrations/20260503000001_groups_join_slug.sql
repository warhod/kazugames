-- Short opaque join_slug for friendly URLs (/j/{slug}); invite_code remains the human join secret.

alter table public.groups add column if not exists join_slug text;

update public.groups
set join_slug = lower(left(replace(id::text, '-', ''), 10))
where join_slug is null;

create unique index if not exists groups_join_slug_key on public.groups (join_slug);

alter table public.groups alter column join_slug set not null;

comment on column public.groups.join_slug is 'Public short id for /j/{slug} invite links; paired with invite_code for membership.';

-- Unauthenticated invite redirects and join-by-slug need id + invite without RLS on groups for anon.
create or replace function public.resolve_group_invite(p_join_slug text)
returns table (group_id uuid, invite_code text)
language sql
stable
security definer
set search_path = public
as $$
  select g.id, g.invite_code
  from public.groups g
  where g.join_slug = lower(trim(p_join_slug))
  limit 1;
$$;

revoke all on function public.resolve_group_invite(text) from public;
grant execute on function public.resolve_group_invite(text) to anon, authenticated;
