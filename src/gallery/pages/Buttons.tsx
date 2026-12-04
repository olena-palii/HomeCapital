import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Download,
  Menu,
  Plus,
  RefreshCw,
  Settings,
  SquarePen,
  Trash2,
  Upload,
  ChevronRight,
} from 'lucide-react';
import { BorderedIconButton, Button, CloseButton, IconButton, RowIconButton } from '../../components/base';
import { Section } from '../chrome';

/** Every button variant, size, state, and icon button. */
export function ButtonsPage() {
  const [converted, setConverted] = useState(true);
  const [original, setOriginal] = useState(false);

  return (
    <div className="flex flex-col gap-8">
      <Section title="Buttons">
        <Button variant="primary" icon={Plus}>
          Add
        </Button>
        <Button variant="accent" icon={SquarePen}>
          Update
        </Button>
        <Button variant="danger" icon={Trash2}>
          Delete
        </Button>
        <Button variant="secondary">Cancel</Button>
        <Button variant="primary" disabled>
          Disabled
        </Button>
        <Button variant="secondary" icon={Upload} size="wide">
          Import CSV
        </Button>
        <Button variant="secondary" icon={Download} size="wide">
          Export CSV
        </Button>
        <Button variant="success" icon={RefreshCw}>
          Sync rates
        </Button>
        <Button variant="success" icon={RefreshCw} spinning disabled>
          Syncing...
        </Button>
      </Section>

      <Section title="Row icon buttons">
        <span className="group inline-flex items-center gap-2 rounded-md border border-border px-3 py-1.5 hover:bg-surface-muted">
          <span className="font-body">Hover this row</span>
          <RowIconButton icon={SquarePen} label="Edit" />
          <RowIconButton icon={ArrowUp} label="Move up" frame="solid" />
          <RowIconButton icon={ArrowDown} label="Move down" frame="bordered" />
          <CloseButton />
          <CloseButton label="Close filters" size="sm" tooltip />
        </span>
      </Section>

      <Section title="Icon buttons">
        {/* The toggle of converted amounts in the header, pressed and not pressed. */}
        <BorderedIconButton
          icon={ArrowLeftRight}
          label="Convert to EUR"
          pressed={converted}
          onClick={() => setConverted(!converted)}
        />
        <BorderedIconButton
          icon={ArrowLeftRight}
          label="Convert to EUR"
          pressed={original}
          onClick={() => setOriginal(!original)}
        />
        <IconButton icon={Menu} label="Hide menu" />
        <IconButton icon={Settings} label="Settings" />
        {/* The tooltip shows the key that does the same. */}
        <IconButton icon={ChevronRight} label="Next year" shortcut="]" />
      </Section>
    </div>
  );
}
