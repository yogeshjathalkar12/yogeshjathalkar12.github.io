import { Menu, MenuItem } from './ui';

interface RowMenuAction {
  label: string;
  onClick: () => void;
  danger?: boolean;
}

// The "more" menu of one row: pass the actions (Edit, Delete...).
export default function RowMenu({ actions }: { actions: RowMenuAction[] }) {
  return (
    <Menu label="Row actions" icon="more" iconOnly small>
      {actions.map((a) => <MenuItem key={a.label} danger={a.danger} onClick={a.onClick}>{a.label}</MenuItem>)}
    </Menu>
  );
}
