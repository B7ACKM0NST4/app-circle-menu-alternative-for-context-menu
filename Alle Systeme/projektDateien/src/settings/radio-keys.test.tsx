import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Segmented } from './Segmented.tsx';

const OPTIONS = [
  { value: 'a', title: 'Eins' },
  { value: 'b', title: 'Zwei' },
] as const;

describe('Pfeiltasten in Auswahlleisten', () => {
  it('wählt die nächste und am Ende wieder die erste', () => {
    const onSelect = vi.fn();
    render(<Segmented label="Wahl" options={OPTIONS} selected="a" onSelect={onSelect} />);
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Eins' }), { key: 'ArrowRight' });
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Zwei' }), { key: 'ArrowDown' });
    expect(onSelect.mock.calls).toEqual([['b'], ['a']]);
  });
});
