import { useEffect, useState } from 'react';

/** True while the window is narrower than this: a list and its reading pane then take turns instead of sitting side by side. */
export function useNarrow(width = 1000) {
  const [narrow, setNarrow] = useState(typeof window !== 'undefined' && window.innerWidth < width);
  useEffect(() => {
    const on = () => setNarrow(window.innerWidth < width);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [width]);
  return narrow;
}
