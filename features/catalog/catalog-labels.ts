import type { ServiceCategory } from './catalog-types';

export const SERVICE_CATEGORY_LABELS: Record<ServiceCategory, string> = {
  classic_themed: 'Clásicos y temáticos',
  huntrix: 'Huntrix',
  sensory_stimulation: 'Sensorial y estimulación',
  christmas: 'Navideños',
  other: 'Otros',
};

export const SERVICE_CATEGORY_OPTIONS = (
  Object.keys(SERVICE_CATEGORY_LABELS) as ServiceCategory[]
).map((value) => ({ value, label: SERVICE_CATEGORY_LABELS[value] }));

export function serviceCategoryLabel(
  category: ServiceCategory | null | undefined,
): string {
  return category ? SERVICE_CATEGORY_LABELS[category] : 'Otros';
}
