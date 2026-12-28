import { getSupabase } from '@/lib/supabase';

import { toCatalogError } from './catalog-errors';
import { catalogItemPayloadSchema } from './catalog-schemas';
import type { CatalogItemPayload, ServiceCatalogItem } from './catalog-types';

export async function listServiceCatalog(): Promise<ServiceCatalogItem[]> {
  const { data, error } = await getSupabase()
    .from('service_catalog')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    throw toCatalogError(error);
  }

  return data ?? [];
}

export async function listAllServiceCatalog(): Promise<ServiceCatalogItem[]> {
  const { data, error } = await getSupabase()
    .from('service_catalog')
    .select('*')
    .order('category', { ascending: true })
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    throw toCatalogError(error);
  }

  return data ?? [];
}

export async function createServiceCatalogItem(
  input: CatalogItemPayload,
): Promise<ServiceCatalogItem> {
  const values = catalogItemPayloadSchema.parse(input);
  const { data, error } = await getSupabase()
    .from('service_catalog')
    .insert({
      category: values.category,
      name: values.name,
      description: values.description,
      price_cents: values.priceCents,
      duration_minutes: values.durationMinutes,
      sort_order: values.sortOrder,
      is_active: values.isActive,
    })
    .select('*')
    .single();

  if (error) {
    throw toCatalogError(error);
  }

  return data;
}

export async function updateServiceCatalogItem(
  id: string,
  input: CatalogItemPayload,
): Promise<ServiceCatalogItem> {
  const values = catalogItemPayloadSchema.parse(input);
  const { data, error } = await getSupabase()
    .from('service_catalog')
    .update({
      category: values.category,
      name: values.name,
      description: values.description,
      price_cents: values.priceCents,
      duration_minutes: values.durationMinutes,
      sort_order: values.sortOrder,
      is_active: values.isActive,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    throw toCatalogError(error);
  }

  return data;
}

export async function setServiceCatalogItemActive(
  id: string,
  isActive: boolean,
): Promise<ServiceCatalogItem> {
  const { data, error } = await getSupabase()
    .from('service_catalog')
    .update({ is_active: isActive })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    throw toCatalogError(error);
  }

  return data;
}
