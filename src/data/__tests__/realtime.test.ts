import { beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeToCongregation } from '../realtime';

const mocks = vi.hoisted(() => {
  const channel = { on: vi.fn(), subscribe: vi.fn() };
  channel.on.mockReturnValue(channel);
  channel.subscribe.mockReturnValue(channel);
  return {
    channel,
    db: { channel: vi.fn(() => channel), removeChannel: vi.fn() },
  };
});

vi.mock('../client', () => ({ db: mocks.db }));

describe('subscribeToCongregation', () => {
  beforeEach(() => {
    mocks.db.channel.mockClear();
    mocks.db.removeChannel.mockClear();
  });

  it('keeps one channel per congregation and removes it with the last subscriber', () => {
    const offContext = subscribeToCongregation('congregation-1', { services: vi.fn() });
    const offScreen = subscribeToCongregation('congregation-1', { rehearsal: vi.fn() });

    expect(mocks.db.channel).toHaveBeenCalledTimes(1);

    offContext();
    expect(mocks.db.removeChannel).not.toHaveBeenCalled();

    offScreen();
    expect(mocks.db.removeChannel).toHaveBeenCalledWith(mocks.channel);
  });
});
