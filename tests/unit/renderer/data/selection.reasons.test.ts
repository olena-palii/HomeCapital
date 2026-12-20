import { describe, expect, it } from 'vitest';
import { headerState, noSelection, toggleRow } from '../../../../src/components/data/selection';

describe('selection reasons', () => {
  it('ticking the last unticked record one by one turns the selection into every record', () => {
    const picked = toggleRow({ all: false, ids: [1] }, 2, true, 2);
    expect(picked).toEqual({ all: true, except: [] });
  });

  it('unticking every record of a select-all turns the selection into none', () => {
    const left = toggleRow({ all: true, except: [1] }, 2, false, 2);
    expect(left).toEqual(noSelection);
  });

  it('the header checkbox is indeterminate while some records are picked or unticked', () => {
    expect(headerState({ all: false, ids: [3] })).toBe('indeterminate');
    expect(headerState({ all: true, except: [3] })).toBe('indeterminate');
    expect(headerState({ all: true, except: [] })).toBe(true);
    expect(headerState(noSelection)).toBe(false);
  });
});
