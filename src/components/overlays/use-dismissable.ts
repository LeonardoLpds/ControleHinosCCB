import { useEffect, useInsertionEffect, useRef, type RefObject } from 'react';
import { Platform } from 'react-native';
import { isTopOverlay, registerOverlay, unregisterOverlay } from './overlay-stack';

const isWeb = Platform.OS === 'web';

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function asElement(value: unknown): HTMLElement | null {
  if (!isWeb || typeof HTMLElement === 'undefined') return null;
  return value instanceof HTMLElement ? value : null;
}

function focusableWithin(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(focusableSelector));
}

/**
 * Restores focus after the overlay leaves the DOM. A dialog still open (a
 * nested sheet) owns focus, so wait for it instead of fighting it.
 */
function restoreFocus(trigger: HTMLElement | null): void {
  if (!trigger?.isConnected) return;
  let attempts = 0;
  const restore = () => {
    if (!trigger.isConnected) return;
    trigger.focus({ preventScroll: true });
    if (document.activeElement === trigger) return;
    if (document.querySelector('dialog[open]')) return;
    if (attempts++ < 60) requestAnimationFrame(restore);
  };
  requestAnimationFrame(restore);
}

export type DismissableOptions = {
  open: boolean;
  onClose: () => void;
  /** The overlay surface. Presses outside it dismiss the overlay. */
  containerRef: RefObject<unknown>;
  /** Optional element that opened the overlay; focus returns here on close. */
  triggerRef?: RefObject<unknown>;
  /** Keeps Tab and Shift+Tab inside the container while open. */
  trapFocus?: boolean;
};

/**
 * The single owner of overlay dismissal: Escape for the top-most overlay,
 * pointerdown outside the container, optional focus trap and focus restore.
 */
export function useDismissable({
  open,
  onClose,
  containerRef,
  triggerRef,
  trapFocus = false,
}: DismissableOptions): void {
  const onCloseRef = useRef(onClose);
  const capturedTriggerRef = useRef<HTMLElement | null>(null);
  const restoreOnCloseRef = useRef(true);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Runs before a platform dialog opens and moves focus, so the element that
  // was focused when the overlay opened is still the trigger.
  useInsertionEffect(() => {
    if (!open || !isWeb) return;
    const explicit = asElement(triggerRef?.current);
    capturedTriggerRef.current = explicit
      ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  }, [open, triggerRef]);

  useEffect(() => {
    if (!open) return;
    const id = Symbol('overlay');
    registerOverlay(id);
    restoreOnCloseRef.current = true;

    if (!isWeb) {
      return () => unregisterOverlay(id);
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopOverlay(id)) return;
      if (event.key === 'Escape') {
        if (event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        restoreOnCloseRef.current = true;
        onCloseRef.current();
        return;
      }
      if (!trapFocus || event.key !== 'Tab') return;
      const container = asElement(containerRef.current);
      if (!container) return;
      const focusable = focusableWithin(container);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      const inside = active instanceof Node && container.contains(active);
      if (event.shiftKey && (!inside || active === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || active === last)) {
        event.preventDefault();
        first.focus();
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!isTopOverlay(id)) return;
      const container = asElement(containerRef.current);
      if (!container) return;
      const target = event.target;
      if (target instanceof Node) {
        if (container.contains(target)) return;
        const trigger = asElement(triggerRef?.current);
        if (trigger?.contains(target)) return;
      }
      // The press moves focus to what the user hit; do not steal it back.
      restoreOnCloseRef.current = false;
      onCloseRef.current();
    };

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);

    let focusFrame = 0;
    if (trapFocus) {
      focusFrame = requestAnimationFrame(() => {
        const container = asElement(containerRef.current);
        if (!container) return;
        const active = document.activeElement;
        if (active instanceof Node && container.contains(active)) return;
        focusableWithin(container)[0]?.focus();
      });
    }

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      if (focusFrame) cancelAnimationFrame(focusFrame);
      unregisterOverlay(id);
      if (restoreOnCloseRef.current) restoreFocus(capturedTriggerRef.current);
    };
  }, [open, trapFocus, containerRef, triggerRef]);
}
