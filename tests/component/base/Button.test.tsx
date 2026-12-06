import { tokenColor } from '../token-color';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { ArrowUp, Download, Plus, RefreshCw, SquarePen, Trash2, Upload } from 'lucide-react';
import { Button, RowIconButton, Select } from '../../../src/components/base';

describe('Button', () => {
  it('clicking a button calls its onClick', async () => {
    const onClick = vi.fn();
    const screen = await render(
      <Button variant="primary" icon={Plus} onClick={onClick}>
        Add
      </Button>,
    );

    await screen.getByRole('button', { name: 'Add' }).click();

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('a disabled button cannot be clicked', async () => {
    const onClick = vi.fn();
    const screen = await render(
      <Button variant="danger" disabled onClick={onClick}>
        Delete
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Delete' });

    await expect.element(button).toBeDisabled();
    await button.click({ force: true });
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('Button spinning', () => {
  it('a spinning button turns its icon; without spinning the icon stands still', async () => {
    const screen = await render(
      <div>
        <Button variant="success" icon={RefreshCw} spinning>
          Syncing...
        </Button>
        <Button variant="success" icon={RefreshCw}>
          Sync rates
        </Button>
      </div>,
    );
    const animation = (name: string) =>
      getComputedStyle(screen.getByRole('button', { name }).element().querySelector('svg')!).animationName;

    expect([animation('Syncing...'), animation('Sync rates')]).toEqual(['spin', 'none']);
  });
});

describe('Button focus', () => {
  it('a button reached with the keyboard shows a blue focus ring, visible on light and dark backgrounds', async () => {
    const screen = await render(<Button variant="primary">Save</Button>);

    await userEvent.tab();
    await expect.element(screen.getByRole('button', { name: 'Save' })).toHaveFocus();

    expect(getComputedStyle(document.activeElement!).outlineColor).toBe('rgb(59, 130, 246)');
  });
});

describe('Button width', () => {
  it('standard buttons share one width, and wide buttons share a larger one', async () => {
    const screen = await render(
      <div className="flex gap-2">
        <Button variant="primary" icon={Plus}>
          Add
        </Button>
        <Button variant="accent" icon={SquarePen}>
          Update
        </Button>
        <Button variant="danger" icon={Trash2}>
          Delete
        </Button>
        <Button variant="secondary" icon={Upload} size="wide">
          Import CSV
        </Button>
        <Button variant="secondary" icon={Download} size="wide">
          Export CSV
        </Button>
      </div>,
    );
    const width = (name: string) => screen.getByRole('button', { name }).element().getBoundingClientRect().width;

    expect(width('Add')).toBe(width('Update'));
    expect(width('Add')).toBe(width('Delete'));
    expect(width('Import CSV')).toBe(width('Export CSV'));
    expect(width('Import CSV')).toBeGreaterThan(width('Add'));
  });

  it('a fit button is as wide as its content, narrower than a standard one with the same text', async () => {
    const screen = await render(
      <div className="flex gap-2">
        <Button variant="primary" icon={Plus} size="fit">
          Add
        </Button>
        <Button variant="secondary" icon={Plus}>
          Add more
        </Button>
        <Button variant="secondary" icon={Plus}>
          Add
        </Button>
      </div>,
    );
    const [fit, , standard] = screen
      .getByRole('button')
      .elements()
      .map((button) => button.getBoundingClientRect().width);

    expect(fit).toBeLessThan(standard);
    expect(fit).toBeLessThan(100);
  });

  it('in a row too narrow for it a button keeps its text on one line and its width', async () => {
    const screen = await render(
      <div>
        <Button variant="secondary" icon={Upload}>
          Import CSV
        </Button>
        <div className="flex w-40 gap-2">
          <Button variant="secondary" icon={Upload}>
            Import CSV
          </Button>
          <Button variant="secondary" icon={Download}>
            Export CSV
          </Button>
        </div>
      </div>,
    );
    const [free, squeezed] = screen
      .getByRole('button', { name: 'Import CSV' })
      .elements()
      .map((button) => button.getBoundingClientRect());

    expect([squeezed.height, squeezed.width]).toEqual([free.height, free.width]);
  });

  it('standard buttons without an icon share a narrower width of 80px', async () => {
    const screen = await render(
      <div className="flex gap-2">
        <Button variant="secondary">Cancel</Button>
        <Button variant="primary">Save</Button>
        <Button variant="primary">OK</Button>
        <Button variant="primary" icon={Plus}>
          Add
        </Button>
      </div>,
    );
    const width = (name: string) => screen.getByRole('button', { name }).element().getBoundingClientRect().width;

    expect([width('Cancel'), width('Save'), width('OK')]).toEqual([80, 80, 80]);
    expect(width('Add')).toBe(100);
  });
});

describe('RowIconButton', () => {
  it('a row icon button is found by its label and calls its onClick', async () => {
    const onClick = vi.fn();
    const screen = await render(<RowIconButton icon={SquarePen} label="Edit" onClick={onClick} />);

    await screen.getByRole('button', { name: 'Edit' }).click();

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('on hover the icon turns text and the button gets no background', async () => {
    const screen = await render(<RowIconButton icon={SquarePen} label="Edit" />);
    const button = screen.getByRole('button', { name: 'Edit' });

    await button.hover();

    await expect.poll(() => getComputedStyle(button.element()).color).toBe('rgb(55, 65, 81)');
    expect(getComputedStyle(button.element()).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(button.element()).cursor).toBe('pointer');
  });

  it('a bordered one is a 24px square with a border-strong border and a text icon, surface-muted on hover', async () => {
    const screen = await render(<RowIconButton icon={ArrowUp} label="Move up" frame="bordered" />);
    const button = screen.getByRole('button', { name: 'Move up' });
    const box = button.element().getBoundingClientRect();
    const style = () => getComputedStyle(button.element());

    expect([box.width, box.height]).toEqual([24, 24]);
    expect([style().borderTopColor, style().borderTopWidth, style().color]).toEqual([
      'rgb(209, 213, 219)',
      '1px',
      'rgb(55, 65, 81)',
    ]);
    await button.hover();
    await expect.poll(() => style().backgroundColor).toBe('rgb(249, 250, 251)');
  });

  it('a plain one is a 28px square with a 16px icon', async () => {
    const screen = await render(<RowIconButton icon={SquarePen} label="Edit" />);
    const button = screen.getByRole('button', { name: 'Edit' }).element();
    const icon = button.querySelector('svg')!.getBoundingClientRect();

    expect([button.getBoundingClientRect().width, icon.width]).toEqual([28, 16]);
  });

  it('a solid one is a 24px primary square with an on-primary icon, primary-hover on hover', async () => {
    const screen = await render(<RowIconButton icon={ArrowUp} label="Move up" frame="solid" />);
    const button = screen.getByRole('button', { name: 'Move up' });
    const box = button.element().getBoundingClientRect();
    const style = () => getComputedStyle(button.element());

    expect([box.width, box.height]).toEqual([24, 24]);
    expect([style().backgroundColor, style().color, style().borderTopWidth]).toEqual([
      'rgb(31, 41, 55)',
      'rgb(255, 255, 255)',
      '0px',
    ]);
    await button.hover();
    await expect.poll(() => style().backgroundColor).toBe('rgb(55, 65, 81)');
  });
});

describe('Button height', () => {
  it('a toolbar button is 34px high, as high as a dropdown; a regular one keeps its height', async () => {
    const screen = await render(
      <div className="flex items-start gap-2">
        <Button variant="secondary" toolbar>
          Filters
        </Button>
        <Button variant="danger" icon={Trash2} toolbar>
          Delete
        </Button>
        <Button variant="secondary">Cancel</Button>
        <Select aria-label="Size" value="10" onChange={vi.fn()} options={[{ value: '10', label: '10' }]} />
      </div>,
    );
    const height = (element: Element) => element.getBoundingClientRect().height;

    expect([
      height(screen.getByRole('button', { name: 'Filters' }).element()),
      height(screen.getByRole('button', { name: 'Delete' }).element()),
      height(screen.getByRole('button', { name: 'Cancel' }).element()),
      height(screen.getByRole('combobox', { name: 'Size' }).element()),
    ]).toEqual([34, 34, 38, 34]);
  });
});

describe('Button success', () => {
  it('a success button is success with white text, success-text on hover, like a success badge', async () => {
    const screen = await render(
      <Button variant="success" icon={RefreshCw} toolbar>
        Sync rates
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Sync rates' });
    // The pointer may still be where an earlier test left it, over the new button.
    await button.unhover();
    const style = getComputedStyle(button.element());
    const resting = [style.backgroundColor, style.color];

    await button.hover();

    expect(resting).toEqual([tokenColor('success'), 'rgb(255, 255, 255)']);
    expect(getComputedStyle(button.element()).backgroundColor).toBe(tokenColor('success-strong'));
  });
});
