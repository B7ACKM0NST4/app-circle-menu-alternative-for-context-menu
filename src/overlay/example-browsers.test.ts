import { describe, expect, it } from 'vitest';
import { findBrowsers } from './example-browsers.ts';

const app = (name: string) => ({ name, path: `C:\\${name}.lnk` });

describe('findBrowsers', () => {
  it('keeps browsers and nothing that only starts like one', () => {
    const found = findBrowsers(
      ['Firefox', 'Opera GX Browser', 'Operations Manager', 'Editor', 'Microsoft Edge'].map(app),
    );
    expect(found.map(({ name }) => name)).toEqual([
      'Firefox',
      'Opera GX Browser',
      'Microsoft Edge',
    ]);
  });
});
