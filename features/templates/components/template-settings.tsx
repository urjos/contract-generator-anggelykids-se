import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { ErrorBanner } from '@/components/ui/error-banner';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionCard } from '@/components/ui/section-card';
import { StateView } from '@/components/ui/state-view';
import { TextButton } from '@/components/ui/text-button';
import { TextField } from '@/components/ui/text-field';
import { colors } from '@/constants/theme';
import { formatDate } from '@/lib/format';

import { toTemplateError } from '../template-errors';
import {
  conditionsTextToArray,
  conditionsToText,
  templateConditionsFormSchema,
} from '../template-schemas';
import {
  templateConditionsFromJson,
  type ContractTemplate,
} from '../template-types';
import {
  useContractTemplates,
  useCreateContractTemplateVersion,
} from '../use-templates';

function TemplateConditions({ template }: { template: ContractTemplate }) {
  const conditions = templateConditionsFromJson(template.conditions);

  return (
    <View className="gap-3">
      {conditions.map((condition, index) => (
        <View key={`${template.id}-${index}`} className="flex-row gap-2">
          <AppText className="w-5 text-label font-semibold text-brand-strong">
            {index + 1}.
          </AppText>
          <AppText className="flex-1 text-body text-ink">{condition}</AppText>
        </View>
      ))}
    </View>
  );
}

function VersionBadge({ active }: { active: boolean }) {
  return (
    <View
      className={
        active
          ? 'rounded-full border border-success bg-surface-muted px-2 py-0.5'
          : 'rounded-full border border-border bg-surface-muted px-2 py-0.5'
      }>
      <AppText
        className={
          active
            ? 'text-label font-semibold text-success'
            : 'text-label font-semibold text-ink-muted'
        }>
        {active ? 'Activa' : 'Inactiva'}
      </AppText>
    </View>
  );
}

