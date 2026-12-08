import { useEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { Text } from '@/components/ui/typography';
import { useReduceMotion } from '@/hooks/use-reduce-motion';

const rollEasing = Easing.bezier(0.16, 1, 0.3, 1);

export type RollingTextProps = {
  value: string;
  /** Roll duration in milliseconds. */
  duration?: number;
  textClassName?: string;
  textStyle?: StyleProp<TextStyle>;
  containerClassName?: string;
  containerStyle?: StyleProp<ViewStyle>;
  numberOfLines?: number;
  testID?: string;
};

/**
 * One line of text that pushes the previous value up and out when it changes,
 * matching NumberDisplay. The container keeps a fixed height, so nothing
 * around it moves; reduce-motion swaps the text instantly.
 */
export function RollingText({
  value,
  duration = 220,
  textClassName,
  textStyle,
  containerClassName,
  containerStyle,
  numberOfLines = 1,
  testID,
}: RollingTextProps) {
  const reduced = useReduceMotion();
  // `settled` lags one change behind while the roll runs: it is the outgoing
  // line. The animation's completion callback catches it up.
  const [settled, setSettled] = useState(value);
  const [lineHeight, setLineHeight] = useState<number | null>(null);
  const [translateY] = useState(() => new Animated.Value(0));
  const rolling = settled !== value;

  useEffect(() => {
    if (!rolling) return;
    translateY.stopAnimation();
    translateY.setValue(0);

    const animation = Animated.timing(translateY, {
      toValue: reduced || lineHeight === null ? 0 : -lineHeight,
      duration: reduced ? 0 : duration,
      easing: rollEasing,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (!finished) return;
      setSettled(value);
      translateY.setValue(0);
    });

    return () => animation.stop();
  }, [duration, lineHeight, reduced, rolling, translateY, value]);

  return (
    <View
      testID={testID}
      className={containerClassName}
      style={[
        containerStyle,
        { overflow: 'hidden' },
        lineHeight === null ? null : { height: lineHeight },
      ]}
    >
      <Animated.View style={{ transform: [{ translateY }] }}>
        {rolling && !reduced ? (
          <Text
            aria-hidden
            accessible={false}
            className={textClassName}
            style={textStyle}
            numberOfLines={numberOfLines}
          >
            {settled}
          </Text>
        ) : null}
        <Text
          className={textClassName}
          style={textStyle}
          numberOfLines={numberOfLines}
          onLayout={
            lineHeight === null
              ? (event) => setLineHeight(event.nativeEvent.layout.height)
              : undefined
          }
        >
          {value}
        </Text>
      </Animated.View>
    </View>
  );
}
