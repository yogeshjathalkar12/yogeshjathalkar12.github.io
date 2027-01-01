// What an approved template needs before Raptor can send it. Pure.
export interface ApprovedTemplate { name: string; language: string; category: string | null; body: string; variables: number; file: 'image' | 'video' | 'document' | null; special: boolean }

/** Why Meta would refuse this template the way Raptor sends it, or ''. Raptor fills in one blank: the first name. */
export function templateProblem(t: ApprovedTemplate | undefined, hasFile: boolean): string {
  if (!t) return '';
  if (t.special) return 'This template has a changing heading, button address or product list. Raptor cannot fill those in, so Meta would refuse it. Choose another one.';
  if (t.variables > 1) return `This template has ${t.variables} blanks to fill in, and Raptor fills in one: the first name. Choose another one.`;
  if (t.file && !hasFile) return `This template starts with a ${t.file === 'document' ? 'PDF' : t.file === 'image' ? 'picture' : 'video'}. Add that file first.`;
  return '';
}
