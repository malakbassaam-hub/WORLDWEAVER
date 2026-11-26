import { describe, expect, it } from 'vitest';
import { validateHumanLensReview } from './humanlens';

const base = {
  summary: 'The room reads as a house, not a museum.',
  degraded: false,
  findings: [] as unknown[],
};

describe('director: HumanLens review validation (untrusted model output)', () => {
  it('accepts a minimal valid review with no findings', () => {
    const v = validateHumanLensReview(base);
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.review.findings).toEqual([]);
  });

  it('rejects an unknown top-level property', () => {
    const v = validateHumanLensReview({ ...base, extra: 1 });
    expect(v.ok).toBe(false);
  });

  it('rejects more findings than the limit', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({
      id: `f${i}`,
      category: 'geometry',
      severity: 'info',
      message: 'x',
      evidence: 'x',
      confidence: 0.5,
      verification: 'x',
    }));
    const v = validateHumanLensReview({ ...base, findings: many });
    expect(v.ok).toBe(false);
  });

  it('accepts a well-formed finding with no repair', () => {
    const v = validateHumanLensReview({
      ...base,
      findings: [{ id: 'f1', category: 'coherence', severity: 'critical', message: 'x', evidence: 'x', confidence: 0.9, verification: 'x' }],
    });
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.review.findings[0]!.repair).toBeUndefined();
  });

  it('rejects a finding missing a required field', () => {
    const v = validateHumanLensReview({ ...base, findings: [{ id: 'f1', category: 'coherence', severity: 'critical', message: 'x', confidence: 0.9 }] });
    expect(v.ok).toBe(false);
  });

  it('rejects an invalid confidence (out of 0-1)', () => {
    const v = validateHumanLensReview({ ...base, findings: [{ id: 'f1', category: 'coherence', severity: 'critical', message: 'x', evidence: 'x', confidence: 1.5, verification: 'x' }] });
    expect(v.ok).toBe(false);
  });

  it('rejects an invalid affectedRef shape', () => {
    const v = validateHumanLensReview({ ...base, findings: [{ id: 'f1', category: 'geometry', severity: 'info', message: 'x', evidence: 'x', confidence: 0.5, verification: 'x', affectedRef: 'not-a-ref' }] });
    expect(v.ok).toBe(false);
  });

  it('accepts a finding with a valid repair operation (hide)', () => {
    const v = validateHumanLensReview({
      ...base,
      findings: [{ id: 'f1', category: 'geometry', severity: 'warning', message: 'x', evidence: 'x', confidence: 0.6, verification: 'x', affectedRef: 'e3', repair: { op: 'hide', target: 'e3' } }],
    });
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.review.findings[0]!.repair).toEqual({ op: 'hide', target: 'e3' });
  });

  it('rejects a finding whose repair is not a real operation shape (the "no arbitrary instructions" rule)', () => {
    const v = validateHumanLensReview({
      ...base,
      findings: [{ id: 'f1', category: 'geometry', severity: 'warning', message: 'x', evidence: 'x', confidence: 0.6, verification: 'x', repair: { op: 'run_script', code: 'alert(1)' } }],
    });
    expect(v.ok).toBe(false);
  });

  it('rejects a repair with an out-of-range value even though the op name is valid', () => {
    const v = validateHumanLensReview({
      ...base,
      findings: [{ id: 'f1', category: 'geometry', severity: 'warning', message: 'x', evidence: 'x', confidence: 0.6, verification: 'x', repair: { op: 'glow', target: 'e3', glow: 999 } }],
    });
    expect(v.ok).toBe(false);
  });
});
