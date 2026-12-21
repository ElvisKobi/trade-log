// Tests for lib/sync.js. Run with: npm test
import { describe, it, expect } from 'vitest';
import { stamp, pickSettings, mergeByKey } from './sync.js';

describe('stamp', () => {
  it('turns both time formats into the same text', () => {
    expect(stamp({ updatedAt: '2026-12-21T03:57:12.123Z' })).toBe('2026-12-21T03:57:12.123Z');
    expect(stamp(null, '2026-12-21T03:57:12.123456+00:00')).toBe('2026-12-21T03:57:12.123Z');
  });
  it('is empty when there is no time', () => {
    expect(stamp({})).toBe('');
    expect(stamp(null, null)).toBe('');
  });
});

describe('pickSettings', () => {
  const older = { maxLoss: 10, updatedAt: '2026-11-30T12:00:00Z' };
  const newer = { maxLoss: 5, updatedAt: '2026-12-21T12:00:00Z' };

  it('keeps the phone copy and uploads it when the phone is newer (the Nov 30 bug)', () => {
    expect(pickSettings(newer, older)).toEqual({ settings: newer, upload: true });
  });
  it('takes the cloud copy when the cloud is newer', () => {
    const r = pickSettings(older, newer);
    expect(r.settings.maxLoss).toBe(5);
    expect(r.upload).toBe(false);
  });
  it('uses the row time for a cloud copy saved before v18', () => {
    const r = pickSettings(newer, { maxLoss: 10 }, '2026-11-30T12:00:00+00:00');
    expect(r.settings.maxLoss).toBe(5);
    expect(r.upload).toBe(true);
  });
  it('first start on v18: takes the cloud copy once and keeps its time', () => {
    const r = pickSettings({ maxLoss: 7 }, { maxLoss: 10 }, '2026-12-21T03:57:00+00:00');
    expect(r.settings).toEqual({ maxLoss: 10, updatedAt: '2026-12-21T03:57:00.000Z' });
    expect(r.upload).toBe(false);
  });
  it('uploads the phone copy when the cloud has none', () => {
    expect(pickSettings(newer, null)).toEqual({ settings: newer, upload: true });
  });
  it('uploads nothing when both are the same', () => {
    expect(pickSettings(newer, { ...newer }).upload).toBe(false);
  });
});

describe('mergeByKey', () => {
  const key = t => t.id;
  it('keeps the newer copy of each record and uploads the phone-only and newer ones', () => {
    const local = [
      { id: 'a', v: 'phone', updatedAt: '2026-12-21T10:00:00Z' },
      { id: 'b', v: 'phone', updatedAt: '2026-12-01T10:00:00Z' },
      { id: 'c', v: 'phone only', updatedAt: '2026-12-21T10:00:00Z' },
    ];
    const remote = [
      { id: 'a', v: 'cloud', updatedAt: '2026-12-01T10:00:00Z' },
      { id: 'b', v: 'cloud', updatedAt: '2026-12-21T10:00:00Z' },
      { id: 'd', v: 'cloud only', updatedAt: '2026-12-21T10:00:00Z' },
    ];
    const { list, upload } = mergeByKey(local, remote, key);
    const byId = Object.fromEntries(list.map(t => [t.id, t.v]));
    expect(byId).toEqual({ a: 'phone', b: 'cloud', c: 'phone only', d: 'cloud only' });
    expect(upload.map(t => t.id).sort()).toEqual(['a', 'c']);
  });
});
