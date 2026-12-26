import { useCallback, useEffect, useRef, useState } from 'react';
import axios from '../api';
const cacheKey = 'money-di-exchange-rates-v1';
function cachedRates() {
  try {
    const data = JSON.parse(localStorage.getItem(cacheKey));
    return Array.isArray(data) ? data.filter(q => ['USD', 'USDT'].includes(q.currency) && Number(q.rate) > 0 && q.fetchedAt).map(q => ({ ...q, stale: true })) : [];
  } catch { return []; }
}
export function useExchangeRates({ enabled = true } = {}) {
  const [rates, setRates] = useState(cachedRates);
  const [rateLoading, setLoading] = useState(false);
  const [rateError, setError] = useState(false);
  const active = useRef(false);
  const pending = useRef(null);
  const refreshRates = useCallback(async () => {
    if (!active.current || pending.current) return;
    const request = new AbortController();
    pending.current = request;
    setLoading(true);
    const isCurrent = () => active.current && pending.current === request && !request.signal.aborted;
    try {
      const { data } = await axios.get('/api/exchange-rates', { timeout: 60000, signal: request.signal });
      if (!isCurrent()) return;
      if (!Array.isArray(data)) throw new Error('Invalid rates');
      setRates(previous => {
        const merged = ['USD', 'USDT'].map(currency => {
          const quote = data.find(q => q.currency === currency && q.available && Number(q.rate) > 0);
          return quote || { ...previous.find(q => q.currency === currency), currency, stale: true };
        });
        try { localStorage.setItem(cacheKey, JSON.stringify(merged)); } catch { /* Cache is optional. */ }
        return merged;
      });
      setError(['USD', 'USDT'].some(currency => !data.some(q => q.currency === currency && q.available && !q.stale && Number(q.rate) > 0)));
    } catch {
      if (!isCurrent()) return;
      setError(true); setRates(previous => previous.map(q => ({ ...q, stale: true })));
    } finally {
      if (isCurrent()) setLoading(false);
      if (pending.current === request) pending.current = null;
    }
  }, []);
  useEffect(() => {
    active.current = enabled;
    if (!enabled) {
      setLoading(false);
      return;
    }
    refreshRates();
    const timer = setInterval(() => { if (!document.hidden) refreshRates(); }, 60000);
    const visible = () => { if (!document.hidden) refreshRates(); };
    document.addEventListener('visibilitychange', visible);
    return () => {
      active.current = false;
      pending.current?.abort();
      pending.current = null;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [enabled, refreshRates]);
  return { rates, rateLoading, rateError, refreshRates };
}
