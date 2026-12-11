import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/typography';

export type KeypadProps = {
  /** Receives `1`–`9`, `0`, `del` or `ok`. */
  onKey: (key: string) => void;
  /** Turns every key off, e.g. while a draft is pending. */
  disabled?: boolean;
  /** Turns only OK off, e.g. while the number is empty or invalid. */
  okDisabled?: boolean;
};

const rows = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['del', '0', 'ok'],
] as const;

const glyphs: Record<string, string> = { del: '⌫', ok: 'OK' };
const labels: Record<string, string> = { del: 'Apagar', ok: 'OK, confirmar' };

function keyTestID(key: string) {
  if (key === 'ok') return 'submit-performance';
  if (key === 'del') return 'keypad-del';
  return `keypad-${key}`;
}

function keyLabel(key: string) {
  if (key === 'del' || key === 'ok') return labels[key];
  return `Número ${key}`;
}

/**
 * The 3×4 launch keypad: digits, delete and OK. Every key keeps a 44 point
 * target and a required accessible name.
 */
export function Keypad({ onKey, disabled = false, okDisabled = false }: KeypadProps) {
  return (
    <View>
      {rows.map((row) => (
        <View key={row.join('-')} className="flex-row">
          {row.map((key) => {
            const isOk = key === 'ok';
            const isDelete = key === 'del';
            const keyDisabled = disabled || (isOk && okDisabled);
            return (
              <Pressable
                key={key}
                testID={keyTestID(key)}
                accessibilityRole="button"
                accessibilityLabel={keyLabel(key)}
                accessibilityState={{ disabled: keyDisabled }}
                disabled={keyDisabled}
                onPress={() => onKey(key)}
                className={[
                  'h-[66px] min-h-11 min-w-11 flex-1 items-center justify-center',
                  isOk ? 'bg-accent active:opacity-80' : 'active:bg-surfaceMuted',
                  keyDisabled ? 'opacity-40' : '',
                ].join(' ')}
              >
                <Text
                  className={
                    isOk
                      ? 'text-[13px] uppercase tracking-[3px] text-onAccent'
                      : isDelete
                        ? 'text-[27px] text-textTertiary'
                        : 'text-[27px] text-text'
                  }
                  style={
                    isOk
                      ? { fontFamily: 'Archivo', fontWeight: '500' }
                      : { fontFamily: 'SpaceGrotesk', fontWeight: '400' }
                  }
                >
                  {glyphs[key] ?? key}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
