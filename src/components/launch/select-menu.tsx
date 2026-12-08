import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/typography';
import { RollingText } from './rolling-text';

export type SelectOption = {
  value: string;
  label: string;
  testID?: string;
};

export type SelectMenuProps = {
  label: string;
  value: string;
  options: SelectOption[];
  open: boolean;
  onToggle: () => void;
  onSelect: (value: string) => void;
  align?: 'start' | 'end';
  triggerTestID?: string;
  panelTestID?: string;
  /** Keeps the panel wide enough for long option labels. */
  panelMinWidth?: number;
  /** Rolls the selected label upward when it changes. */
  animateValue?: boolean;
};

/**
 * Flat label/value trigger with a bordered panel underneath. Controlled: the
 * parent owns `open` and closes the panel on select, outside press or Escape.
 */
export function SelectMenu({
  label,
  value,
  options,
  open,
  onToggle,
  onSelect,
  align = 'start',
  triggerTestID,
  panelTestID,
  panelMinWidth,
  animateValue = false,
}: SelectMenuProps) {
  const selected = options.find((option) => option.value === value);
  const selectedLabel = selected?.label ?? value;

  return (
    <View className="relative" style={{ zIndex: open ? 20 : 0 }}>
      <Pressable
        testID={triggerTestID}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selectedLabel}`}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        className="min-h-11 justify-center gap-[5px] py-1"
      >
        <Text
          className="text-[9px] uppercase tracking-[2px] text-inkMuted"
          style={{ fontFamily: 'Archivo', fontWeight: '500' }}
        >
          {label}
        </Text>
        <View className="flex-row items-center gap-2">
          {animateValue ? (
            <RollingText
              testID={triggerTestID ? `${triggerTestID}-value` : undefined}
              value={selectedLabel}
              containerClassName="shrink"
              textClassName="text-[15px] text-ink"
              textStyle={{ fontFamily: 'SpaceGrotesk', fontWeight: '500' }}
            />
          ) : (
            <Text
              numberOfLines={1}
              className="shrink text-[15px] text-ink"
              style={{ fontFamily: 'SpaceGrotesk', fontWeight: '500' }}
            >
              {selectedLabel}
            </Text>
          )}
          <Text
            aria-hidden
            className="text-[12px] text-inkMuted"
            style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}
          >
            ⌄
          </Text>
        </View>
      </Pressable>

      {open ? (
        <View
          testID={panelTestID}
          style={panelMinWidth ? { minWidth: panelMinWidth } : undefined}
          className={[
            'absolute top-full z-10 min-w-full border border-hairline bg-paper',
            align === 'end' ? 'right-0' : 'left-0',
          ].join(' ')}
        >
          {options.map((option) => {
            const active = option.value === value;
            return (
              <Pressable
                key={option.value}
                testID={option.testID}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                accessibilityState={{ selected: active }}
                onPress={() => onSelect(option.value)}
                className={[
                  'h-11 flex-row items-center gap-3 px-3.5',
                  active ? 'bg-ink' : 'active:bg-paperSoft',
                ].join(' ')}
              >
                <Text
                  numberOfLines={1}
                  className={`text-[13px] ${active ? 'text-paper' : 'text-ink'}`}
                  style={{ fontFamily: 'SpaceGrotesk', fontWeight: active ? '500' : '400' }}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
