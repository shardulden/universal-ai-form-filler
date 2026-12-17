begin;
-- Only the SQL operator can provision or replace the single owner.
create table filler_private.members (
  uid uuid primary key references auth.users(id) on delete cascade,
  owner boolean not null default false,
  suspended boolean not null default false,
  revoked_at timestamptz,
  seen timestamptz,
  check(not (owner and suspended))
);
create unique index one_owner on filler_private.members(owner) where owner;
create table filler_private.settings (
 singleton boolean primary key default true check(singleton),
 options jsonb not null
);
insert into filler_private.settings(options) values
 ('{"provider":"openai","model":"gpt-4.1-mini","daily":20,"ai":false,"automatic":false,"google":true,"custom":true,"announcement":"","drafts":false}');
create table filler_private.events (
 happened timestamptz not null default clock_timestamp(), actor uuid,
 event text not null, target uuid
);
create index events_time on filler_private.events(happened desc);
create index events_user on filler_private.events(actor,event,happened);
revoke all on all tables in schema filler_private from public,anon,authenticated;

create function filler_private.active() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from filler_private.members m join auth.sessions s on s.user_id=m.uid
 where m.uid=auth.uid() and not m.suspended and s.id=(auth.jwt()->>'session_id')::uuid
 and (m.revoked_at is null or s.created_at>m.revoked_at)
 and (s.not_after is null or s.not_after>now()))
$$;
revoke all on function filler_private.active() from public;
grant execute on function filler_private.active() to authenticated;
create policy managed_session on public.filler_profiles as restrictive for all to authenticated
 using ((select filler_private.active())) with check ((select filler_private.active()));
alter table public.filler_profiles add column review_only boolean not null default false;
grant insert(review_only),update(review_only) on public.filler_profiles to authenticated;

create function public.platform_context() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not filler_private.active() then raise insufficient_privilege; end if;
 update filler_private.members set seen=now() where uid=auth.uid() and (seen is null or seen<now()-interval '1 minute');
 select jsonb_build_object('owner',m.owner,'uid',m.uid,'options',s.options,'usage',
  (select coalesce(jsonb_agg(row_to_json(u)),'[]') from
    (select event,happened from filler_private.events where actor=m.uid and event in ('fill','ai','ai_error') order by happened desc limit 20) u))
 into result from filler_private.members m cross join filler_private.settings s where m.uid=auth.uid();
 return result;
end $$;

create function public.platform_admin(op text, target_user uuid default null, payload jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); result jsonb;
begin
 if not filler_private.active() or not exists(select 1 from filler_private.members where uid=me and owner) then raise insufficient_privilege; end if;
 if op='overview' then
   select jsonb_build_object('options',(select options from filler_private.settings),
     'users',(select coalesce(jsonb_agg(jsonb_build_object('id',m.uid,'email',a.email,'created',a.created_at,'last',m.seen,'suspended',m.suspended,'confirmed',a.email_confirmed_at is not null) order by a.created_at desc),'[]')
       from filler_private.members m join auth.users a on a.id=m.uid where not m.owner),
     'events',(select coalesce(jsonb_agg(row_to_json(e)),'[]') from (select * from filler_private.events order by happened desc limit 100) e),
     'totals',(select coalesce(jsonb_object_agg(event,n),'{}') from (select event,count(*) n from filler_private.events group by event) t),
     'days',(select coalesce(jsonb_agg(row_to_json(d)),'[]') from (select (happened at time zone 'UTC')::date as day,count(*) filter(where event='ai') ai,count(*) filter(where event='fill') fills,count(*) filter(where event='ai_error') errors from filler_private.events where happened>now()-interval '30 days' group by 1 order by 1 desc) d)
   ) into result;
   return result;
 elsif op='invite' then
   insert into filler_private.members(uid) values(target_user) on conflict do nothing;
 elsif op in ('activate','suspend','revoke','reset') then
   update filler_private.members set suspended=case when op='suspend' then true when op='activate' then false else suspended end,
    revoked_at=case when op='activate' then revoked_at else clock_timestamp() end
    where uid=target_user and not owner;
   if not found then raise insufficient_privilege; end if;
 elsif op='settings' then
   if jsonb_typeof(payload)<>'object' or not(payload ?& array['provider','model','daily','ai','automatic','google','custom','announcement','drafts'])
     or (payload->>'daily')::integer not between 0 and 1000 or length(payload::text)>1500 then raise exception 'invalid settings'; end if;
   update filler_private.settings set options=payload;
 elsif op='signout_all' then
   update filler_private.members set revoked_at=clock_timestamp() where uid=me;
 elsif op not in ('owner_login','owner_logout','password_change') then raise insufficient_privilege;
 end if;
 insert into filler_private.events(actor,event,target) values(me,op,target_user);
 return jsonb_build_object('ok',true);
end $$;

-- Backend-only usage reservation. Counts attempts, never stores forms or prompts.
create function public.platform_log(kind text, member uuid default null) returns boolean
language plpgsql security definer set search_path='' as $$
declare cap integer;
begin
 if kind not in ('ai','ai_error','fill','owner_denied','request_failed','backend_error','login') then raise insufficient_privilege; end if;
 if kind in ('ai','fill','login') then
   perform 1 from filler_private.members where uid=member and not suspended for update;
   if not found then return false; end if;
   if kind='ai' then
     select (options->>'daily')::integer into cap from filler_private.settings where options->>'ai'='true';
     if cap is null or (select count(*) from filler_private.events where actor=member and event='ai' and happened>=date_trunc('day',now(),'UTC'))>=cap then return false; end if;
   end if;
 end if;
 insert into filler_private.events(actor,event) values(member,kind);
 return true;
end $$;
revoke all on function public.platform_log(text,uuid) from public,anon,authenticated;
grant execute on function public.platform_log(text,uuid) to service_role;
revoke all on function public.platform_context(), public.platform_admin(text,uuid,jsonb) from public,anon;
grant execute on function public.platform_context(), public.platform_admin(text,uuid,jsonb) to authenticated;
commit;
