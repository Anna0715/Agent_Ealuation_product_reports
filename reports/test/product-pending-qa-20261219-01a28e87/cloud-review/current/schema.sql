-- AI 助手云端人工复核：在 Supabase SQL Editor 以项目管理员执行。
-- 1. 先执行本文件；2. 执行按原报告生成的 seed.sql；3. 在 Auth 创建/邀请用户，
-- 4. 管理员添加 ai_review_members(report_id,user_id,name,role)。浏览器只使用
-- publishable/anon key + 用户 JWT，绝不能放 service_role key。重复执行不清空数据。
-- 本迁移仅修改 ai_review_* 对象；不改整个 public schema 的默认权限。
-- ai_review_private 是内部实现 schema，禁止加入项目 Data API 的 Exposed schemas。
-- public RPC 仅作 SECURITY INVOKER 包装；特权实现只存在于 ai_review_private。
-- 官方安全依据：
-- https://supabase.com/docs/guides/database/postgres/row-level-security
-- https://supabase.com/docs/guides/database/functions
-- https://supabase.com/docs/guides/auth/auth-anonymous

begin;

create schema if not exists ai_review_private;
comment on schema ai_review_private is
  'AI review internal privileged implementation. Never add to Data API Exposed schemas.';
revoke all on schema ai_review_private from public, anon, authenticated;
-- INVOKER 包装需要按调用用户解析内部函数；只授予 USAGE，不授予 CREATE。
grant usage on schema ai_review_private to authenticated;

create table if not exists public.ai_review_reports (
  report_id text primary key check (report_id ~ '^review-[a-f0-9]{24}$'),
  run_id text not null check (char_length(run_id) between 1 and 200),
  environment text not null check (environment in ('test', 'pre', 'prod', 'combined')),
  source_digest text not null check (source_digest ~ '^[a-f0-9]{64}$'),
  revision bigint not null default 0 check (revision between 0 and 9007199254740991),
  created_at timestamptz not null default now()
);

create table if not exists public.ai_review_members (
  report_id text not null references public.ai_review_reports(report_id),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (
    char_length(name) between 1 and 100
    and name ~ U&'[^\0009-\000d\001c-\0020\0085\00a0\1680\2000-\200a\2028-\2029\202f\205f\3000]'
    and name !~ '[[:cntrl:]]'
  ),
  role text not null check (role in ('viewer', 'reviewer')),
  created_at timestamptz not null default now(),
  primary key (report_id, user_id)
);

