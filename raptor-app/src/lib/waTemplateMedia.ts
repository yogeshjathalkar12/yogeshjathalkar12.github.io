// The picture, video or PDF an approved WhatsApp template starts with (db/migrations/2027-01-02_b_whatsapp_template_media.sql).
//
// It goes into the person's own folder of a private bucket; the server checks it again and hands it to WhatsApp. This check only saves a wasted upload.
// The limits are Meta's: a picture 5 MB, a video 16 MB; for a PDF 16 MB is ours.
import { supabase } from './supabaseClient';

export const BUCKET = 'whatsapp-template-media';
export interface HeaderMedia { kind: 'image' | 'video' | 'document'; path: string; name: string; mime: string; size: number }

const MB = 1024 * 1024;
const TYPES: Record<string, { kind: HeaderMedia['kind']; mime: string; max: number; starts: (b: Uint8Array) => boolean }> = {
  jpg: { kind: 'image', mime: 'image/jpeg', max: 5 * MB, starts: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  png: { kind: 'image', mime: 'image/png', max: 5 * MB, starts: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  mp4: { kind: 'video', mime: 'video/mp4', max: 16 * MB, starts: (b) => String.fromCharCode(...b.slice(4, 8)) === 'ftyp' },
  pdf: { kind: 'document', mime: 'application/pdf', max: 16 * MB, starts: (b) => new TextDecoder('latin1').decode(b.slice(0, 1024)).includes('%PDF-') },
};
export const ACCEPT = '.jpg,.jpeg,.png,.mp4,.pdf';
export const KIND_WORDS = { image: 'picture', video: 'video', document: 'PDF' } as const;

const typeOf = (name: string) => TYPES[(name.split('.').pop() || '').toLowerCase().replace('jpeg', 'jpg')];

/** A name that is safe in an address and still readable: letters and digits of plain English only, because storage refuses others. */
export function storedName(name: string): string {
  const dot = name.lastIndexOf('.');
  const stem = (dot > 0 ? name.slice(0, dot) : name).replace(/[^A-Za-z0-9 _()-]+/g, '_').trim().slice(0, 80);
  return `${/[A-Za-z0-9]/.test(stem) ? stem : 'file'}${dot > 0 ? name.slice(dot).toLowerCase() : ''}`;
}

/** A plain reason a file cannot be used, or '' when it can. `head` = its first bytes (1 KB is enough). */
export function problemWith(name: string, size: number, head: Uint8Array): string {
  const type = name.includes('.') ? typeOf(name) : undefined;
  if (!type) return 'WhatsApp templates take a JPG or PNG picture, an MP4 video or a PDF.';
  if (!size) return 'That file is empty.';
  if (size > type.max) return `That ${KIND_WORDS[type.kind]} is ${(size / MB).toFixed(1)} MB. WhatsApp templates take up to ${type.max / MB} MB.`;
  if (!type.starts(head)) return `${name} does not look like a real ${type.mime.split('/')[1].toUpperCase()} file.`;
  return '';
}

export async function uploadHeaderMedia(file: File): Promise<HeaderMedia> {
  const problem = problemWith(file.name, file.size, new Uint8Array(await file.slice(0, 1024).arrayBuffer()));
  if (problem) throw new Error(problem);
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in again to add a file.');
  const type = typeOf(file.name);
  const path = `${session.user.id}/${crypto.randomUUID()}/${storedName(file.name)}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: type.mime, upsert: false });
  if (error) throw new Error('The file could not be uploaded. Check your connection and try again.');
  return { kind: type.kind, path, name: file.name.slice(-120), mime: type.mime, size: file.size };
}

export async function removeHeaderMedia(media: HeaderMedia): Promise<void> {
  await supabase.storage.from(BUCKET).remove([media.path]);
}

/** false while the database part is not installed: then the choice is not shown. */
export async function mediaReady(): Promise<boolean> {
  const { error } = await supabase.from('whatsapp_broadcasts').select('header_media').limit(1);
  return !error;
}
