import { getSupabase } from '@/lib/supabase';

import { TemplateError, toTemplateError } from './template-errors';
import { templateConditionsSchema } from './template-schemas';
import type { ContractTemplate } from './template-types';

export async function listContractTemplates(): Promise<ContractTemplate[]> {
  const { data, error } = await getSupabase()
    .from('contract_templates')
    .select('*')
    .order('version', { ascending: false });

  if (error) {
    throw toTemplateError(error);
  }

  return data ?? [];
}

export async function createContractTemplateVersion(
  conditions: string[],
): Promise<ContractTemplate> {
  const parsed = templateConditionsSchema.safeParse(conditions);
  if (!parsed.success) {
    throw new TemplateError(
      parsed.error.issues[0]?.message ?? 'Revisa las condiciones e inténtalo de nuevo.',
      'invalid_input',
    );
  }

  const { data, error } = await getSupabase().rpc(
    'create_contract_template_version',
    { p_conditions: parsed.data },
  );

  if (error) {
    throw toTemplateError(error);
  }
  if (!data) {
    throw new TemplateError(
      'No pudimos guardar la nueva versión. Inténtalo de nuevo.',
    );
  }

  return data;
}
