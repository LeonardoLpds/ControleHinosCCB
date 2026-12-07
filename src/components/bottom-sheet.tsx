import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/typography';

type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  testID?: string;
  children: ReactNode;
};

export function BottomSheet({ visible, onClose, title, testID, children }: BottomSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay} className="bg-scrim">
        <Pressable
          testID="bottom-sheet-backdrop"
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          onPress={onClose}
          style={styles.backdrop}
        />
        <View testID={testID} style={styles.sheet} className="bg-surface shadow-overlay">
          <View style={styles.handle} className="bg-border" />
          {title ? <Text className="text-text text-[18px] font-bold">{title}</Text> : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  sheet: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 12,
  },
  handle: { width: 42, height: 5, borderRadius: 3, alignSelf: 'center' },
});
