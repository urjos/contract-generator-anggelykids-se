-- Feature 005: PDF generation from the contract snapshot.

-- Private bucket for the official brand logo and representative signature.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'brand-assets',
  'brand-assets',
  false,
  5242880,
  array['image/png']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- The snapshot freezes the paid amount and balance at confirmation time so the
-- generated PDF does not depend on payments recorded later.
create or replace function public.build_contract_snapshot(
  p_contract public.contracts,
  p_template public.contract_templates,
  p_brand public.brand_settings
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_client public.clients;
  v_event public.events;
  v_paid_amount_cents integer;
begin
  select *
  into v_client
  from public.clients
  where id = p_contract.client_id
    and owner_id = p_contract.owner_id;

  if not found then
    raise exception 'contract_incomplete' using errcode = '23514';
  end if;

  select *
  into v_event
  from public.events
  where id = p_contract.event_id
    and owner_id = p_contract.owner_id
    and client_id = p_contract.client_id;

  if not found then
    raise exception 'contract_incomplete' using errcode = '23514';
  end if;

  select coalesce(sum(p.amount_cents), 0)::integer
  into v_paid_amount_cents
  from public.contract_payments p
  where p.contract_id = p_contract.id
    and p.owner_id = p_contract.owner_id;

  return jsonb_build_object(
    'schema_version', 1,
    'generated_at', now(),
    'template', jsonb_build_object(
      'id', p_template.id,
      'version', p_template.version,
      'conditions', p_template.conditions
    ),
    'brand', jsonb_build_object(
      'business_name', p_brand.business_name,
      'phone', p_brand.phone,
      'whatsapp', p_brand.whatsapp,
      'social_links', p_brand.social_links,
      'logo_storage_path', p_brand.logo_storage_path,
      'signature_storage_path', p_brand.signature_storage_path
    ),
    'contract', jsonb_build_object(
      'description', p_contract.description,
      'total_amount_cents', p_contract.total_amount_cents,
      'mobility_amount_cents', p_contract.mobility_amount_cents,
      'client_visible_notes', p_contract.client_visible_notes
    ),
    'financials', jsonb_build_object(
      'paid_amount_cents', v_paid_amount_cents,
      'balance_cents', p_contract.total_amount_cents - v_paid_amount_cents
    ),
    'client', jsonb_build_object(
      'id', v_client.id,
      'full_name', v_client.full_name,
      'phone_e164', v_client.phone_e164
    ),
    'event', jsonb_build_object(
      'id', v_event.id,
      'event_type', v_event.event_type,
      'starts_at', v_event.starts_at,
      'venue_name', v_event.venue_name,
      'venue_address', v_event.venue_address,
      'district', v_event.district,
      'city', v_event.city,
      'guest_count', v_event.guest_count
    )
  );
end;
$$;

-- Internal helper: keep it hidden from API roles after replacing the function.
revoke execute on function public.build_contract_snapshot(
  public.contracts,
  public.contract_templates,
  public.brand_settings
) from public, anon, authenticated;
