// Files that go with email written in the web app and sent by the person's desktop app (db/migrations/2026-12-07_b_relay_attachments.sql).
//
// The rules here are the same as the desktop engine's attachment library (raptor/outreach/attachments.py), which checks again when it takes the
// file: only document and picture types a business really sends, 10 MB a file, 20 MB and 5 files an email, and the first bytes must match the file's
// name. This check only saves a wasted upload; the engine is the one that decides.
import { supabase } from './supabaseClient';

export const BUCKET = 'relay-attachments';
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
export const MAX_FILES = 5;

export interface RelayFile { path: string; name: string; size: number; mime: string }

type Kind = 'pdf' | 'ole' | 'zip' | 'png' | 'jpg' | 'gif' | 'webp' | 'text';
export const TYPES: Record<string, [string, Kind]> = {
  pdf: ['application/pdf', 'pdf'],
  doc: ['application/msword', 'ole'], xls: ['application/vnd.ms-excel', 'ole'], ppt: ['application/vnd.ms-powerpoint', 'ole'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'zip'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'zip'],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'zip'],
  csv: ['text/csv', 'text'], txt: ['text/plain', 'text'],
  png: ['image/png', 'png'], jpg: ['image/jpeg', 'jpg'], jpeg: ['image/jpeg', 'jpg'], gif: ['image/gif', 'gif'], webp: ['image/webp', 'webp'],
};

export function cleanName(name: string): string {
  const base = (name || '').replace(/\\/g, '/').split('/').pop()!.trim();
  const found = base.lastIndexOf('.');
  const dot = found > 0 && found < base.length - 1 ? found : -1;           // an extension needs at least one character after the dot (like Python's splitext)
  const stem = (dot > 0 ? base.slice(0, dot) : base).replace(/[^\p{L}\p{N}_ .()-]/gu, '').replace(/^[ .]+|[ .]+$/g, '').slice(0, 80) || 'file';
  return stem + (dot > 0 ? base.slice(dot).toLowerCase() : '');
}

const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((x, i) => b[at + i] === x);
function looksLike(kind: Kind, b: Uint8Array): boolean {
  switch (kind) {
    case 'pdf': return new TextDecoder('latin1').decode(b.slice(0, 1024)).includes('%PDF-');
    case 'ole': return startsWith(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case 'zip': return startsWith(b, [0x50, 0x4b, 0x03, 0x04]);
    case 'png': return startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'jpg': return startsWith(b, [0xff, 0xd8, 0xff]);
    case 'gif': return startsWith(b, [0x47, 0x49, 0x46, 0x38]);
    case 'webp': return startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8);
    case 'text': return !b.slice(0, 8192).includes(0);
    default: return false;
  }
}

/** A plain reason a file cannot be attached, or '' when it can. `head` is the file's first bytes (at least the first 1 KB). */
export function problemWith(name: string, size: number, head: Uint8Array, already: RelayFile[] = []): string {
  const cleaned = cleanName(name);
  const ext = cleaned.includes('.') ? cleaned.split('.').pop()!.toLowerCase() : '';
  if (!TYPES[ext]) return `${ext ? `.${ext}` : 'That kind of file'} cannot be attached. Allowed: ${Object.keys(TYPES).join(', ')}. Programs, scripts and archives get a mailbox flagged as spam.`;
  if (!size) return 'That file is empty.';
  if (size > MAX_FILE_BYTES) return `That file is ${Math.ceil(size / 1048576)} MB. The most for one file is ${MAX_FILE_BYTES / 1048576} MB.`;
  if (already.length >= MAX_FILES) return `At most ${MAX_FILES} files can go with one email.`;
  if (already.reduce((n, f) => n + f.size, 0) + size > MAX_TOTAL_BYTES) return `With this file the email would be over ${MAX_TOTAL_BYTES / 1048576} MB, the most for one email.`;
  if (!looksLike(TYPES[ext][1], head)) return `The content of ${cleaned} does not look like a real ${ext.toUpperCase()} file, so it was not added.`;
  return '';
}

/** Checks and uploads one file into the person's own folder of the private bucket. -> the entry saved with the campaign, or an error text. */
export async function uploadRelayFile(userId: string, file: File, already: RelayFile[] = []): Promise<{ file?: RelayFile; error?: string }> {
  const head = new Uint8Array(await file.slice(0, 8192).arrayBuffer());
  const problem = problemWith(file.name, file.size, head, already);
  if (problem) return { error: problem };
  const name = cleanName(file.name);
  const ext = name.split('.').pop()!.toLowerCase();
  const path = `${userId}/${crypto.randomUUID()}/${name}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: TYPES[ext][0], upsert: false });
  if (error) return { error: 'The file could not be uploaded. Check your connection and try again.' };
  return { file: { path, name, size: file.size, mime: TYPES[ext][0] } };
}

export async function removeRelayFiles(files: RelayFile[]): Promise<void> {
  if (files.length) await supabase.storage.from(BUCKET).remove(files.map((f) => f.path));
}

export const sizeText = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
