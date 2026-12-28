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
    '15151515-aaaa-aaaa-aaaa-151515151515',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'pdf-owner@example.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  ),
  (
    '16161616-bbbb-bbbb-bbbb-161616161616',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'pdf-other@example.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  )
on conflict (id) do nothing;

insert into public.clients (id, owner_id, full_name, phone_e164)
values
  (
    '17171717-aaaa-aaaa-aaaa-171717171717',
    '15151515-aaaa-aaaa-aaaa-151515151515',
    'Cliente PDF',
    '+51987650777'
  ),
  (
    '18181818-bbbb-bbbb-bbbb-181818181818',
    '16161616-bbbb-bbbb-bbbb-161616161616',
    'Cliente PDF Ajeno',
    '+51987650778'
  );

insert into public.events (id, owner_id, client_id, event_type, starts_at, venue_address)
values
  (
    '19191919-aaaa-aaaa-aaaa-191919191919',
    '15151515-aaaa-aaaa-aaaa-151515151515',
    '17171717-aaaa-aaaa-aaaa-171717171717',
    'children_show',
    '2026-12-10T18:00:00Z',
    'Av. PDF 123'
  ),
  (
    '20202020-bbbb-bbbb-bbbb-202020202020',
    '16161616-bbbb-bbbb-bbbb-161616161616',
    '18181818-bbbb-bbbb-bbbb-181818181818',
    'private_show',
    '2026-12-11T18:00:00Z',
    'Av. PDF Ajena 456'
  );

insert into public.contract_templates (id, owner_id, version, conditions, brand_snapshot, is_active)
values (
  '21212121-aaaa-aaaa-aaaa-212121212121',
  '15151515-aaaa-aaaa-aaaa-151515151515',
  1,
  '["Condición PDF"]'::jsonb,
  '{"business_name":"Marca PDF"}'::jsonb,
  true
);

insert into public.brand_settings (
  id,
  owner_id,
  business_name,
  phone,
  whatsapp,
  social_links,
  logo_storage_path,
  signature_storage_path
)
values (
  1,
  '15151515-aaaa-aaaa-aaaa-151515151515',
  'Marca PDF',
  '+51987650777',
  '+51987650777',
  '{}'::jsonb,
  'logo.png',
  'signature.png'
)
on conflict (id) do update
set
  owner_id = excluded.owner_id,
  business_name = excluded.business_name,
  phone = excluded.phone,
  whatsapp = excluded.whatsapp,
  social_links = excluded.social_links,
  logo_storage_path = excluded.logo_storage_path,
  signature_storage_path = excluded.signature_storage_path;

insert into public.contracts (
  id,
  owner_id,
  client_id,
  event_id,
  template_id,
  description,
  total_amount_cents,
  mobility_amount_cents,
  status,
  contract_number,
  template_snapshot,
  confirmed_at
)
values
  (
    '22222222-aaaa-aaaa-aaaa-222222222222',
    '15151515-aaaa-aaaa-aaaa-151515151515',
    '17171717-aaaa-aaaa-aaaa-171717171717',
    '19191919-aaaa-aaaa-aaaa-191919191919',
    '21212121-aaaa-aaaa-aaaa-212121212121',
    'Contrato PDF',
    10000,
    1000,
    'pending_signature',
    10,
    '{}'::jsonb,
    now()
  ),
  (
    '23232323-bbbb-bbbb-bbbb-232323232323',
    '16161616-bbbb-bbbb-bbbb-161616161616',
    '18181818-bbbb-bbbb-bbbb-181818181818',
    '20202020-bbbb-bbbb-bbbb-202020202020',
    null,
    'Contrato PDF ajeno',
    20000,
    0,
    'pending_signature',
    1,
    '{}'::jsonb,
    now()
  );

insert into public.contract_payments (id, owner_id, contract_id, amount_cents, kind, method)
values (
  '24242424-aaaa-aaaa-aaaa-242424242424',
  '15151515-aaaa-aaaa-aaaa-151515151515',
  '22222222-aaaa-aaaa-aaaa-222222222222',
  1500,
  'deposit',
  'cash'
);

select is(
  (
    select public.build_contract_snapshot(c, t, b) #>> '{financials,paid_amount_cents}'
    from public.contracts c
    join public.contract_templates t on t.id = c.template_id
    join public.brand_settings b on b.owner_id = c.owner_id
    where c.id = '22222222-aaaa-aaaa-aaaa-222222222222'
  ),
  '1500',
  'the snapshot freezes the paid amount at confirmation'
);

select is(
  (
    select public.build_contract_snapshot(c, t, b) #>> '{financials,balance_cents}'
    from public.contracts c
    join public.contract_templates t on t.id = c.template_id
    join public.brand_settings b on b.owner_id = c.owner_id
    where c.id = '22222222-aaaa-aaaa-aaaa-222222222222'
  ),
  '8500',
  'the snapshot freezes the balance at confirmation'
);

select is(
  (
    select public
    from storage.buckets
    where id = 'brand-assets'
  ),
  false,
  'brand-assets is a private bucket'
);

select is(
  (
    select count(*)::int
    from storage.buckets
    where id = 'brand-assets'
      and allowed_mime_types = array['image/png']
  ),
  1,
  'brand-assets only accepts PNG files'
);

insert into public.contract_documents (
  id,
  owner_id,
  contract_id,
  storage_path,
  sha256,
  template_version
)
values (
  '25252525-aaaa-aaaa-aaaa-252525252525',
  '15151515-aaaa-aaaa-aaaa-151515151515',
  '22222222-aaaa-aaaa-aaaa-222222222222',
  '22222222-aaaa-aaaa-aaaa-222222222222/v1/contrato-00010.pdf',
  'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
  1
);

insert into storage.objects (bucket_id, name)
values
  ('brand-assets', 'logo.png'),
  ('brand-assets', 'signature.png')
on conflict do nothing;

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"15151515-aaaa-aaaa-aaaa-151515151515","role":"authenticated"}'::text,
  true
);

select is(
  (select count(*)::int from public.contract_documents),
  1,
  'the owner can read their own generated documents'
);

select is(
  (
    select count(*)::int
    from public.contract_documents
    where contract_id = '23232323-bbbb-bbbb-bbbb-232323232323'
  ),
  0,
  'the owner cannot read another owner document metadata'
);

select throws_ok(
  $$insert into public.contract_documents (
      owner_id,
      contract_id,
      storage_path,
      sha256,
      template_version
    )
    values (
      '15151515-aaaa-aaaa-aaaa-151515151515',
      '22222222-aaaa-aaaa-aaaa-222222222222',
      '22222222-aaaa-aaaa-aaaa-222222222222/v1/otro.pdf',
      'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
      1
    )$$,
  '42501',
  null,
  'the client cannot insert document metadata directly'
);

select is(
  (select count(*)::int from storage.objects where bucket_id = 'brand-assets'),
  0,
  'the client cannot read brand assets from Storage'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"16161616-bbbb-bbbb-bbbb-161616161616","role":"authenticated"}'::text,
  true
);

select is(
  (
    select count(*)::int
    from public.contract_documents
    where contract_id = '22222222-aaaa-aaaa-aaaa-222222222222'
  ),
  0,
  'another owner cannot read the first owner document metadata'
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
