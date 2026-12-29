import { z } from 'zod';

import { centsToInput, parseSolesToCents } from '@/lib/format';

import type {
  CatalogItemPayload,
  ServiceCatalogItem,
  ServiceCategory,
} from './catalog-types';

export const serviceCategorySchema = z.enum([
  'classic_themed',
  'huntrix',
  'sensory_stimulation',
  'christmas',
  'other',
]);

export const catalogItemFormSchema = z.object({
  category: serviceCategorySchema,
  name: z
    .string()
    .trim()
    .min(2, 'Ingresa el nombre del paquete.')
    .max(120, 'El nombre es demasiado largo.'),
  description: z
    .string()
    .trim()
    .max(1000, 'La descripción es demasiado larga.')
    .optional(),
  priceInput: z
    .string()
    .trim()
    .min(1, 'Ingresa el precio del paquete.')
    .refine((value) => {
      const cents = parseSolesToCents(value);
      return cents !== null && cents >= 0;
    }, 'Ingresa un precio válido.'),
  durationInput: z
    .string()
    .trim()
    .optional()
    .refine((value) => {
      if (!value) {
        return true;
      }
      return /^\d+$/.test(value) && Number(value) > 0;
    }, 'Ingresa una duración válida en minutos.'),
  sortOrderInput: z
    .string()
    .trim()
    .optional()
    .refine((value) => {
      if (!value) {
        return true;
      }
      return /^\d+$/.test(value);
    }, 'Ingresa un orden válido.'),
  isActive: z.boolean(),
});

export type CatalogItemFormValues = z.infer<typeof catalogItemFormSchema>;

export const catalogItemPayloadSchema = z.object({
  category: serviceCategorySchema,
  name: z.string().trim().min(2).max(120),
  description: z.string().max(1000),
  priceCents: z.number().int().min(0),
  durationMinutes: z.number().int().positive().nullable(),
  sortOrder: z.number().int().min(0),
  isActive: z.boolean(),
});

export function catalogItemToFormValues(
  item: ServiceCatalogItem | null,
  defaultCategory: ServiceCategory = 'classic_themed',
): CatalogItemFormValues {
  if (!item) {
    return {
      category: defaultCategory,
      name: '',
      description: '',
      priceInput: '',
      durationInput: '',
      sortOrderInput: '0',
      isActive: true,
    };
  }

  return {
    category: item.category,
    name: item.name,
    description: item.description,
    priceInput: centsToInput(item.price_cents),
    durationInput: item.duration_minutes?.toString() ?? '',
    sortOrderInput: item.sort_order.toString(),
    isActive: item.is_active,
  };
}

export function catalogFormValuesToPayload(
  values: CatalogItemFormValues,
): CatalogItemPayload {
  const priceCents = parseSolesToCents(values.priceInput);
  if (priceCents === null) {
    throw new Error('invalid_input');
  }

  const description = values.description?.trim() ?? "";
  const duration = values.durationInput?.trim();
  const sortOrder = values.sortOrderInput?.trim();

  return {
    category: values.category,
    name: values.name.trim(),
    description,
    priceCents,
    durationMinutes: duration ? Number(duration) : null,
    sortOrder: sortOrder ? Number(sortOrder) : 0,
    isActive: values.isActive,
  };
}
