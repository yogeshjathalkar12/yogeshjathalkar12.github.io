import { useState } from 'react';
import { toCSV, downloadCSV } from '../../lib/csvUtils';
import { useOrg } from '../../hooks/OrgContext';
import { isExportVerified, logAudit } from '../../lib/team';
import Icon from './Icon';
import OtpGateModal from '../team/OtpGateModal';

interface ExportButtonProps {
  data: Record<string, any>[];
  columns: { key: string; label: string }[];
  filename: string;
  label?: string;
  /** When what is exported is not on screen (a very large list): it is fetched when the button is pressed. */
  load?: () => Promise<{ data: Record<string, any>[]; columns: { key: string; label: string }[] }>;
}

// Drop next to any "+ New X" button to export whatever's currently loaded on screen.
// Bulk export is owner-only: members never see this button, and the owner has
// to confirm an emailed code first (valid for 10 minutes). Every export is
// written to the audit log.
export default function ExportButton({ data, columns, filename, label = 'Export CSV', load }: ExportButtonProps) {
  const { isOwner } = useOrg();
  const [askingOtp, setAskingOtp] = useState(false);
  const [working, setWorking] = useState(false);

  if (!isOwner) return null;

  async function runExport() {
    let file = { data, columns };
    if (load) {
      setWorking(true);
      try {
        file = await load();
      } catch (e: any) {
        alert(`The export could not be made: ${e?.message || 'please try again.'}`);
        return;
      } finally {
        setWorking(false);
      }
    }
    downloadCSV(filename, toCSV(file.data, file.columns));
    logAudit('export', { filename, rows: file.data.length });
  }

  const ready = !!load || data.length > 0;

  function handleClick() {
    if (isExportVerified()) runExport();
    else setAskingOtp(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={!ready || working}
        className="cx-btn"
      >
        <Icon name="download" />{working ? 'Preparing…' : label}
      </button>
      <OtpGateModal open={askingOtp} onClose={() => setAskingOtp(false)} onVerified={runExport} />
    </>
  );
}
