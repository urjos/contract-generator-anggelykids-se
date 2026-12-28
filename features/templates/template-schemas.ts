import { z } from 'zod';

export const MAX_TEMPLATE_CONDITIONS = 30;
export const MAX_TEMPLATE_CONDITION_LENGTH = 2000;

export const templateConditionsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, 'Cada condición debe tener contenido.')
      .max(
        MAX_TEMPLATE_CONDITION_LENGTH,
        `Cada condición puede tener hasta ${MAX_TEMPLATE_CONDITION_LENGTH} caracteres.`,
      ),
  )
  .min(1, 'Agrega al menos una condición.')
  .max(MAX_TEMPLATE_CONDITIONS, `Puedes agregar hasta ${MAX_TEMPLATE_CONDITIONS} condiciones.`);

export const templateConditionsFormSchema = z.object({
  conditionsText: z
    .string()
    .trim()
    .min(1, 'Agrega al menos una condición.')
    .superRefine((value, context) => {
      const conditions = conditionsTextToArray(value);

      if (conditions.length === 0) {
        context.addIssue({
          code: 'custom',
          message: 'Agrega al menos una condición.',
        });
        return;
      }

      if (conditions.length > MAX_TEMPLATE_CONDITIONS) {
        context.addIssue({
          code: 'custom',
          message: `Puedes agregar hasta ${MAX_TEMPLATE_CONDITIONS} condiciones.`,
        });
      }

      const tooLong = conditions.some(
        (condition) => condition.length > MAX_TEMPLATE_CONDITION_LENGTH,
      );
      if (tooLong) {
        context.addIssue({
          code: 'custom',
          message: `Cada condición puede tener hasta ${MAX_TEMPLATE_CONDITION_LENGTH} caracteres.`,
        });
      }
    }),
});

export type TemplateConditionsFormValues = z.infer<
  typeof templateConditionsFormSchema
>;

export function conditionsTextToArray(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((condition) => condition.trim())
    .filter((condition) => condition.length > 0);
}

export function conditionsToText(conditions: string[]): string {
  return conditions.join('\n');
}
