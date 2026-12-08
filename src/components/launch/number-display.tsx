import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import { Text } from '@/components/ui/typography';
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

function useReduceMotion() {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}

type SlotProps = {
  digit: string;
  index: number;
  duration: number;
  stagger: number;
  reduced: boolean;
  ghost: boolean;
};

function DigitSlot({ digit, index, duration, stagger, reduced, ghost }: SlotProps) {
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

  const color = ghost ? 'text-inkGhost' : 'text-ink';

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
};

/**
 * Three fixed digit slots that roll upward when the value changes. The slot
 * height never changes, so the surrounding layout stays still.
 */
export function NumberDisplay({ value, testID, duration = 240, stagger = 40 }: NumberDisplayProps) {
  const reduced = useReduceMotion();
  const digits = toDisplay(value);

  return (
    <View
      testID={testID}
      accessibilityRole="text"
      accessibilityLabel={`Número ${digits.join('')}`}
      className="flex-row justify-center"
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
        />
      ))}
    </View>
  );
}
