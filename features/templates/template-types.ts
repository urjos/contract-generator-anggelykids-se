import type { Tables } from '@/types/database';

export type ContractTemplate = Tables<'contract_templates'>;

export function templateConditionsFromJson(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (condition): condition is string => typeof condition === 'string' && condition.trim().length > 0,
  );
}
