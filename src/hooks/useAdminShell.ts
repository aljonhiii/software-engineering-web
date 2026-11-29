import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ADMIN_REFRESH_EVENT, ADMIN_SEARCH_EVENT } from './useAdminSocket';

/** Run `onRefresh` when the admin header's refresh button is pressed. */
export function useAdminRefresh(onRefresh: () => void) {
  const ref = useRef(onRefresh);
  useEffect(() => {
    ref.current = onRefresh;
  });
  useEffect(() => {
    const handler = () => ref.current();
    window.addEventListener(ADMIN_REFRESH_EVENT, handler);
    return () => window.removeEventListener(ADMIN_REFRESH_EVENT, handler);
  }, []);
}

/**
 * Feed the admin header's search box into a page's own search state.
 * Reads `?q=` once on mount, then follows live header searches.
 */
export function useAdminSearch(setSearch: (value: string) => void) {
  const [params] = useSearchParams();
  const initial = params.get('q');
  const setRef = useRef(setSearch);
  useEffect(() => {
    setRef.current = setSearch;
  });
  useEffect(() => {
    if (initial) setRef.current(initial);
  }, [initial]);
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ query: string }>).detail;
      setRef.current(detail?.query ?? '');
    };
    window.addEventListener(ADMIN_SEARCH_EVENT, handler);
    return () => window.removeEventListener(ADMIN_SEARCH_EVENT, handler);
  }, []);
}
