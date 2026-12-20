import { AmountInput } from '../../components/base';
import type { AmountRangeText } from './amount-range';

export function AmountRangeFilter({
  title,
  value,
  onChange,
}: {
  title: string;
  value: AmountRangeText;
  onChange: (value: AmountRangeText) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex w-28 flex-col">
        <AmountInput
          aria-label={`${title} from`}
          placeholder="From"
          value={value.from}
          onChange={(from) => onChange({ ...value, from })}
        />
      </div>
      <div className="flex w-28 flex-col">
        <AmountInput
          aria-label={`${title} to`}
          placeholder="To"
          value={value.to}
          onChange={(to) => onChange({ ...value, to })}
        />
      </div>
    </div>
  );
}
