import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Switch, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ModalSheet } from '@/components/ui/modal-sheet';
import { OptionChips } from '@/components/ui/option-chips';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextField } from '@/components/ui/text-field';
import { colors } from '@/constants/theme';

import { SERVICE_CATEGORY_OPTIONS } from '../catalog-labels';
import {
  catalogFormValuesToPayload,
  catalogItemFormSchema,
  catalogItemToFormValues,
  type CatalogItemFormValues,
} from '../catalog-schemas';
import { toCatalogError } from '../catalog-errors';
import type { ServiceCatalogItem } from '../catalog-types';
import {
  useCreateServiceCatalogItem,
  useUpdateServiceCatalogItem,
} from '../use-catalog';

type CatalogItemFormProps = {
  visible: boolean;
  item: ServiceCatalogItem | null;
  onClose: () => void;
};

export function CatalogItemForm({
  visible,
  item,
  onClose,
}: CatalogItemFormProps) {
  const createItem = useCreateServiceCatalogItem();
  const updateItem = useUpdateServiceCatalogItem();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<CatalogItemFormValues>({
    resolver: zodResolver(catalogItemFormSchema),
    mode: 'onTouched',
    defaultValues: catalogItemToFormValues(item),
  });

  const busy = isSubmitting || createItem.isPending || updateItem.isPending;

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);

    try {
      const payload = catalogFormValuesToPayload(values);

      if (item) {
        await updateItem.mutateAsync({ id: item.id, input: payload });
      } else {
        await createItem.mutateAsync(payload);
      }

      onClose();
    } catch (error) {
      setSubmitError(toCatalogError(error).message);
    }
  });

  return (
    <ModalSheet
      visible={visible}
      title={item ? 'Editar paquete' : 'Nuevo paquete'}
      description="Los cambios solo se aplican a contratos nuevos; los existentes conservan su snapshot."
      onClose={onClose}>
      <View className="gap-4">
        <View>
          <AppText className="mb-2 text-label font-semibold text-ink">
            Categoría
          </AppText>
          <Controller
            control={control}
            name="category"
            render={({ field, fieldState }) => (
              <View>
                <OptionChips
                  options={SERVICE_CATEGORY_OPTIONS}
                  value={field.value}
                  onChange={field.onChange}
                />
                {fieldState.error ? (
                  <AppText className="mt-2 text-label text-danger">
                    {fieldState.error.message}
                  </AppText>
                ) : null}
              </View>
            )}
          />
        </View>

        <Controller
          control={control}
          name="name"
          render={({ field, fieldState }) => (
            <TextField
              label="Nombre del paquete"
              required
              placeholder="Ej. Mega Fiesta"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="description"
          render={({ field, fieldState }) => (
            <TextField
              label="Descripción"
              multiline
              placeholder="Personajes, duración y adicionales incluidos"
              value={field.value ?? ''}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="priceInput"
          render={({ field, fieldState }) => (
            <TextField
              label="Precio (S/)"
              required
              keyboardType="decimal-pad"
              placeholder="0.00"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
            />
          )}
        />

        <View className="flex-row gap-3">
          <View className="flex-1">
            <Controller
              control={control}
              name="durationInput"
              render={({ field, fieldState }) => (
                <TextField
                  label="Duración (min)"
                  keyboardType="number-pad"
                  placeholder="Opcional"
                  value={field.value ?? ''}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={fieldState.error?.message}
                />
              )}
            />
          </View>
          <View className="flex-1">
            <Controller
              control={control}
              name="sortOrderInput"
              render={({ field, fieldState }) => (
                <TextField
                  label="Orden"
                  keyboardType="number-pad"
                  placeholder="0"
                  value={field.value ?? ''}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={fieldState.error?.message}
                />
              )}
            />
          </View>
        </View>

        <Controller
          control={control}
          name="isActive"
          render={({ field }) => (
            <View className="flex-row items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
              <View className="flex-1">
                <AppText className="text-body font-semibold text-ink">
                  Paquete activo
                </AppText>
                <AppText className="mt-1 text-label text-ink-muted">
                  Los inactivos no aparecen al crear contratos.
                </AppText>
              </View>
              <Switch
                accessibilityLabel="Paquete activo"
                trackColor={{ false: colors.border, true: colors.brand }}
                thumbColor={colors.surface}
                value={field.value}
                onValueChange={field.onChange}
              />
            </View>
          )}
        />

        {submitError ? <ErrorBanner message={submitError} /> : null}

        <PrimaryButton
          label={item ? 'Guardar cambios' : 'Agregar paquete'}
          loading={busy}
          onPress={() => {
            void onSubmit();
          }}
        />
      </View>
    </ModalSheet>
  );
}
