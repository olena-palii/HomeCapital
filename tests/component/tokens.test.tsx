import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';

async function styleOf(className: string): Promise<CSSStyleDeclaration> {
  const screen = await render(<div className={className}>{className}</div>);
  return getComputedStyle(screen.getByText(className, { exact: true }).element());
}

describe('design tokens', () => {
  it('role classes resolve to the light-theme colors of their roles', async () => {
    expect((await styleOf('bg-surface')).backgroundColor).toBe('rgb(255, 255, 255)');
    expect((await styleOf('text-text')).color).toBe('rgb(55, 65, 81)');
    expect((await styleOf('border border-border')).borderTopColor).toBe('rgb(229, 231, 235)');
    expect((await styleOf('bg-danger-soft')).backgroundColor).toBe('rgb(254, 226, 226)');
  });

  it('font-title gives Inter 20px semibold, and font-numeric JetBrains Mono 14px with tabular figures', async () => {
    const title = await styleOf('font-title');
    expect(title.fontFamily).toMatch(/^Inter,/);
    expect(title.fontSize).toBe('20px');
    expect(title.fontWeight).toBe('600');

    const numeric = await styleOf('font-numeric');
    expect(numeric.fontFamily).toMatch(/^"JetBrains Mono",/);
    expect(numeric.fontSize).toBe('14px');
    expect(numeric.fontVariantNumeric).toBe('tabular-nums');
  });

  it('the bundled Inter and JetBrains Mono are loaded, not a fallback font', async () => {
    for (const font of ['400 14px Inter', '700 14px Inter', '400 14px "JetBrains Mono"', '500 14px "JetBrains Mono"']) {
      const faces = await document.fonts.load(font);
      expect(
        faces.map((face) => face.status),
        font,
      ).toEqual(['loaded']);
    }
  });

  it('body uses Inter, the text color, and the surface background', () => {
    const body = getComputedStyle(document.body);

    expect(body.fontFamily).toMatch(/^Inter,/);
    expect(body.fontSize).toBe('14px');
    expect(body.color).toBe('rgb(55, 65, 81)');
    expect(body.backgroundColor).toBe('rgb(255, 255, 255)');
  });
});
