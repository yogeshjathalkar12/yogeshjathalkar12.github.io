import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { Empty } from './ui';
import { type Attachment, listAttachments, uploadAttachment, deleteAttachment, getSignedUrl } from '../../lib/attachments';
import type { CustomFieldEntity } from '../../lib/customFields';
import { useOrg } from '../../hooks/OrgContext';
import OwnerOnly from '../OwnerOnly';

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface AttachmentsSectionProps {
  entityType: CustomFieldEntity;
  entityId: string;
}

export default function AttachmentsSection({ entityType, entityId }: AttachmentsSectionProps) {
  const [files, setFiles] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { orgId } = useOrg();

  const load = () => listAttachments(entityType, entityId).then(setFiles).catch((e) => console.error('Failed to load attachments:', e)).finally(() => setLoading(false));

  useEffect(() => { load(); }, [entityType, entityId]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      if (!orgId) throw new Error('Your organization isn’t loaded yet. Try again in a moment.');
      await uploadAttachment(entityType, entityId, file, orgId);
      await load();
    } catch (err: any) {
      setError(err.message || 'Could not upload that file.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async (att: Attachment) => {
    try {
      const url = await getSignedUrl(att.storage_path);
      window.open(url, '_blank');
    } catch (err: any) {
      setError(err.message || 'Could not open that file.');
    }
  };

  const handleDelete = async (att: Attachment) => {
    if (!confirm(`Delete "${att.file_name}"?`)) return;
    setBusy(true);
    setError(null);
    try {
      await deleteAttachment(att);
      await load();
    } catch (err: any) {
      setError(err.message || 'Could not delete that file.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return null;

  return (
    <div>
      <OwnerOnly permission="create">
        <div style={{ marginBottom: 12 }}><button type="button" className="cx-btn" onClick={() => fileRef.current?.click()} disabled={busy}><Icon name="upload" />{busy ? 'Working…' : 'Add a file'}</button></div>
      </OwnerOnly>
      <input type="file" ref={fileRef} onChange={handleUpload} style={{ display: 'none' }} />
      {error && <div className="cx-error">{error}</div>}
      {files.length === 0 && <Empty icon="file" title="No files yet">Contracts, briefs and other papers for this record.</Empty>}
      {files.map((att) => (
        <div key={att.id} className="cx-row">
          <span className="cx-dot"><Icon name="file" size={15} /></span>
          <div className="main"><button type="button" className="cx-link" onClick={() => handleDownload(att)}>{att.file_name}</button><div className="d">{formatSize(att.file_size)}</div></div>
          <button type="button" className="cx-btn plain icon small" aria-label={`Delete ${att.file_name}`} title="Delete" onClick={() => handleDelete(att)} disabled={busy}><Icon name="trash" size={15} /></button>
        </div>
      ))}
    </div>
  );
}
