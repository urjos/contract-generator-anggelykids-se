-- Feature 006: versioned contract templates and administration support for the catalog.

-- Administrative ordering for the full catalog (active and inactive items).
create index if not exists service_catalog_owner_category_sort_idx
  on public.service_catalog (owner_id, category, sort_order, name);

-- Creates a new immutable template version and activates it, deactivating the
-- previous active version in the same transaction. Existing contracts keep
-- their template_snapshot and are never rewritten.
create or replace function public.create_contract_template_version(
  p_conditions jsonb
)
returns public.contract_templates
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner_id uuid := auth.uid();
  v_conditions jsonb;
  v_next_version integer;
  v_template public.contract_templates;
begin
  if v_owner_id is null then
    raise exception 'contract_forbidden' using errcode = '42501';
  end if;

  if p_conditions is null or jsonb_typeof(p_conditions) <> 'array' then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  if jsonb_array_length(p_conditions) < 1
     or jsonb_array_length(p_conditions) > 30 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_conditions) as item
    where jsonb_typeof(item) <> 'string'
       or length(btrim(item #>> '{}')) = 0
       or length(item #>> '{}') > 2000
  ) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  select jsonb_agg(btrim(item #>> '{}') order by ordinality)
  into v_conditions
  from jsonb_array_elements(p_conditions) with ordinality as item(value, ordinality);

  -- Serialize concurrent version creation for the same owner.
  perform pg_advisory_xact_lock(
    hashtextextended('contract_template_version:' || v_owner_id::text, 0)
  );

  select coalesce(max(version), 0) + 1
  into v_next_version
  from public.contract_templates
  where owner_id = v_owner_id;

  update public.contract_templates
  set is_active = false
  where owner_id = v_owner_id
    and is_active;

  insert into public.contract_templates (
    owner_id,
    version,
    conditions,
    brand_snapshot,
    is_active
  )
  values (
    v_owner_id,
    v_next_version,
    v_conditions,
    '{}'::jsonb,
    true
  )
  returning * into v_template;

  return v_template;
end;
$$;

revoke all on function public.create_contract_template_version(jsonb)
  from public, anon;
grant execute on function public.create_contract_template_version(jsonb)
  to authenticated, service_role;
