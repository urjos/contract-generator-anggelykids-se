import { Check, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { ModalSheet } from '@/components/ui/modal-sheet';
import { colors } from '@/constants/theme';
import { cn } from '@/lib/cn';

export type SelectOption<T extends string> = {
  value: T;
  label: string;
  description?: string;
};

type SelectProps<T extends string> = {
  label: string;
  options: readonly SelectOption<T>[];
  value: T | null | undefined;
  onChange: (value: T) => void;
  placeholder?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
  modalTitle?: string;
};

export function Select<T extends string>({
  label,
  options,
  value,
  onChange,
  placeholder = 'Seleccionar',
  error,
  hint,
  required = false,
  disabled = false,
  modalTitle,
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value) ?? null;

  return (
    <View>
      <AppText className="mb-2 text-label font-semibold text-ink">
        {label}
        {required ? <AppText className="text-danger"> *</AppText> : null}
      </AppText>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: selected?.label ?? placeholder }}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        className={cn(
          'min-h-12 flex-row items-center justify-between gap-3 rounded-xl border bg-surface px-4 py-2',
          error ? 'border-danger' : 'border-border',
          disabled && 'bg-surface-muted opacity-60',
        )}>
        <AppText
          className={cn(
            'flex-1 text-body',
            selected ? 'text-ink' : 'text-ink-muted',
          )}>
          {selected?.label ?? placeholder}
        </AppText>
        <ChevronDown color={colors['ink-muted']} size={18} />
      </Pressable>

      {hint && !error ? (
        <AppText className="mt-2 text-label text-ink-muted">{hint}</AppText>
      ) : null}
      {error ? (
        <AppText
          accessibilityLiveRegion="polite"
          className="mt-2 text-label text-danger">
          {error}
        </AppText>
      ) : null}

      <ModalSheet
        visible={open}
        title={modalTitle ?? label}
        onClose={() => setOpen(false)}>
        <View className="gap-2">
          {options.map((option) => {
            const isSelected = option.value === value;

            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={cn(
                  'min-h-12 flex-row items-center justify-between gap-3 rounded-xl border px-4 py-3',
                  isSelected
                    ? 'border-brand bg-surface-muted'
                    : 'border-border bg-surface',
                )}>
                <View className="flex-1">
                  <AppText
                    className={cn(
                      'text-body',
                      isSelected ? 'font-semibold text-ink' : 'text-ink',
                    )}>
                    {option.label}
                  </AppText>
                  {option.description ? (
                    <AppText className="mt-1 text-label text-ink-muted">
                      {option.description}
                    </AppText>
                  ) : null}
                </View>
                {isSelected ? <Check color={colors.brand} size={18} /> : null}
              </Pressable>
            );
          })}
        </View>
      </ModalSheet>
    </View>
  );
}
