import { BottomSheet as ExpoBottomSheet } from '@expo/ui';
import { useEffect, useInsertionEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useCSSVariable } from 'uniwind';
import { Text } from '@/components/ui/typography';

type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  testID?: string;
  children: ReactNode;
};

// Stack of visible sheets, so Escape only closes the top-most one on web.
const visibleSheets: symbol[] = [];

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
  const onCloseRef = useRef(onClose);

  // Runs before the dialog's layout effect opens it, so the trigger is still
  // focused when captured. The cleanup restores it even when the parent
  // unmounts the sheet on close, which skips @expo/ui's own restore.
  useInsertionEffect(() => {
    if (Platform.OS !== 'web' || !visible) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      if (!trigger?.isConnected) return;
      let attempts = 0;
      // The sheet makes the page inert while it is open, so focus is restored
      // on the next frames, once the dialog (and its inert lock) is gone.
      const restore = () => {
        if (!trigger.isConnected) return;
        trigger.focus({ preventScroll: true });
        if (document.activeElement === trigger) return;
        // Another sheet still owns focus; its own close restores it.
        if (document.querySelector('dialog[open]')) return;
        if (attempts++ < 60) requestAnimationFrame(restore);
      };
      requestAnimationFrame(restore);
    };
  }, [visible]);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (Platform.OS !== 'web' || !visible) return;
    const sheet = Symbol('bottom-sheet');
    visibleSheets.push(sheet);
    // Capture phase: react-native-web's TextInput stops keydown propagation,
    // so a document bubble listener never sees Escape while an input has focus.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (visibleSheets[visibleSheets.length - 1] !== sheet) return;
      event.preventDefault();
      event.stopPropagation();
      onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      const index = visibleSheets.indexOf(sheet);
      if (index !== -1) visibleSheets.splice(index, 1);
    };
  }, [visible]);

  return (
    <ExpoBottomSheet
      isPresented={visible}
      onDismiss={onClose}
      testID={testID}
      containerColor={surface}
      contentPadding={{ top: 8, bottom: 16 + keyboardInset, left: 20, right: 20 }}
    >
      <ScrollView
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
