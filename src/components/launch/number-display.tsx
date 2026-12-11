import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { Text } from '@/components/ui/typography';
import { useReduceMotion } from '@/hooks/use-reduce-motion';
import { toDisplay } from './number';

/** Height of one digit slot, in points. */
export const NUMBER_SLOT_HEIGHT = 116;

const rollEasing = Easing.bezier(0.16, 1, 0.3, 1);

const digitStyle = {
  fontFamily: 'SpaceGrotesk',
  fontWeight: '500' as const,
  fontSize: 108,
  lineHeight: NUMBER_SLOT_HEIGHT,
  letterSpacing: 0,
  textAlign: 'center' as const,
  width: '100%' as const,
};

type SlotProps = {
  digit: string;
  index: number;
  duration: number;
  stagger: number;
  reduced: boolean;
  ghost: boolean;
  invalid: boolean;
};

function DigitSlot({ digit, index, duration, stagger, reduced, ghost, invalid }: SlotProps) {
  const [translateY] = useState(() => new Animated.Value(0));
  const target = useRef(digit);
  const [resting, setResting] = useState(digit);
  const [incoming, setIncoming] = useState<string | null>(null);

  useEffect(() => {
    if (digit === target.current) return;

    // A new value can land mid-roll: snap the last target to rest and roll
    // from there, so no frame shows a stale digit.
    translateY.stopAnimation();
    const previous = target.current;
    target.current = digit;
    setResting(previous);
    setIncoming(digit);
    translateY.setValue(0);

    const animation = Animated.timing(translateY, {
      toValue: -NUMBER_SLOT_HEIGHT,
      duration: reduced ? 0 : duration,
      delay: reduced ? 0 : stagger * (2 - index),
      easing: rollEasing,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (!finished) return;
      setResting(digit);
      setIncoming(null);
      translateY.setValue(0);
    });

    return () => animation.stop();
  }, [digit, duration, index, reduced, stagger, translateY]);

  const color = ghost ? 'text-textDisabled' : invalid ? 'text-danger' : 'text-text';

  return (
    <View className="h-[116px] overflow-hidden">
      {/* Invisible zero: sizes the slot to exactly 1ch of Space Grotesk. */}
      <Text
        aria-hidden
        accessible={false}
        className="opacity-0"
        style={digitStyle}
      >
        0
      </Text>
      <Animated.View className="absolute inset-0" style={{ transform: [{ translateY }] }}>
        <Text className={color} style={digitStyle}>
          {resting}
        </Text>
        {incoming === null ? null : (
          <Text className={color} style={digitStyle}>
            {incoming}
          </Text>
        )}
      </Animated.View>
    </View>
  );
}

export type NumberDisplayProps = {
  value: string;
  testID?: string;
  /** Roll duration in milliseconds. */
  duration?: number;
  /** Extra delay per slot, applied units first. */
  stagger?: number;
  /** Paints the digits with the danger token. */
  invalid?: boolean;
  /** Changing it triggers a short horizontal shake; the first render stays still. */
  shakeKey?: number;
};

/**
 * Three fixed digit slots that roll upward when the value changes. The slot
 * height never changes, so the surrounding layout stays still.
 */
export function NumberDisplay({
  value,
  testID,
  duration = 240,
  stagger = 40,
  invalid = false,
  shakeKey = 0,
}: NumberDisplayProps) {
  const reduced = useReduceMotion();
  const digits = toDisplay(value);
  const [translateX] = useState(() => new Animated.Value(0));
  const lastShake = useRef(shakeKey);

  useEffect(() => {
    if (shakeKey === lastShake.current) return;
    lastShake.current = shakeKey;
    if (reduced) return;
    translateX.stopAnimation();
    translateX.setValue(0);
    Animated.sequence([
      Animated.timing(translateX, { toValue: -8, duration: 40, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: -6, duration: 60, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 6, duration: 60, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  }, [reduced, shakeKey, translateX]);

  return (
    <Animated.View
      testID={testID}
      accessibilityRole="text"
      accessibilityLabel={`Número ${digits.join('')}`}
      className="flex-row justify-center"
      style={{ transform: [{ translateX }] }}
    >
      {digits.map((digit, index) => (
        <DigitSlot
          key={index}
          digit={digit}
          index={index}
          duration={duration}
          stagger={stagger}
          reduced={reduced}
          ghost={value === ''}
          invalid={invalid}
        />
      ))}
    </Animated.View>
  );
}
