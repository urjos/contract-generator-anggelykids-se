import type { Database, Tables } from '@/types/database';

export type ServiceCategory = Database['public']['Enums']['service_category'];
export type ServiceCatalogItem = Tables<'service_catalog'>;

export type CatalogItemPayload = {
  category: ServiceCategory;
  name: string;
  description: string;
  priceCents: number;
  durationMinutes: number | null;
  sortOrder: number;
  isActive: boolean;
};
