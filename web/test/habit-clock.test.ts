import { describe, expect, it } from 'vitest';
import { Habit, gait } from '../src/world/parts/habit-clock';

const running = () => {
  const habit = new Habit(gait.manta, 7);
  let time = 0;
  const step = () => habit.advance(1 / 60, time += 1 / 60, true);
  while (habit.age < 5) step();
  return { habit, step };
};

describe('a slow habit', () => {
  it('eases out when a touch ends it, never in one frame', () => {
    const { habit, step } = running();
    expect(habit.weight).toBeCloseTo(1);
    let last = habit.weight, biggest = 0;
    for (let i = 0; i < 90; i++) {
      habit.end(); step();
      biggest = Math.max(biggest, Math.abs(habit.weight - last)); last = habit.weight;
    }
    expect(biggest).toBeLessThan(.04);
    expect(habit.weight).toBe(0);
    expect(habit.age).toBe(-1);
  });

  it('comes back whole the next time', () => {
    const { habit, step } = running();
    habit.end();
    for (let i = 0; i < 90; i++) step();
    while (habit.age < 5) step();
    expect(habit.weight).toBeCloseTo(1);
  });
});