-- 这里只登记固定 case_id，绝不保存/接受原始 Gold、Trace、自动裁判或原判。
create table if not exists public.ai_review_cases (
  report_id text not null references public.ai_review_reports(report_id),
  case_id text not null check (case_id ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$'),
  version bigint not null default 0 check (version between 0 and 9007199254740991),
  override jsonb default null check (override is null or jsonb_typeof(override) = 'object'),
  updated_by uuid,
  updated_at timestamptz,
  primary key (report_id, case_id)
);

-- 没有用户侧更新/删除入口；actor/name 为保存时的可信身份快照。
-- actor 不外键关联 auth.users，删除账号后仍保留完整审计证据。
create table if not exists public.ai_review_history (
  report_id text not null,
  revision bigint not null check (revision between 1 and 9007199254740991),
  case_id text not null,
  actor uuid not null,
  actor_name text not null,
  at timestamptz not null default now(),
  before_override jsonb,
  after_override jsonb,
  primary key (report_id, revision),
  foreign key (report_id, case_id) references public.ai_review_cases(report_id, case_id)
);

-- 覆盖成员账号和逐用例审计的外键查询，避免用户撤销/审计检索时全表扫描。
create index if not exists ai_review_members_user_id_idx on public.ai_review_members(user_id);
create index if not exists ai_review_history_report_case_idx on public.ai_review_history(report_id, case_id);

alter table public.ai_review_reports enable row level security;
alter table public.ai_review_members enable row level security;
alter table public.ai_review_cases enable row level security;
alter table public.ai_review_history enable row level security;

revoke all on table public.ai_review_reports, public.ai_review_members,
  public.ai_review_cases, public.ai_review_history from public, anon, authenticated;
grant select on table public.ai_review_reports, public.ai_review_members,
  public.ai_review_cases, public.ai_review_history to authenticated;

-- 成员只能看见自己的授权。其余表依赖此策略，不发生成员表递归查询。
do $policies$
begin
  if not exists (select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'ai_review_members' and policyname = 'ai_review_members_self') then
    create policy ai_review_members_self on public.ai_review_members
      for select to authenticated using (
        user_id = (select auth.uid())
        and coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') <> 'true'
      );
  end if;
  if not exists (select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'ai_review_reports' and policyname = 'ai_review_reports_member') then
    create policy ai_review_reports_member on public.ai_review_reports
      for select to authenticated using (exists (
        select 1 from public.ai_review_members m
        where m.report_id = ai_review_reports.report_id and m.user_id = (select auth.uid())
      ));
  end if;
  if not exists (select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'ai_review_cases' and policyname = 'ai_review_cases_member') then
    create policy ai_review_cases_member on public.ai_review_cases
      for select to authenticated using (exists (
        select 1 from public.ai_review_members m
        where m.report_id = ai_review_cases.report_id and m.user_id = (select auth.uid())
      ));
  end if;
  if not exists (select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'ai_review_history' and policyname = 'ai_review_history_member') then
    create policy ai_review_history_member on public.ai_review_history
      for select to authenticated using (exists (
        select 1 from public.ai_review_members m
        where m.report_id = ai_review_history.report_id and m.user_id = (select auth.uid())
      ));
  end if;
end;
$policies$;

create or replace function ai_review_private.review_namespace(p_run_id text, p_environment text)
returns text language sql immutable set search_path = '' as $$
  select case when p_run_id ~ '^space-task-(api|mac|ios)-' then
    'space-task:' || p_environment || ':' || split_part(p_run_id,'-',3) else null end
$$;
revoke all on function ai_review_private.review_namespace(text,text) from public,anon,authenticated;

create or replace function ai_review_private.ai_review_snapshot(p_report_id text, p_source_digest text)
returns jsonb language plpgsql security definer set search_path = '' set timezone = 'UTC' as $snapshot$
declare
  v_actor uuid := auth.uid();
  v_report public.ai_review_reports%rowtype;
  v_member public.ai_review_members%rowtype;
  v_namespace text;
  v_cases jsonb;
  v_history jsonb;
  v_revision bigint;
begin
  if v_actor is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
    raise exception using errcode='42501',message='AUTH_REQUIRED';
  end if;
  if p_report_id is null or p_report_id !~ '^review-[a-f0-9]{24}$'
    or p_source_digest is null or p_source_digest !~ '^[a-f0-9]{64}$' then
    raise exception using errcode='22023',message='INVALID_REPORT_IDENTITY';
  end if;
  select * into v_report from public.ai_review_reports where report_id=p_report_id for share;
  if not found then raise exception using errcode='42501',message='REPORT_ACCESS_DENIED'; end if;
  select * into v_member from public.ai_review_members where report_id=p_report_id and user_id=v_actor for share;
  if not found then raise exception using errcode='42501',message='REPORT_ACCESS_DENIED'; end if;
  if v_report.source_digest<>p_source_digest then raise exception using errcode='P0001',message='SOURCE_MISMATCH'; end if;
  v_namespace:=ai_review_private.review_namespace(v_report.run_id,v_report.environment);
  if v_namespace is null then
    select coalesce(jsonb_agg(jsonb_build_object('case_id',c.case_id,'version',c.version,'override',c.override,
      'updated_by',c.updated_by,'updated_at',c.updated_at) order by c.case_id),'[]'::jsonb) into v_cases
      from public.ai_review_cases c where c.report_id=p_report_id;
    select coalesce(jsonb_agg(jsonb_build_object('revision',h.revision,'case_id',h.case_id,'actor',h.actor,
      'actor_name',h.actor_name,'at',h.at,'before',h.before_override,'after',h.after_override) order by h.revision),'[]'::jsonb)
      into v_history from public.ai_review_history h where h.report_id=p_report_id;
    v_revision:=v_report.revision;
  else
    -- One statement gives a consistent view of all inherited decisions and audits.
    with events as (
      select h.*,row_number() over(order by h.at,h.report_id,h.revision) as seq,
        row_number() over(partition by h.case_id order by h.at,h.report_id,h.revision) as case_version,
        lag(h.after_override) over(partition by h.case_id order by h.at,h.report_id,h.revision) as previous
      from public.ai_review_history h join public.ai_review_reports r on r.report_id=h.report_id
      where ai_review_private.review_namespace(r.run_id,r.environment)=v_namespace
        and exists(select 1 from public.ai_review_cases c where c.report_id=p_report_id and c.case_id=h.case_id)
    ), last_event as (select distinct on(case_id) * from events order by case_id,case_version desc)
    select
      (select coalesce(jsonb_agg(jsonb_build_object('case_id',c.case_id,'version',coalesce(e.case_version,0),
         'override',e.after_override,'updated_by',e.actor,'updated_at',e.at) order by c.case_id),'[]'::jsonb)
       from public.ai_review_cases c left join last_event e on c.case_id=e.case_id where c.report_id=p_report_id),
      (select coalesce(jsonb_agg(jsonb_build_object('revision',seq,'case_id',case_id,'actor',actor,'actor_name',actor_name,
         'at',at,'before',previous,'after',after_override,'source_report_id',report_id,'source_revision',revision,
         'source_before',before_override) order by seq),'[]'::jsonb) from events),
      (select count(*) from events)
      into v_cases,v_history,v_revision;
  end if;
  return jsonb_build_object('schema','ai_assistant.cloud_review.v1',
    'identity',jsonb_build_object('report_id',v_report.report_id,'run_id',v_report.run_id,'environment',v_report.environment,'source_digest',v_report.source_digest),
    'revision',v_revision,'current_actor',jsonb_build_object('id',v_actor,'name',v_member.name,'role',v_member.role),
    'cases',v_cases,'history',v_history);
end;
$snapshot$;

create or replace function ai_review_private.ai_review_save(
  p_report_id text,
  p_source_digest text,
  p_case_id text,
  p_base_version bigint,
  p_override jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
set timezone = 'UTC'
as $save$
declare
  v_actor uuid := auth.uid();
  v_report public.ai_review_reports%rowtype;
  v_member public.ai_review_members%rowtype;
  v_case public.ai_review_cases%rowtype;
  v_override jsonb := nullif(p_override, 'null'::jsonb);
  v_namespace text;
  v_effective_version bigint;
  v_category jsonb;
  v_category_text text;
  v_reason text;
  -- 与 Python str.strip() 的 Unicode 空白集合一致；POSIX space 会遗漏 NBSP 等。
  v_nonblank_pattern constant text := U&'[^\0009-\000d\001c-\0020\0085\00a0\1680\2000-\200a\2028-\2029\202f\205f\3000]';
  v_seen text[] := array[]::text[];
  v_revision bigint;
  v_at timestamptz := clock_timestamp();
begin
  if v_actor is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true' then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;
  if p_report_id is null or p_report_id !~ '^review-[a-f0-9]{24}$'
    or p_source_digest is null or p_source_digest !~ '^[a-f0-9]{64}$' then
    raise exception using errcode = '22023', message = 'INVALID_REPORT_IDENTITY';
  end if;
  if p_case_id is null or p_case_id !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$'
    or p_base_version is null or p_base_version < 0 or p_base_version > 9007199254740991 then
    raise exception using errcode = '22023', message = 'INVALID_CASE_VERSION';
  end if;

  -- 同一报告保存串行化，但冲突只比较目标 case：不同 case 可以独立改判。
  select * into v_report from public.ai_review_reports
    where report_id = p_report_id for update;
  if not found then
    raise exception using errcode = '42501', message = 'REPORT_ACCESS_DENIED';
  end if;
  select * into v_member from public.ai_review_members
    where report_id = p_report_id and user_id = v_actor for share;
  if not found or v_member.role <> 'reviewer' then
    raise exception using errcode = '42501', message = 'REVIEW_PERMISSION_REQUIRED';
  end if;
  if v_report.source_digest <> p_source_digest then
    raise exception using errcode = 'P0001', message = 'SOURCE_MISMATCH';
  end if;
  v_namespace := ai_review_private.review_namespace(v_report.run_id, v_report.environment);
  if v_namespace is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_namespace,0));
  end if;
  select * into v_case from public.ai_review_cases
    where report_id = p_report_id and case_id = p_case_id;
  if not found then
    raise exception using errcode = '22023', message = 'UNKNOWN_CASE';
  end if;
  v_effective_version := v_case.version;
  if v_namespace is not null then
    select count(*) into v_effective_version from public.ai_review_history h
      join public.ai_review_reports r on r.report_id=h.report_id
      where h.case_id=p_case_id and ai_review_private.review_namespace(r.run_id,r.environment)=v_namespace;
    select h.after_override into v_case.override from public.ai_review_history h
      join public.ai_review_reports r on r.report_id=h.report_id
      where h.case_id=p_case_id and ai_review_private.review_namespace(r.run_id,r.environment)=v_namespace
      order by h.at desc,h.report_id desc,h.revision desc limit 1;
    -- Assign the real event time only after the namespace lock; chronological
    -- audit projection must agree with serialized write order.
    v_at := clock_timestamp();
  end if;
  if v_effective_version <> p_base_version then
    raise exception using errcode = 'P0001', message = 'VERSION_CONFLICT',
      detail = 'Reload the latest snapshot and explicitly resolve this case.';
  end if;

  if v_override is not null then
    if jsonb_typeof(v_override) <> 'object' or pg_column_size(v_override) > 262144 then
      raise exception using errcode = '22023', message = 'INVALID_OVERRIDE';
    end if;
    if not (v_override ?& array['business_status', 'business_reason', 'failure_categories'])
      or exists (select 1 from jsonb_object_keys(v_override) as k(key)
        where k.key <> all(array['business_status', 'business_reason', 'failure_categories'])) then
      raise exception using errcode = '22023', message = 'INVALID_OVERRIDE_FIELDS';
    end if;
    if jsonb_typeof(v_override -> 'business_status') <> 'string'
      or v_override ->> 'business_status' not in ('pass', 'fail', 'skip', 'pending_qa', 'deferred', 'pending_fix')
      or jsonb_typeof(v_override -> 'business_reason') <> 'string'
      or jsonb_typeof(v_override -> 'failure_categories') <> 'array' then
      raise exception using errcode = '22023', message = 'INVALID_OVERRIDE_TYPES';
    end if;
    v_reason := v_override ->> 'business_reason';
    if char_length(v_reason) not between 1 and 6000 or v_reason !~ v_nonblank_pattern
      or regexp_replace(v_reason, E'[\n\t]', '', 'g') ~ '[[:cntrl:]]' then
      raise exception using errcode = '22023', message = 'INVALID_REVIEW_REASON';
    end if;
    if jsonb_array_length(v_override -> 'failure_categories') > 20
      or (v_override ->> 'business_status' not in ('fail', 'pending_fix')
        and jsonb_array_length(v_override -> 'failure_categories') <> 0) then
      raise exception using errcode = '22023', message = 'INVALID_FAILURE_CATEGORIES';
    end if;
    for v_category in select value from jsonb_array_elements(v_override -> 'failure_categories') loop
      v_category_text := v_category #>> '{}';
      if jsonb_typeof(v_category) <> 'string' or char_length(v_category_text) not between 1 and 100
        or v_category_text !~ v_nonblank_pattern or v_category_text ~ '[[:cntrl:]]'
        or v_category_text = any(v_seen) then
        raise exception using errcode = '22023', message = 'INVALID_FAILURE_CATEGORY';
      end if;
      v_seen := array_append(v_seen, v_category_text);
    end loop;
  end if;

  -- 未修改不新增审计版本；过期客户端即使发送相同值也先报 VERSION_CONFLICT。
  if v_case.override is not distinct from v_override then
    return ai_review_private.ai_review_snapshot(p_report_id, p_source_digest);
  end if;
  if v_report.revision = 9007199254740991 or v_effective_version = 9007199254740991 then
    raise exception using errcode = '22003', message = 'VERSION_LIMIT_REACHED';
  end if;

  v_revision := v_report.revision + 1;
  update public.ai_review_cases set override = v_override, version = v_effective_version + 1,
    updated_by = v_actor, updated_at = v_at
    where report_id = p_report_id and case_id = p_case_id;
  update public.ai_review_reports set revision = v_revision where report_id = p_report_id;
  insert into public.ai_review_history
    (report_id, revision, case_id, actor, actor_name, at, before_override, after_override)
    values (p_report_id, v_revision, p_case_id, v_actor, v_member.name, v_at, v_case.override, v_override);
  return ai_review_private.ai_review_snapshot(p_report_id, p_source_digest);
