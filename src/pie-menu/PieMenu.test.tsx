import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithI18n } from '../test/render-with-i18n.tsx';
import { PieMenu, type PieMenuItem } from './PieMenu.tsx';
import { CloneTankIcon } from './menu-icons.tsx';

function setup(paste: PieMenuItem['disabled'] = true) {
  const onClose = vi.fn();
  const newFolder = vi.fn();
  const items: PieMenuItem[] = [
    {
      id: 'new',
      label: 'Neu',
      icon: null,
      children: [
        { id: 'folder', label: 'Ordner', icon: null, onSelect: newFolder },
        { id: 'text', label: 'Textdatei', icon: null },
      ],
    },
    { id: 'paste', label: 'Einfügen', icon: null, disabled: paste },
  ];
  return { onClose, newFolder, items };
}

describe('PieMenu', () => {
  it('grows the outer ring out of its slice and chooses from it', async () => {
    const user = userEvent.setup();
    const { onClose, newFolder, items } = setup();
    await renderWithI18n(
      <PieMenu at={{ x: 400, y: 300 }} items={items} label="Desktop-Menü" onClose={onClose} />,
    );
    const newSlice = screen.getByRole('menuitem', { name: 'Neu' });
    expect(newSlice).toHaveAttribute('aria-expanded', 'false');
    await user.click(newSlice);

    expect(newSlice).toHaveAttribute('aria-expanded', 'true');
    const sub = screen.getByRole('menu', { name: 'Neu' });
    await user.click(within(sub).getByRole('menuitem', { name: 'Ordner' }));
    expect(onClose).toHaveBeenCalled();
    expect(newFolder).toHaveBeenCalled();
  });

  it('keeps paste locked while nothing is copied', async () => {
    const { onClose, items } = setup();
    await renderWithI18n(
      <PieMenu at={{ x: 400, y: 300 }} items={items} label="Desktop-Menü" onClose={onClose} />,
    );
    expect(screen.getByRole('menuitem', { name: 'Einfügen' })).toBeDisabled();
  });

  it('closes the outer ring first with Escape, then the menu', async () => {
    const user = userEvent.setup();
    const { onClose, items } = setup();
    await renderWithI18n(
      <PieMenu at={{ x: 400, y: 300 }} items={items} label="Desktop-Menü" onClose={onClose} />,
    );
    await user.click(screen.getByRole('menuitem', { name: 'Neu' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu', { name: 'Neu' })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });

  it('closes on a click outside', async () => {
    const { onClose, items } = setup();
    await renderWithI18n(
      <PieMenu at={{ x: 400, y: 300 }} items={items} label="Desktop-Menü" onClose={onClose} />,
    );
    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalled();
  });

  it('switches between functions and apps with its middle', async () => {
    const user = userEvent.setup();
    const { onClose, items } = setup();
    const openTerminal = vi.fn();
    const apps: PieMenuItem[] = [
      {
        id: 'system',
        label: 'System',
        icon: null,
        tone: 'system',
        children: [{ id: 'terminal', label: 'Terminal', icon: null, onSelect: openTerminal }],
      },
      { id: 'attack', label: 'Gesperrt', icon: null, tone: 'attack', disabled: true, children: [] },
    ];
    await renderWithI18n(
      <PieMenu
        at={{ x: 400, y: 300 }}
        items={items}
        apps={apps}
        label="Desktop-Menü"
        onClose={onClose}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Programme zeigen' }));
    expect(screen.queryByRole('menuitem', { name: 'Neu' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Gesperrt' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(screen.getByRole('menuitem', { name: 'Neu' })).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Programme zeigen' }));
    // Es geht keine Kategorie von selbst auf.
    expect(screen.queryByRole('menuitem', { name: 'Terminal' })).toBeNull();
    await user.click(screen.getByRole('menuitem', { name: 'System' }));
    await user.click(screen.getByRole('menuitem', { name: 'Terminal' }));
    expect(openTerminal).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('starts with the apps when asked and closes on Escape', async () => {
    const user = userEvent.setup();
    const { onClose, items } = setup();
    const apps: PieMenuItem[] = [
      {
        id: 'system',
        label: 'System',
        icon: null,
        tone: 'system',
        children: [{ id: 'terminal', label: 'Terminal', icon: null }],
      },
    ];
    await renderWithI18n(
      <PieMenu
        at={{ x: 400, y: 300 }}
        items={items}
        apps={apps}
        startMode="apps"
        label="Desktop-Menü"
        onClose={onClose}
      />,
    );
    expect(screen.queryByRole('menuitem', { name: 'Neu' })).toBeNull();
    // Die Kategorie bleibt zu, bis man sie wählt.
    expect(screen.queryByRole('menuitem', { name: 'Terminal' })).toBeNull();
    await user.click(screen.getByRole('menuitem', { name: 'System' }));
    expect(screen.getByRole('menuitem', { name: 'Terminal' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(screen.getByRole('menuitem', { name: 'Neu' })).toBeVisible();
  });
});

describe('CloneTankIcon', () => {
  it('renders the ghost figure for the doppelganger animation', () => {
    const { container } = render(<CloneTankIcon />);
    expect(container.querySelector('svg.clone-icon.pie-menu__icon')).not.toBeNull();
    expect(container.querySelector('.clone-icon__ghost')).not.toBeNull();
    expect(container.querySelector('.clone-icon__figure')).not.toBeNull();
  });
});
