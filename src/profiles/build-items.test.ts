import { describe, expect, it, vi } from 'vitest';
import {
  buildItems,
  completeOrder,
  DEFAULT_ORDER,
  moveInOrder,
  type MenuContext,
} from './build-items.ts';

const t = (key: string) => key;
const ids = (menu: MenuContext, order?: readonly string[]) =>
  buildItems(menu, t, vi.fn(), order).map((item) => item.id);

const onFile: MenuContext = {
  context: 'explorer',
  hasItem: true,
  canPaste: true,
  canRedo: true,
  nativeMenu: true,
};
const onEmptySpace: MenuContext = { ...onFile, context: 'desktop', hasItem: false };
const inOtherProgram: MenuContext = { ...onFile, context: 'other', hasItem: false };

describe('buildItems', () => {
  it('offers file actions when a file lies under the mouse', () => {
    expect(ids(onFile)).toEqual(['open', 'copy', 'cut', 'rename', 'delete', 'properties', 'more']);
  });

  it('offers new folder, paste and view actions on empty space', () => {
    expect(ids(onEmptySpace)).toEqual(['new', 'paste', 'undo', 'redo', 'refresh', 'more']);
  });

  it('leaves out Redo where the desktop does not support it', () => {
    expect(ids({ ...onEmptySpace, canRedo: false })).toEqual([
      'new',
      'paste',
      'undo',
      'refresh',
      'more',
    ]);
  });

  it('locks paste while no files are in the clipboard', () => {
    const menu: MenuContext = { ...onEmptySpace, canPaste: false };
    const paste = buildItems(menu, t, vi.fn()).find((item) => item.id === 'paste');
    expect(paste?.disabled).toBe(true);
  });

  it('offers the basic text actions in other programs', () => {
    expect(ids(inOtherProgram)).toEqual(['copy', 'cut', 'paste', 'undo', 'redo', 'more']);
  });

  it('offers the folder path over the address bar and text editing in text fields', () => {
    const run = vi.fn();
    const menu = {
      context: 'explorer',
      hasItem: false,
      canPaste: false,
      canRedo: true,
      nativeMenu: true,
    } as const;
    const address = buildItems({ ...menu, spot: 'address' }, (key) => key, run);
    expect(address.map((item) => item.id)).toEqual(['copy', 'paste', 'more']);
    address[0]?.onSelect?.({ x: 0, y: 0 });
    expect(run).toHaveBeenCalledWith('copyAddress');

    const text = buildItems({ ...menu, spot: 'text' }, (key) => key, run);
    expect(text.map((item) => item.id)).toContain('copy');
    expect(text.map((item) => item.id)).not.toContain('new');
  });

  it('keeps More on desktop and Explorer even when the right click is fully replaced', () => {
    expect(ids({ ...onFile, nativeMenu: false })).toContain('more');
    expect(ids({ ...onEmptySpace, nativeMenu: false })).toContain('more');
    expect(ids({ ...inOtherProgram, nativeMenu: false })).not.toContain('more');
  });

  it('adds the file types from the registry under New', () => {
    const run = vi.fn();
    const items = buildItems(onEmptySpace, t, run, undefined, false, true, [
      { extension: '.docx', name: 'Word-Dokument' },
    ]);
    const added = items
      .find((item) => item.id === 'new')
      ?.children?.find((c) => c.id === 'newFile:.docx');
    expect(added?.label).toBe('Word-Dokument');
    added?.onSelect?.({ x: 0, y: 0 });
    expect(run).toHaveBeenCalledWith('newFile:.docx');
  });

  it('hides the Windows menu slice when switched off', () => {
    const noMore = buildItems(onFile, t, vi.fn(), undefined, false, false).map((item) => item.id);
    expect(noMore).not.toContain('more');
    expect(ids(onFile)).toContain('more');
  });

  it('shows the settings slice only when switched on', () => {
    const withSettings = buildItems(onFile, t, vi.fn(), undefined, true).map((item) => item.id);
    expect(withSettings).toContain('settings');
    expect(ids(onFile)).not.toContain('settings');
  });

  it('runs the action of the chosen slice', () => {
    const run = vi.fn();
    const copy = buildItems(onFile, t, run).find((item) => item.id === 'copy');
    copy?.onSelect?.({ x: 0, y: 0 });
    expect(run).toHaveBeenCalledWith('copy');
  });

  it('follows the wished order and puts unknown slices last', () => {
    expect(ids(onFile, ['delete', 'copy'])).toEqual([
      'delete',
      'copy',
      'open',
      'cut',
      'rename',
      'properties',
      'more',
    ]);
  });
});

describe('order helpers', () => {
  it('completes a partial order with the missing slices', () => {
    expect(completeOrder(['undo', 'copy']).slice(0, 3)).toEqual(['undo', 'redo', 'copy']);
    const order = completeOrder(['delete', 'unknown']);
    expect(order[0]).toBe('delete');
    expect(order).not.toContain('unknown');
    expect([...order].sort()).toEqual([...DEFAULT_ORDER].sort());
  });

  it('moves a slice one step and stops at the ends', () => {
    expect(moveInOrder(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveInOrder(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(moveInOrder(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c']);
  });
});