end;
$save$;

-- 私有实现即使通过直接 SQL 调用，也执行 auth.uid/匿名用户/成员权限检查。
-- PostgreSQL 新函数默认给 PUBLIC EXECUTE，必须显式收回，再只授予已登录角色。
revoke all on function ai_review_private.ai_review_snapshot(text, text) from public, anon, authenticated;
revoke all on function ai_review_private.ai_review_save(text, text, text, bigint, jsonb) from public, anon, authenticated;
grant execute on function ai_review_private.ai_review_snapshot(text, text) to authenticated;
grant execute on function ai_review_private.ai_review_save(text, text, text, bigint, jsonb) to authenticated;

-- 公开 API 名称/参数保持兼容；不在暴露 schema 放置 SECURITY DEFINER 函数。
create or replace function public.ai_review_snapshot(p_report_id text, p_source_digest text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
set timezone = 'UTC'
as $snapshot_rpc$
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true' then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;
  return ai_review_private.ai_review_snapshot(p_report_id, p_source_digest);
end;
$snapshot_rpc$;

create or replace function public.ai_review_save(
  p_report_id text,
  p_source_digest text,
  p_case_id text,
  p_base_version bigint,
  p_override jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
set timezone = 'UTC'
as $save_rpc$
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true' then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;
  return ai_review_private.ai_review_save(p_report_id, p_source_digest, p_case_id, p_base_version, p_override);
end;
$save_rpc$;

revoke all on function public.ai_review_snapshot(text, text) from public, anon, authenticated;
revoke all on function public.ai_review_save(text, text, text, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.ai_review_snapshot(text, text) to authenticated;
grant execute on function public.ai_review_save(text, text, text, bigint, jsonb) to authenticated;

commit;
