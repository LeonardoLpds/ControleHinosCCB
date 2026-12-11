import { Platform, type TextProps } from 'react-native';

/**
 * Web-only marker for a route's main heading. `tabIndex=-1` makes it a
 * programmatic focus target outside the Tab order, and `data-route-heading`
 * lets `useRouteFocus` find it after navigation. Native renders unchanged.
 */
export const routeHeadingProps: TextProps = Platform.OS === 'web'
  ? ({
      tabIndex: -1,
      dataSet: { routeHeading: '' },
    } as unknown as TextProps)
  : {};
