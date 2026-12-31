import { act, renderHook } from '@testing-library/react';
import useSky from './useSky';

/* Reduced motion makes the sky jump straight to its target, so nothing here waits on a time-lapse. */
beforeEach(() => {
  window.matchMedia = jest.fn(() => ({ matches: true }));
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 5, 15, 12, 0));
});

afterEach(() => {
  jest.useRealTimers();
  delete window.matchMedia;
});

test('follows the local clock', () => {
  const { result } = renderHook(() => useSky());
  expect(result.current.clock).toBe('12:00');
  expect(result.current.isLive).toBe(true);
  expect(result.current.isHeld).toBe(false);
  expect(result.current.sky.tone).toBe('light');
});

test('rests at night while the away switch is tripped, and returns when it resets', () => {
  const { result, rerender } = renderHook(({ asleep }) => useSky({ asleep }), {
    initialProps: { asleep: false },
  });

  rerender({ asleep: true });
  expect(result.current.sky.label).toBe('Night');
  expect(result.current.isHeld).toBe(true);
  expect(result.current.isLive).toBe(false);

  /* The clock moving on does not wake it. */
  act(() => { jest.advanceTimersByTime(5 * 60 * 1000); });
  expect(result.current.sky.label).toBe('Night');

  rerender({ asleep: false });
  expect(result.current.clock).toBe('12:05');
  expect(result.current.isLive).toBe(true);
});

test('starts at night when the switch has already tripped', () => {
  const { result } = renderHook(() => useSky({ asleep: true }));
  expect(result.current.sky.label).toBe('Night');
  expect(result.current.isHeld).toBe(true);
});

test('a preview leaves the held night and comes back to it', () => {
  const { result } = renderHook(() => useSky({ asleep: true }));
  act(() => { result.current.cycle(); });
  expect(result.current.isHeld).toBe(false);
  expect(result.current.sky.label).not.toBe('Night');
  act(() => { result.current.cycle(); });
  act(() => { result.current.cycle(); });
  act(() => { result.current.cycle(); });
  act(() => { result.current.cycle(); });
  expect(result.current.isHeld).toBe(true);
  expect(result.current.sky.label).toBe('Night');
});
