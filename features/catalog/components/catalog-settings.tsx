import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { SectionCard } from "@/components/ui/section-card";
import { Select, type SelectOption } from "@/components/ui/select";
import { StateView } from "@/components/ui/state-view";
import { TextButton } from "@/components/ui/text-button";
import { colors } from "@/constants/theme";
import { formatCurrencyFromCents } from "@/lib/format";

import {
  SERVICE_CATEGORY_OPTIONS,
  serviceCategoryLabel,
} from "../catalog-labels";
import { toCatalogError } from "../catalog-errors";
import type { ServiceCatalogItem, ServiceCategory } from "../catalog-types";
import {
  useAllServiceCatalog,
  useSetServiceCatalogItemActive,
} from "../use-catalog";

import { CatalogItemForm } from "./catalog-item-form";

const CATEGORY_FILTER_ALL = "all" as const;
type CategoryFilter = ServiceCategory | typeof CATEGORY_FILTER_ALL;

const CATEGORY_FILTER_OPTIONS: readonly SelectOption<CategoryFilter>[] = [
  { value: CATEGORY_FILTER_ALL, label: "Todas las categorías" },
  ...SERVICE_CATEGORY_OPTIONS,
];

type DescriptionSection = {
  label: string | null;
  content: string;
  items?: string[];
};

function splitListItems(content: string): string[] {
  return content
    .replace(/\.$/, "")
    .split(/\n+|;\s*|\s+-\s+/)
    .map((item) => item.replace(/^\s*-\s*/, "").trim())
    .filter(Boolean);
}

function formatDescriptionSections(description: string): DescriptionSection[] {
  const matches = Array.from(
    description.matchAll(/(Incluye|Regalos|Cortesías):\s*/g),
  );

  if (matches.length === 0) {
    return [{ label: null, content: description }];
  }

  return matches.map((match, index) => {
    const start = (match.index ?? 0) + match[0].length;
    const nextMatch = matches[index + 1];
    const end = nextMatch?.index ?? description.length;
    const label = match[1] ?? null;
    const content = description.slice(start, end).trim();

    if (label === 'Incluye') {
      return { label, content, items: splitListItems(content) };
    }

    return { label, content };
  });
}

