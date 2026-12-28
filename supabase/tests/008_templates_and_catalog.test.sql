begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

insert into auth.users (
  id,
  instance_id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at
)
values
  (
    'a6666666-6666-6666-6666-666666666666',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'templates-owner@example.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  ),
  (
    'b7777777-7777-7777-7777-777777777777',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'templates-other@example.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  )
on conflict (id) do nothing;

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"a6666666-6666-6666-6666-666666666666","role":"authenticated"}'::text,
  true
);

select public.create_contract_template_version(
  '["Primera condición", "Segunda condición"]'::jsonb
);

select is(
  (
    select version
    from public.contract_templates
    where owner_id = 'a6666666-6666-6666-6666-666666666666'
      and is_active
  ),
  1,
  'the first template version starts at 1'
);
select is(
  (
    select count(*)::int
    from public.contract_templates
    where owner_id = 'a6666666-6666-6666-6666-666666666666'
      and is_active
  ),
  1,
  'there is exactly one active template version'
);
select is(
  (
    select conditions->>1
    from public.contract_templates
    where owner_id = 'a6666666-6666-6666-6666-666666666666'
      and version = 1
  ),
  'Segunda condición',
  'conditions keep their order'
);

select public.create_contract_template_version(
  '["Condición corregida", "Otra condición"]'::jsonb
);

select is(
  (
    select version
    from public.contract_templates
    where owner_id = 'a6666666-6666-6666-6666-666666666666'
      and is_active
  ),
  2,
  'saving creates the next template version'
);
select is(
  (
    select count(*)::int
    from public.contract_templates
    where owner_id = 'a6666666-6666-6666-6666-666666666666'
      and is_active
  ),
  1,
  'creating a version keeps a single active template'
);
select is(
  (
    select is_active
    from public.contract_templates
    where owner_id = 'a6666666-6666-6666-6666-666666666666'
      and version = 1
  ),
  false,
  'the previous template version becomes inactive'
);
select is(
  (
    select conditions->>0
    from public.contract_templates
    where owner_id = 'a6666666-6666-6666-6666-666666666666'
      and version = 1
  ),
  'Primera condición',
  'the previous template version keeps its original conditions'
);
select is(
  (
    select conditions->>0
    from public.contract_templates
    where owner_id = 'a6666666-6666-6666-6666-666666666666'
      and version = 2
  ),
  'Condición corregida',
  'the active template version exposes the new conditions'
);

select throws_ok(
  $$select public.create_contract_template_version('[]'::jsonb)$$,
  '22023',
  null,
  'empty conditions are rejected'
);
select throws_ok(
  $$select public.create_contract_template_version('{}'::jsonb)$$,
  '22023',
  null,
  'non-array conditions are rejected'
);
select throws_ok(
  $$select public.create_contract_template_version('["   "]'::jsonb)$$,
  '22023',
  null,
  'blank conditions are rejected'
);
select throws_ok(
  $$update public.contract_templates
    set conditions = '["Alterada"]'::jsonb
    where owner_id = 'a6666666-6666-6666-6666-666666666666'
      and version = 1$$,
  '42501',
  null,
  'issued template conditions cannot be edited'
);
select throws_ok(
  $$delete from public.contract_templates
    where owner_id = 'a6666666-6666-6666-6666-666666666666'
      and version = 1$$,
  '42501',
  null,
  'template versions cannot be deleted'
);

insert into public.service_catalog (
  id,
  owner_id,
  category,
  name,
  description,
  price_cents,
  sort_order
)
values (
  'c6666666-6666-6666-6666-666666666666',
  'a6666666-6666-6666-6666-666666666666',
  'classic_themed',
  'Paquete Uno',
  'Descripción uno',
  25000,
  1
);

select is(
  (
    select count(*)::int
    from public.service_catalog
    where owner_id = 'a6666666-6666-6666-6666-666666666666'
  ),
  1,
  'the owner can create catalog items'
);
select lives_ok(
  $$update public.service_catalog
    set price_cents = 29900
    where id = 'c6666666-6666-6666-6666-666666666666'$$,
  'the owner can edit catalog items'
);
select is(
  (
    select price_cents
    from public.service_catalog
    where id = 'c6666666-6666-6666-6666-666666666666'
  ),
  29900,
  'the edited catalog price is stored'
);
select throws_ok(
  $$insert into public.service_catalog (
      owner_id,
      category,
      name,
      price_cents
    )
    values (
      'a6666666-6666-6666-6666-666666666666',
      'classic_themed',
      'paquete uno',
      25000
    )$$,
  '23505',
  null,
  'duplicate catalog names are rejected inside a category'
);
select lives_ok(
  $$update public.service_catalog
    set is_active = false
    where id = 'c6666666-6666-6666-6666-666666666666'$$,
  'the owner can deactivate a catalog item'
);
select is(
  (
    select is_active
    from public.service_catalog
    where id = 'c6666666-6666-6666-6666-666666666666'
  ),
  false,
  'the catalog item stays stored after deactivation'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"b7777777-7777-7777-7777-777777777777","role":"authenticated"}'::text,
  true
);

select is(
  (select count(*)::int from public.contract_templates),
  0,
  'another owner cannot read template versions'
);
select is(
  (select count(*)::int from public.service_catalog),
  0,
  'another owner cannot read catalog items'
);
select lives_ok(
  $$update public.service_catalog
    set price_cents = 1
    where id = 'c6666666-6666-6666-6666-666666666666'$$,
  'another owner cannot update foreign catalog items'
);
select is(
  (
    select price_cents
    from public.service_catalog
    where id = 'c6666666-6666-6666-6666-666666666666'
  ),
  null,
  'the foreign catalog item is still hidden and unchanged'
);

reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}'::text, true);

select throws_ok(
  $$select count(*) from public.service_catalog$$,
  '42501',
  null,
  'anon cannot read the service catalog'
);
select throws_ok(
  $$select public.create_contract_template_version('["Anónima"]'::jsonb)$$,
  '42501',
  null,
  'anon cannot create template versions'
);

reset role;

do $$
begin
  if extensions.num_failed() > 0 then
    raise exception 'pgTAP failed: % assertion(s)', extensions.num_failed();
  end if;
end;
$$;

select * from finish();
rollback;
