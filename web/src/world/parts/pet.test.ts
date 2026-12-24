import { describe, expect, it } from 'vitest';
import { Pet, trickOf, type Around, type Body } from './pet';

const phone: Around = { aspect: 390 / 844, top: .7 };
const run = (pet: Pet, seconds: number, around: Partial<Around> = {}, dt = 1 / 60, each?: () => void) => {
  for (let t = 0; t < seconds; t += dt) { pet.step(dt, { ...phone, ...around }); each?.(); }
};

describe('an animal up close in version 2', () => {
  it('is most of the way to the finger in a third of a second', () => {
    const pet = new Pet('lateral', 1);
    run(pet, .34, { hand: [.6, .5] });
    expect(pet.x).toBeGreaterThan(.45); expect(pet.y).toBeGreaterThan(.37);
  });
  it('lands in the same place on a slow phone as on a fast one', () => {
    const a = new Pet('vertical', 1), b = new Pet('vertical', 1);
    run(a, .5, { hand: [-.5, .3] }, 1 / 120); run(b, .5, { hand: [-.5, .3] }, 1 / 20);
    expect(a.x).toBeCloseTo(b.x, 1); expect(a.y).toBeCloseTo(b.y, 1);
  });
  it('turns round to follow, a little at a time, and never past facing you', () => {
    const pet = new Pet('lateral', 1);
    run(pet, .5, { hand: [.6, 0] });
    expect(Math.cos(pet.yaw)).toBeGreaterThan(.7);
    let last = pet.yaw, most = 0;
    run(pet, .8, { hand: [-.6, 0] }, 1 / 60, () => { most = Math.max(most, Math.abs(pet.yaw - last)); last = pet.yaw; });
    expect(Math.cos(pet.yaw)).toBeLessThan(-.7);
    expect(most).toBeLessThan(.4);
    expect(pet.yaw).toBeLessThan(Math.PI);
  });
  it('points its nose up as it rises', () => {
    const pet = new Pet('lateral', 1);
    run(pet, .15, { hand: [0, .7] });
    expect(pet.pitch).toBeGreaterThan(.3);
  });
  it('left alone it strolls and looks at you', () => {
    const pet = new Pet('paddle', 1);
    let far = 0, looked = false;
    run(pet, 24, {}, 1 / 30, () => { far = Math.max(far, Math.abs(pet.x)); looked ||= Math.sin(pet.yaw) > .85; });
    expect(far).toBeGreaterThan(.2); expect(looked).toBe(true);
  });
  it('turns to you when tapped', () => {
    const pet = new Pet('wing', 1);
    pet.greet(); run(pet, .8);
    expect(Math.sin(pet.yaw)).toBeGreaterThan(.8);
  });
  it('comes nearer when called and goes back after', () => {
    const pet = new Pet('vertical', 1);
    run(pet, 1.2, { near: 1 }); expect(pet.grow).toBeGreaterThan(1.3);
    run(pet, 1.5); expect(pet.grow).toBeLessThan(1.15);
  });
  it('has a trick for every body, and ends it upright', () => {
    for (const body of ['vertical', 'lateral', 'wing', 'paddle', 'drift'] as Body[]) {
      const pet = new Pet(body, 1);
      let turned = 0, moved = 0;
      pet.trick();
      run(pet, 3.6, {}, 1 / 60, () => { turned = Math.max(turned, Math.abs(pet.loop), Math.abs(pet.bank)); moved = Math.max(moved, Math.hypot(pet.x, pet.y)); });
      if (trickOf(body) !== 'pulse') expect(turned, body).toBeGreaterThan(5);
      expect(moved, body).toBeGreaterThan(.1);
      expect(pet.loop, body).toBe(0); expect(Math.abs(pet.bank), body).toBeLessThan(.6);
    }
  });
  it('stays under the waves and holds still for reduced motion', () => {
    const pet = new Pet('vertical', 1);
    run(pet, 1, { hand: [0, .9], top: .1 }); expect(pet.y).toBeLessThan(.11);
    const calm = new Pet('vertical', 1);
    calm.trick(); run(calm, 9, { still: true });
    expect(Math.hypot(calm.x, calm.y)).toBeLessThan(.01); expect(calm.loop).toBe(0);
  });
});
