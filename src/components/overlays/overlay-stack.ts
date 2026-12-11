/**
 * Pure stack of open overlays. The top-most entry is the only one allowed to
 * answer Escape or an outside press, so nested sheets, drawers and menus close
 * one layer at a time.
 */
export type OverlayId = symbol;
export type OverlayStack = readonly OverlayId[];

export const emptyOverlayStack: OverlayStack = [];

/** Adds an overlay on top; pushing an already open id moves it to the top. */
export function push(stack: OverlayStack, id: OverlayId): OverlayStack {
  return [...stack.filter((entry) => entry !== id), id];
}

/** Removes an overlay wherever it is; popping a missing id keeps the stack. */
export function pop(stack: OverlayStack, id: OverlayId): OverlayStack {
  return stack.filter((entry) => entry !== id);
}

export function top(stack: OverlayStack): OverlayId | undefined {
  return stack[stack.length - 1];
}

export function isTop(stack: OverlayStack, id: OverlayId): boolean {
  return top(stack) === id;
}

// One stack for the running app. It lives here, never inside a component.
let activeStack: OverlayStack = emptyOverlayStack;

export function registerOverlay(id: OverlayId): void {
  activeStack = push(activeStack, id);
}

export function unregisterOverlay(id: OverlayId): void {
  activeStack = pop(activeStack, id);
}

export function isTopOverlay(id: OverlayId): boolean {
  return isTop(activeStack, id);
}
