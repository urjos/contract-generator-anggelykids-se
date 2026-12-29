import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';

type ModalSheetProps = {
  visible: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
};

export function ModalSheet({
  visible,
  title,
  description,
  onClose,
  children,
  footer,
}: ModalSheetProps) {
  const insets = useSafeAreaInsets();
  const [slideAnim] = useState(() => new Animated.Value(80));
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [containerHeight, setContainerHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (!visible) {
      slideAnim.setValue(80);
      return;
    }

    Animated.timing(slideAnim, {
      toValue: 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [slideAnim, visible]);

  const effectiveKeyboardVisible = visible && keyboardVisible;
  const sheetMaxHeight =
    containerHeight > 0
      ? Math.round(containerHeight * (effectiveKeyboardVisible ? 0.96 : 0.9))
      : '90%';
  const bottomPadding =
    Platform.OS === 'android' && effectiveKeyboardVisible ? 16 : insets.bottom + 20;

  return (
    <Modal
      animationType="fade"
      transparent
      visible={visible}
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        onLayout={(event) => {
          const nextHeight = event.nativeEvent.layout.height;
          if (nextHeight > 0) {
            setContainerHeight(nextHeight);
          }
        }}
        className="flex-1 justify-end">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          className="absolute inset-0 bg-ink/40"
        />
        <Animated.View
          className="rounded-t-3xl bg-surface px-5 pt-5"
          style={{
            maxHeight: sheetMaxHeight,
            paddingBottom: bottomPadding,
            transform: [{ translateY: slideAnim }],
          }}>
          <View className="flex-row items-start justify-between gap-3">
            <View className="flex-1">
              <AppText className="text-xl font-semibold text-ink">{title}</AppText>
              {description ? (
                <AppText className="mt-1 text-label text-ink-muted">
                  {description}
                </AppText>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              hitSlop={8}
              onPress={onClose}
              className="items-center justify-center w-11 h-11 rounded-full bg-surface-muted">
              <AppText className="text-lg font-semibold text-brand-strong">×</AppText>
            </Pressable>
          </View>

          <ScrollView
            style={{ flexGrow: 0, flexShrink: 1 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerClassName="py-4">
            {children}
          </ScrollView>

          {footer ? <View className="pt-2">{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
