import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import type { ContactCategory } from '../lib/contactCategories';
import { useColumn } from './useColumn';

const CHANGED = 'raptor:contact-categories';
/** Tells every part of the screen that shows categories to read them again. */
export const categoriesChanged = () => window.dispatchEvent(new Event(CHANGED));

/** The company's contact categories. `installed` is false until the database file has been run: then nothing about them is shown. */
export function useContactCategories(): { installed: boolean; rhythm: boolean; categories: ContactCategory[] } {
  const installed = !!useColumn('contacts', 'category_id');
  const rhythm = !!useColumn('contact_categories', 'every_days');
  const [categories, setCategories] = useState<ContactCategory[]>([]);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('contact_categories').select(`id, name, tone, sort_order, created_by${rhythm ? ', every_days' : ''}`).order('sort_order').order('name');
    if (!error) setCategories((data || []) as unknown as ContactCategory[]);
  }, [rhythm]);
  useEffect(() => {
    if (!installed) return undefined;
    load();
    window.addEventListener(CHANGED, load);
    return () => window.removeEventListener(CHANGED, load);
  }, [installed, load]);
  return { installed, rhythm, categories };
}
