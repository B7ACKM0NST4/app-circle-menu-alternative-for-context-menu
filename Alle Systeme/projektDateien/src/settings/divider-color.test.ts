import { describe, expect, it } from 'vitest';
import { dividerColorOf } from './divider-color.ts';

describe('dividerColorOf', () => {
  it('is transparent by default', () => {
    expect(
      dividerColorOf({ sliceDividerColorMode: 'transparent', sliceDividerColor: '#fff000' }),
    ).toBeUndefined();
    expect(dividerColorOf(undefined)).toBeUndefined();
  });

  it('follows the theme accent', () => {
    expect(dividerColorOf({ sliceDividerColorMode: 'theme', sliceDividerColor: '#fff000' })).toBe(
      'var(--color-accent)',
    );
  });

  it('uses a valid own color only', () => {
    expect(dividerColorOf({ sliceDividerColorMode: 'custom', sliceDividerColor: '#12ab34' })).toBe(
      '#12ab34',
    );
    expect(
      dividerColorOf({ sliceDividerColorMode: 'custom', sliceDividerColor: 'red' }),
    ).toBeUndefined();
  });
});
