import { useEffect, useRef } from 'react';

/** Closes a small menu when the person clicks somewhere else or presses Escape. Put the returned ref on the box that holds the menu. */
export default function useCloseOutside(open: boolean, setOpen: (open: boolean) => void) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const press = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', press);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', press); document.removeEventListener('keydown', key); };
  }, [open, setOpen]);
  return box;
}
