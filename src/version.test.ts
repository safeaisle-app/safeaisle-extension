import { describe, expect, it } from 'vitest';
import { versionLabel } from './version';

describe('versionLabel', () => {
  it('adds a v prefix', () => expect(versionLabel('0.1.0')).toBe('v0.1.0'));
  it('keeps an existing prefix', () => expect(versionLabel('v1.2.3')).toBe('v1.2.3'));
});