export function TemplateSettings() {
  const templateQuery = useContractTemplates();
  const createVersion = useCreateContractTemplateVersion();
  const [editing, setEditing] = useState(false);
  const [conditionsText, setConditionsText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savedVersion, setSavedVersion] = useState<number | null>(null);
  const [expandedVersionId, setExpandedVersionId] = useState<string | null>(
    null,
  );

  if (templateQuery.isPending) {
    return (
      <SectionCard title="Plantilla del contrato">
        <View className="items-center py-6">
          <ActivityIndicator color={colors.brand} size="large" />
          <AppText className="mt-3 text-label text-ink-muted">
            Cargando plantilla...
          </AppText>
        </View>
      </SectionCard>
    );
  }

  if (templateQuery.isError) {
    return (
      <SectionCard title="Plantilla del contrato">
        <StateView
          tone="error"
          title="No pudimos cargar la plantilla"
          description={templateQuery.error.message}
          actionLabel="Reintentar"
          onAction={() => {
            void templateQuery.refetch();
          }}
        />
      </SectionCard>
    );
  }

  const templates = templateQuery.data ?? [];
  const activeTemplate = templates.find((template) => template.is_active) ?? null;
  const history = templates.filter(
    (template) => template.id !== activeTemplate?.id,
  );

  function startEditing() {
    setConditionsText(
      activeTemplate
        ? conditionsToText(templateConditionsFromJson(activeTemplate.conditions))
        : '',
    );
    setFormError(null);
    setSavedVersion(null);
    setEditing(true);
  }

  function cancelEditing() {
    setEditing(false);
    setFormError(null);
  }

  async function saveVersion() {
    setFormError(null);
    setSavedVersion(null);

    const parsed = templateConditionsFormSchema.safeParse({ conditionsText });
    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ??
          'Revisa las condiciones e inténtalo de nuevo.',
      );
      return;
    }

    try {
      const created = await createVersion.mutateAsync(
        conditionsTextToArray(conditionsText),
      );
      setSavedVersion(created.version);
      setEditing(false);
    } catch (error) {
      setFormError(toTemplateError(error).message);
    }
  }

  return (
    <SectionCard
      title="Plantilla del contrato"
      description="Las condiciones se copian al confirmar cada contrato. Un cambio crea una versión nueva y no altera contratos ya emitidos.">
      {editing ? (
        <View className="gap-4">
          <TextField
            label="Condiciones del contrato"
            required
            multiline
            value={conditionsText}
            onChangeText={setConditionsText}
            hint="Escribe una condición por línea. La versión activa anterior quedará inactiva."
            inputClassName="min-h-40"
          />

          <View className="rounded-xl border border-warning bg-surface-muted p-3">
            <AppText className="text-label font-semibold text-warning">
              Al guardar se creará la versión{" "}
              {activeTemplate ? activeTemplate.version + 1 : 1}.
            </AppText>
            <AppText className="mt-1 text-label text-ink-muted">
              Los contratos confirmados conservan las condiciones con las que
              fueron emitidos.
            </AppText>
          </View>

          {formError ? <ErrorBanner message={formError} /> : null}

          <PrimaryButton
            label="Guardar nueva versión"
            loading={createVersion.isPending}
            onPress={() => {
              void saveVersion();
            }}
          />
          <TextButton
            label="Cancelar"
            onPress={cancelEditing}
            className="self-center"
          />
        </View>
      ) : (
        <View className="gap-4">
          {activeTemplate ? (
            <View className="gap-3">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <AppText className="text-body font-semibold text-ink">
                  Versión {activeTemplate.version}
                </AppText>
                <VersionBadge active />
              </View>
              <TemplateConditions template={activeTemplate} />
              <PrimaryButton
                label="Editar condiciones"
                variant="secondary"
                onPress={startEditing}
              />
            </View>
          ) : (
            <StateView
              tone="empty"
              title="No hay una plantilla activa"
              description="Crea la primera versión para poder confirmar contratos."
              actionLabel="Crear plantilla"
              onAction={startEditing}
            />
          )}

          {savedVersion ? (
            <AppText
              accessibilityLiveRegion="polite"
              className="text-label font-semibold text-success">
              Versión {savedVersion} activada. Los contratos anteriores no
              cambiaron.
            </AppText>
          ) : null}
        </View>
      )}

      {history.length > 0 ? (
        <View className="mt-5 border-t border-border pt-4">
          <AppText className="text-label font-semibold text-ink">
            Historial de versiones
          </AppText>
          <AppText className="mt-1 text-label text-ink-muted">
            Solo lectura. Las versiones emitidas no se editan ni se eliminan.
          </AppText>
          <View className="mt-3 gap-2">
            {history.map((template) => {
              const expanded = expandedVersionId === template.id;

              return (
                <View
                  key={template.id}
                  className="rounded-xl border border-border bg-surface">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Ver condiciones de la versión ${template.version}`}
                    onPress={() =>
                      setExpandedVersionId(expanded ? null : template.id)
                    }
                    className="flex-row flex-wrap items-center justify-between gap-2 px-3 py-3">
                    <View>
                      <AppText className="text-body font-semibold text-ink">
                        Versión {template.version}
                      </AppText>
                      <AppText className="mt-1 text-label text-ink-muted">
                        {formatDate(template.created_at)}
                      </AppText>
                    </View>
                    <View className="flex-row items-center gap-2">
                      <VersionBadge active={template.is_active} />
                      <AppText className="text-label font-semibold text-brand-strong">
                        {expanded ? "Ocultar" : "Ver"}
                      </AppText>
                    </View>
                  </Pressable>
                  {expanded ? (
                    <View className="border-t border-border px-3 py-3">
                      {templateConditionsFromJson(template.conditions).length >
                      0 ? (
                        <TemplateConditions template={template} />
                      ) : (
                        <AppText className="text-label text-ink-muted">
                          Esta versión no tiene condiciones registradas.
                        </AppText>
                      )}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
    </SectionCard>
  );
}