export function CatalogSettings() {
  const catalogQuery = useAllServiceCatalog();
  const setActive = useSetServiceCatalogItemActive();
  const [formVisible, setFormVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<ServiceCatalogItem | null>(
    null,
  );
  const [categoryFilter, setCategoryFilter] =
    useState<CategoryFilter>("classic_themed");
  const [actionError, setActionError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  if (catalogQuery.isPending) {
    return (
      <SectionCard title="Catálogo de paquetes">
        <View className="items-center py-6">
          <ActivityIndicator color={colors.brand} size="large" />
          <AppText className="mt-3 text-label text-ink-muted">
            Cargando catálogo...
          </AppText>
        </View>
      </SectionCard>
    );
  }

  if (catalogQuery.isError) {
    return (
      <SectionCard title="Catálogo de paquetes">
        <StateView
          tone="error"
          title="No pudimos cargar el catálogo"
          description={catalogQuery.error.message}
          actionLabel="Reintentar"
          onAction={() => {
            void catalogQuery.refetch();
          }}
        />
      </SectionCard>
    );
  }

  const items = catalogQuery.data ?? [];
  const filteredItems =
    categoryFilter === CATEGORY_FILTER_ALL
      ? items
      : items.filter((item) => item.category === categoryFilter);
  const defaultCategory =
    categoryFilter === CATEGORY_FILTER_ALL ? "classic_themed" : categoryFilter;

  function openNewItem() {
    setEditingItem(null);
    setActionError(null);
    setFormVisible(true);
  }

  function openEditItem(item: ServiceCatalogItem) {
    setEditingItem(item);
    setActionError(null);
    setFormVisible(true);
  }

  function closeForm() {
    setFormVisible(false);
    setEditingItem(null);
  }

  async function toggleItem(item: ServiceCatalogItem) {
    setActionError(null);
    setUpdatingId(item.id);

    try {
      await setActive.mutateAsync({
        id: item.id,
        isActive: !item.is_active,
      });
    } catch (error) {
      setActionError(toCatalogError(error).message);
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <SectionCard
      title="Catálogo de paquetes"
      description="Los contratos nuevos toman la descripción y el precio actuales. Los contratos existentes conservan su snapshot."
    >
      <View className="gap-4">
        <Select
          label="Filtrar por categoría"
          options={CATEGORY_FILTER_OPTIONS}
          value={categoryFilter}
          onChange={setCategoryFilter}
        />

        <PrimaryButton
          label="Agregar paquete"
          variant="secondary"
          onPress={openNewItem}
        />

        {actionError ? (
          <AppText
            accessibilityLiveRegion="polite"
            className="font-semibold text-label text-danger"
          >
            {actionError}
          </AppText>
        ) : null}

        {items.length === 0 ? (
          <StateView
            tone="empty"
            title="Aún no hay paquetes"
            description="Agrega el primer paquete para usarlo al crear contratos."
            actionLabel="Agregar paquete"
            onAction={openNewItem}
          />
        ) : filteredItems.length === 0 ? (
          <StateView
            tone="empty"
            title="No hay paquetes en esta categoría"
            description="Cambia el filtro o agrega un paquete en esta categoría."
            actionLabel="Agregar paquete"
            onAction={openNewItem}
          />
        ) : (
          <View className="gap-2">
            {filteredItems.map((item) => {
              const updating = updatingId === item.id;

              return (
                <View
                  key={item.id}
                  className={
                    item.is_active
                      ? "rounded-xl border border-border bg-surface p-3"
                      : "rounded-xl border border-border bg-surface-muted p-3"
                  }
                >
                  <View className="flex-row gap-3 justify-between items-start">
                    <View className="flex-1">
                      <AppText className="font-semibold text-body text-ink">
                        {item.name}
                      </AppText>
                      <AppText className="mt-1 text-label text-ink-muted">
                        {serviceCategoryLabel(item.category)} ·{" "}
                        {formatCurrencyFromCents(item.price_cents)} · Orden{" "}
                        {item.sort_order}
                      </AppText>
                      {item.description ? (
                        <View className="mt-1 gap-1">
                          {formatDescriptionSections(item.description).map(
                            (section, index) =>
                              section.items ? (
                                <View
                                  key={`${item.id}-description-${index}`}
                                  className="gap-1">
                                  <AppText className="font-semibold text-label text-ink">
                                    {section.label}:
                                  </AppText>
                                  {section.items.map((entry, itemIndex) => (
                                    <View
                                      key={`${item.id}-description-${index}-${itemIndex}`}
                                      className="flex-row gap-2 pl-2">
                                      <AppText className="text-label text-ink-muted">
                                        •
                                      </AppText>
                                      <AppText className="flex-1 text-label text-ink-muted">
                                        {entry}
                                      </AppText>
                                    </View>
                                  ))}
                                </View>
                              ) : (
                                <AppText
                                  key={`${item.id}-description-${index}`}
                                  className="text-label text-ink-muted">
                                  {section.label ? (
                                    <AppText className="font-semibold text-ink">
                                      {section.label}:{" "}
                                    </AppText>
                                  ) : null}
                                  {section.content}
                                </AppText>
                              ),
                          )}
                        </View>
                      ) : null}
                      {item.duration_minutes ? (
                        <AppText className="mt-1 text-label text-ink-muted">
                          Duración: {item.duration_minutes} min
                        </AppText>
                      ) : null}
                    </View>
                    <View
                      className={
                        item.is_active
                          ? "rounded-full border border-success bg-surface px-2 py-0.5"
                          : "rounded-full border border-border bg-surface px-2 py-0.5"
                      }
                    >
                      <AppText
                        className={
                          item.is_active
                            ? "text-label font-semibold text-success"
                            : "text-label font-semibold text-ink-muted"
                        }
                      >
                        {item.is_active ? "Activo" : "Inactivo"}
                      </AppText>
                    </View>
                  </View>

                  <View className="flex-row gap-1 justify-end mt-2">
                    <TextButton
                      label="Editar"
                      onPress={() => openEditItem(item)}
                    />
                    <TextButton
                      label={item.is_active ? "Desactivar" : "Activar"}
                      disabled={updating}
                      onPress={() => {
                        void toggleItem(item);
                      }}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        )}

        <AppText className="text-label text-ink-muted">
          Los paquetes inactivos no se muestran al crear contratos.
        </AppText>
      </View>

      {formVisible ? (
        <CatalogItemForm
          visible
          item={editingItem}
          defaultCategory={defaultCategory}
          onClose={closeForm}
        />
      ) : null}
    </SectionCard>
  );
}
