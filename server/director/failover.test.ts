import { describe, expect, it } from 'vitest';
import { runWithFailover, type AttemptResult } from './failover';

const ok = (text = 'x'): AttemptResult => ({ ok: true, text, model: 'm' });
const err = (code: string): AttemptResult => ({ ok: false, code, message: code });

describe('provider failover (mocked, no network)', () => {
  it('returns the primary success without trying the secondary', async () => {
    let secondary = 0;
    const r = await runWithFailover([async () => ok('primary'), async () => { secondary++; return ok('secondary'); }]);
    expect(r).toMatchObject({ ok: true, text: 'primary' });
    expect(secondary).toBe(0);
  });

  it('falls over on a transient timeout', async () => {
    const r = await runWithFailover([async () => err('TIMEOUT'), async () => ok('secondary')]);
    expect(r).toMatchObject({ ok: true, text: 'secondary' });
  });

  it('falls over on rate-limit and unavailable', async () => {
    expect(await runWithFailover([async () => err('RATE_LIMITED'), async () => ok('s')])).toMatchObject({ ok: true });
    expect(await runWithFailover([async () => err('UNAVAILABLE'), async () => ok('s')])).toMatchObject({ ok: true });
  });

  it('falls over on an invalid (malformed) response', async () => {
    const r = await runWithFailover([async () => err('MALFORMED'), async () => ok('s')]);
    expect(r).toMatchObject({ ok: true, text: 's' });
  });

  it('does NOT fall over on a non-transient NO_KEY (user must act)', async () => {
    let secondary = 0;
    const r = await runWithFailover([async () => err('NO_KEY'), async () => { secondary++; return ok('s'); }]);
    expect(r).toMatchObject({ ok: false, code: 'NO_KEY' });
    expect(secondary).toBe(0);
  });

  it('returns the last error when every attempt fails transiently', async () => {
    const r = await runWithFailover([async () => err('TIMEOUT'), async () => err('UPSTREAM')]);
    expect(r).toMatchObject({ ok: false, code: 'UPSTREAM' });
  });
});