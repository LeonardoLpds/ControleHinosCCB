import { describe, expect, it } from 'vitest';
import { emptyOverlayStack, isTop, pop, push, top } from '../overlay-stack';
import type { OverlayStack } from '../overlay-stack';

const a = Symbol('a');
const b = Symbol('b');
const c = Symbol('c');

type Case = {
  name: string;
  stack: OverlayStack;
  run: (stack: OverlayStack) => OverlayStack | boolean | symbol | undefined;
  expected: OverlayStack | boolean | symbol | undefined;
};

const cases: Case[] = [
  { name: 'top of an empty stack is undefined', stack: emptyOverlayStack, run: top, expected: undefined },
  { name: 'isTop of an empty stack is false', stack: emptyOverlayStack, run: (s) => isTop(s, a), expected: false },
  { name: 'push on empty makes the id the top', stack: emptyOverlayStack, run: (s) => push(s, a), expected: [a] },
  { name: 'push appends above the previous top', stack: [a], run: (s) => push(s, b), expected: [a, b] },
  { name: 'push of an open id moves it to the top', stack: [a, b], run: (s) => push(s, a), expected: [b, a] },
  { name: 'pop removes the top', stack: [a, b], run: (s) => pop(s, b), expected: [a] },
  { name: 'pop out of order removes the middle', stack: [a, b, c], run: (s) => pop(s, b), expected: [a, c] },
  { name: 'pop of a missing id keeps the stack', stack: [a, b], run: (s) => pop(s, c), expected: [a, b] },
  { name: 'top returns the last entry', stack: [a, b, c], run: top, expected: c },
  { name: 'isTop is true only for the last entry', stack: [a, b], run: (s) => isTop(s, b), expected: true },
  { name: 'isTop is false for a lower entry', stack: [a, b], run: (s) => isTop(s, a), expected: false },
];

describe('overlay-stack', () => {
  it.each(cases)('$name', ({ stack, run, expected }) => {
    const snapshot = [...stack];
    expect(run(stack)).toEqual(expected);
    expect(stack).toEqual(snapshot);
  });
});
