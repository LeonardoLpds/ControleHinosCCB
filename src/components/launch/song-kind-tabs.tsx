import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/typography';
import type { SongKind } from '@/domain/song';

export type SongKindTabsProps = {
  kind: SongKind;
  onChange: (kind: SongKind) => void;
  testIDPrefix?: string;
};

/** HINO / CORO text tabs, shared by the launch screen and the history editor. */
export function SongKindTabs({ kind, onChange, testIDPrefix = 'song-kind' }: SongKindTabsProps) {
  return (
    <View className="h-4 flex-row items-center justify-center gap-3">
      <Pressable
        testID={`${testIDPrefix}-hymn`}
        accessibilityRole="button"
        accessibilityState={{ selected: kind === 'hymn' }}
        onPress={() => onChange('hymn')}
        className="min-h-11 justify-center"
      >
        <Text
          className={`text-[12px] ${kind === 'hymn' ? 'text-text' : 'text-textTertiary'}`}
          style={{ fontFamily: 'SpaceGrotesk', fontWeight: '500', letterSpacing: 2 }}
        >
          HINO
        </Text>
      </Pressable>
      <Text className="text-[10px] text-textTertiary">/</Text>
      <Pressable
        testID={`${testIDPrefix}-chorus`}
        accessibilityRole="button"
        accessibilityState={{ selected: kind === 'chorus' }}
        onPress={() => onChange('chorus')}
        className="min-h-11 justify-center"
      >
        <Text
          className={`text-[12px] ${kind === 'chorus' ? 'text-text' : 'text-textTertiary'}`}
          style={{ fontFamily: 'SpaceGrotesk', fontWeight: '500', letterSpacing: 2 }}
        >
          CORO
        </Text>
      </Pressable>
    </View>
  );
}
