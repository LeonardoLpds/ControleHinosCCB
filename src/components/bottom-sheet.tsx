import { BottomSheet as ExpoBottomSheet } from '@expo/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useCSSVariable } from 'uniwind';
import { useDismissable } from '@/components/overlays/use-dismissable';
import { Text } from '@/components/ui/typography';

type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  testID?: string;
  children: ReactNode;
};

/**
 * Keyboard height on web, where the virtual keyboard shrinks the visual
 * viewport instead of the layout viewport. Content is padded by this inset so
 * a focused input stays above the keyboard. Desktop returns 0.
 */
function useWebKeyboardInset(): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const viewport = Platform.OS === 'web' ? window.visualViewport : null;
    if (!viewport) return;
    const update = () => {
      setInset(Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop)));
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);

  return inset;
}

/**
 * The app's single sheet shell, on top of the universal `@expo/ui` BottomSheet.
 * It keeps the call-site API (visible/onClose/title/testID) while the platform
 * implementation handles focus restore, Escape/backdrop dismissal and the
 * keyboard inset: M3 `ModalBottomSheet` on Android, a `presentationDetents`
 * sheet on iOS and an HTML `dialog` on web.
 */
export function BottomSheet({ visible, onClose, title, testID, children }: BottomSheetProps) {
  const surface = useCSSVariable('--color-surface') as string | undefined;
  const { height } = useWindowDimensions();
  const keyboardInset = useWebKeyboardInset();
  const containerRef = useRef<ScrollViewInstance>(null);

  // Escape, outside press and focus restore are owned by the overlays module.
  useDismissable({ open: visible, onClose, containerRef });

  return (
    <ExpoBottomSheet
      isPresented={visible}
      onDismiss={onClose}
      testID={testID}
      containerColor={surface}
      contentPadding={{ top: 8, bottom: 16 + keyboardInset, left: 20, right: 20 }}
    >
      <ScrollView
        ref={containerRef}
        style={{ maxHeight: height * 0.8 }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="flex-row items-center gap-3">
          {title ? <Text className="text-text text-[18px] font-bold">{title}</Text> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            onPress={onClose}
            className="ml-auto h-11 w-11 items-center justify-center active:opacity-60"
          >
            <View className="h-[14px] w-[14px]">
              <View
                className="absolute left-0 top-[6.25px] h-[1.5px] w-[14px] rotate-45 bg-text"
              />
              <View
                className="absolute left-0 top-[6.25px] h-[1.5px] w-[14px] -rotate-45 bg-text"
              />
            </View>
          </Pressable>
        </View>
        {children}
      </ScrollView>
    </ExpoBottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12 },
});
