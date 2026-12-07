import { useSyncExternalStore } from 'react';
import { useWindowDimensions } from 'react-native';
import { getBreakpoint } from '@/lib/layout';
import type { Breakpoint } from '@/lib/layout';

export type Breakpoints = {
  width: number;
  height: number;
  breakpoint: Breakpoint;
  isCompact: boolean;
  isMedium: boolean;
  isExpanded: boolean;
};

const subscribe = () => () => {};
const getHydratedSnapshot = () => true;
const getServerSnapshot = () => false;

/** Window size and the current breakpoint, re-rendering on resize. */
export function useBreakpoints(): Breakpoints {
  const { width, height } = useWindowDimensions();
  // The static web export prerenders without a window, so its markup uses the
  // compact scale. The first client render must match that markup; React then
  // applies the measured size after hydration.
  const hydrated = useSyncExternalStore(subscribe, getHydratedSnapshot, getServerSnapshot);

  const measuredWidth = hydrated ? width : 0;
  const breakpoint = getBreakpoint(measuredWidth);

  return {
    width: measuredWidth,
    height: hydrated ? height : 0,
    breakpoint,
    isCompact: breakpoint === 'compact',
    isMedium: breakpoint === 'medium',
    isExpanded: breakpoint === 'expanded',
  };
}
