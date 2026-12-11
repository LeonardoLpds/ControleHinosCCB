import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

const isWeb = Platform.OS === 'web';

/**
 * The heading of the route on screen. Inactive drawer screens stay mounted on
 * web, so skip anything hidden or inside an aria-hidden subtree and prefer the
 * last visible heading, which belongs to the route that just rendered.
 */
function visibleRouteHeading(): HTMLElement | null {
  const headings = Array.from(document.querySelectorAll<HTMLElement>('[data-route-heading]'));
  const visible = headings.filter((heading) =>
    heading.getClientRects().length > 0 && !heading.closest('[aria-hidden="true"]'),
  );
  return visible[visible.length - 1] ?? null;
}

/** An open dialog (sheet, modal) owns focus: never pull it to the route. */
function focusIsInsideOverlay(): boolean {
  const active = document.activeElement;
  if (!(active instanceof Element)) return false;
  return Boolean(active.closest('dialog[open], [aria-modal="true"]'));
}

/**
 * Moves focus to the new route's heading on web after navigation, so keyboard
 * and screen-reader users land on the screen they opened. The first mount is
 * skipped: there was no navigation yet.
 */
export function useRouteFocus(): void {
  const pathname = usePathname();
  const previousPathname = useRef<string | null>(null);

  useEffect(() => {
    if (!isWeb) return;
    const firstMount = previousPathname.current === null;
    previousPathname.current = pathname;
    if (firstMount) return;

    let frame = 0;
    let attempts = 0;
    let settleFrames = 2;
    const focusWhenReady = () => {
      frame = requestAnimationFrame(() => {
        // The overlay that triggered the navigation restores focus on its own
        // frame; let it settle first so the heading is not immediately stolen.
        if (settleFrames > 0) {
          settleFrames -= 1;
          focusWhenReady();
          return;
        }
        // An open sheet owns focus; leave it alone.
        if (focusIsInsideOverlay()) return;
        const heading = visibleRouteHeading();
        if (heading) {
          heading.focus({ preventScroll: true });
          return;
        }
        // The new screen can still be hidden by the navigation transition.
        if (attempts++ < 60) focusWhenReady();
      });
    };
    focusWhenReady();

    return () => cancelAnimationFrame(frame);
  }, [pathname]);
}
