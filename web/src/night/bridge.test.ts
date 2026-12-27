import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const root = join(__dirname, '../../..'), swift = readFileSync(join(root, 'ios/Lull/Web/LullWeb.swift'), 'utf8'), night = readFileSync(join(root, 'ios/Lull/Web/LullNight.swift'), 'utf8');
const phone = globalThis as { webkit?: unknown; lullCan?: unknown; lullApp?: Record<string, (...a: unknown[]) => void> };
const said: { type: string }[] = []; let answer: unknown;
beforeEach(() => { vi.resetModules(); said.length = 0; answer = undefined; });
afterEach(() => { delete phone.webkit; delete phone.lullCan; delete phone.lullApp; });
const inApp = () => { phone.webkit = { messageHandlers: { lull: { postMessage: async (m: { type: string }) => { said.push(m); return answer; } } } }; phone.lullCan = { snore: true, head: true, health: true, awake: true, inside: true }; };

describe('the bridge to the iPhone', () => {
  it('says nothing and promises nothing in a browser', async () => {
    const b = await import('./bridge');
    expect(b.can).toEqual({}); expect(await b.listenOnPhone(true)).toBe('later'); expect(await b.followHead(true)).toBe(false); expect(await b.sleptLast(true)).toBeNull(); b.holdScreen(true);
  });
  it('asks only what the app understands, and hears what the app calls', async () => {
    inApp(); const b = await import('./bridge'), { answerPhone } = await import('../state/phone'), heard: unknown[] = [];
    b.onPhoneNews({ heard: (w) => heard.push(w), deaf: () => heard.push('deaf'), head: (a) => heard.push(a) }); answerPhone({});
    answer = 'on'; expect(await b.listenOnPhone(true)).toBe('on'); answer = 'no'; expect(await b.listenOnPhone(true)).toBe('no'); answer = true; expect(await b.followHead(true)).toBe(true);
    answer = { asleep: 432, deep: 60, rem: 90 }; expect(await b.sleptLast()).toEqual(answer); answer = null; expect(await b.sleptLast()).toBeNull(); b.holdScreen(false);
    for (const { type } of said) expect(swift, type).toContain(`case "${type}":`);
    for (const [, call] of (swift + night).matchAll(/\bask\("(heard|deaf|head)"/g)) { phone.lullApp![call](call === 'heard' ? 'snoring' : .1); }
    expect(heard.sort()).toEqual([.1, 'deaf', 'snoring']);
    // What it says it can do has the same names on both sides.
    for (const skill of ['snore', 'awake', 'inside', 'head', 'health']) expect(night).toContain(`${skill}: `);
  });
});
