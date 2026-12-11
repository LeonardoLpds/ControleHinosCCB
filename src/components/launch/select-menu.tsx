import { useRef } from 'react';
import { Pressable, View } from 'react-native';
import type { HostInstance } from 'react-native';
import { useDismissable } from '@/components/overlays/use-dismissable';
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
  const containerRef = useRef<HostInstance>(null);
  const triggerRef = useRef<HostInstance>(null);

  // The overlays module owns Escape and outside press for every menu.
  useDismissable({
    open,
    onClose: () => {
      if (open) onToggle();
    },
    containerRef,
    triggerRef,
  });

  return (
    <View ref={containerRef} className="relative" style={{ zIndex: open ? 20 : 0 }}>
      <Pressable
        ref={triggerRef}
        testID={triggerTestID}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selectedLabel}`}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        className="min-h-11 justify-center gap-[5px] py-1"
      >
        <Text
          className="text-[9px] uppercase tracking-[2px] text-textTertiary"
          style={{ fontFamily: 'Archivo', fontWeight: '500' }}
        >
          {`${label} `}
        </Text>
        <View className="flex-row items-center gap-2">
          {animateValue ? (
            <RollingText
              testID={triggerTestID ? `${triggerTestID}-value` : undefined}
              value={selectedLabel}
              containerClassName="shrink"
              textClassName="text-[15px] text-text"
              textStyle={{ fontFamily: 'SpaceGrotesk', fontWeight: '500' }}
            />
          ) : (
            <Text
              numberOfLines={1}
              className="shrink text-[15px] text-text"
              style={{ fontFamily: 'SpaceGrotesk', fontWeight: '500' }}
            >
              {selectedLabel}
            </Text>
          )}
          {/* Drawn chevron: a text glyph would leak into the visible name. */}
          <View
            className="mb-[3px] h-[7px] w-[7px] border-b border-r border-textTertiary"
            style={{ transform: [{ rotate: open ? '-135deg' : '45deg' }] }}
          />
        </View>
      </Pressable>

      {open ? (
        <View
          testID={panelTestID}
          style={panelMinWidth ? { minWidth: panelMinWidth } : undefined}
          className={[
            'absolute top-full z-10 min-w-full border border-border bg-bg',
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
                  active ? 'bg-accent' : 'active:bg-surfaceMuted',
                ].join(' ')}
              >
                <Text
                  numberOfLines={1}
                  className={`text-[13px] ${active ? 'text-onAccent' : 'text-text'}`}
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
