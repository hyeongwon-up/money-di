import { useState, useEffect, useCallback, useRef } from 'react';
import { useExchangeRates } from './useExchangeRates';
import { valueAsset } from '../utils/currency';
import { assetApi } from '../api/assetApi';

export const useAssets = ({ enabled = true } = {}) => {
  const active = useRef(false);
  const generation = useRef(0);
  const pending = useRef(null);
  const historyPending = useRef(null);
  const healthPending = useRef(null);
  const statusVersion = useRef(0);
  const lastDataSucceeded = useRef(false);
  const exchange = useExchangeRates({ enabled });
  const [assets, setAssets] = useState([]);
  const [itemHistory, setItemHistory] = useState([]);
  const [itemHistoryLastSuccess, setItemHistoryLastSuccess] = useState(null);
  const [itemHistoryError, setItemHistoryError] = useState(false);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isServerOnline, setIsServerOnline] = useState(false);
  const [fetching, setFetching] = useState(enabled);
  const [historyFetching, setHistoryFetching] = useState(false);
  const [fetchError, setFetchError] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  const fetchItemHistory = useCallback(async () => {
    if (!active.current) return;
    const request = { generation: generation.current };
    historyPending.current = request;
    setHistoryFetching(true);
    const isCurrent = () => active.current && generation.current === request.generation && historyPending.current === request;
    try {
      const { data } = await assetApi.getItemHistory();
      if (!isCurrent()) return;
      if (!Array.isArray(data)) throw new Error('Invalid item history response');
      setItemHistory(data);
      setItemHistoryLastSuccess(new Date());
      setItemHistoryError(false);
    } catch {
      if (isCurrent()) setItemHistoryError(true);
    } finally {
      if (isCurrent()) setHistoryFetching(false);
      if (historyPending.current === request) historyPending.current = null;
    }
  }, []);

  const fetchData = useCallback(async function loadAssets() {
    if (!active.current) return;
    if (pending.current) {
      const current = pending.current;
      // A save can finish during an existing refresh. Fetch once more afterward
      // so the earlier response cannot leave the just-saved balance out of date.
      current.followUp ||= current.finished.then(() => {
        if (active.current && generation.current === current.generation) return loadAssets();
      });
      return current.followUp;
    }
    let finish;
    const request = {
      generation: generation.current,
      finished: new Promise(resolve => { finish = resolve; })
    };
    pending.current = request;
    statusVersion.current += 1;
    setFetching(true);
    // Individual history can be slower or unavailable on an older backend.
    // It must not hold up the current balances and total history.
    void fetchItemHistory();
    const isCurrent = () => active.current && generation.current === request.generation;
    try {
      const [assetRes, historyRes] = await Promise.all([
        assetApi.getAssets(),
        assetApi.getHistory()
      ]);
      if (!isCurrent()) return;
      if (!Array.isArray(assetRes.data) || !Array.isArray(historyRes.data)) throw new Error('Invalid asset response');
      setAssets(assetRes.data.map(asset => ({ ...asset, category: asset.category === 'LOAN' ? 'DEBT' : asset.category })));
      lastDataSucceeded.current = true;
      setFetchError(false);
      setIsServerOnline(true);
      setHistory([...historyRes.data].sort((a, b) => new Date(a.recordedDate) - new Date(b.recordedDate)));
      setLastUpdatedAt(new Date().toISOString());
    } catch {
      if (!isCurrent()) return;
      lastDataSucceeded.current = false;
      setFetchError(true);
      setIsServerOnline(false);
    } finally {
      if (pending.current === request) pending.current = null;
      if (isCurrent()) setFetching(false);
      finish();
    }
  }, [fetchItemHistory]);

  const checkHealth = useCallback(async () => {
    if (!active.current || pending.current || healthPending.current) return;
    const request = { generation: generation.current, version: statusVersion.current };
    healthPending.current = request;
    const isCurrent = () => active.current && generation.current === request.generation && statusVersion.current === request.version;
    try {
      await assetApi.checkHealth();
      // A health response cannot override a failed asset request.
      if (isCurrent() && lastDataSucceeded.current) setIsServerOnline(true);
    } catch {
      if (isCurrent()) setIsServerOnline(false);
    } finally {
      if (healthPending.current === request) healthPending.current = null;
    }
  }, []);

  useEffect(() => {
    active.current = enabled;
    if (!enabled) {
      setFetching(false);
      setHistoryFetching(false);
      setIsServerOnline(false);
      return;
    }
    fetchData();
    const interval = setInterval(() => { if (!document.hidden) checkHealth(); }, 30000);
    return () => {
      active.current = false;
      generation.current += 1;
      pending.current = null;
      historyPending.current = null;
      healthPending.current = null;
      clearInterval(interval);
    };
  }, [enabled, fetchData, checkHealth]);

  useEffect(() => {
    if (!enabled || !fetchError || fetching) return;
    const timer = setTimeout(() => { if (!document.hidden) fetchData(); }, 15000);
    const visible = () => { if (!document.hidden) fetchData(); };
    document.addEventListener('visibilitychange', visible);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', visible); };
  }, [enabled, fetchError, fetching, fetchData]);

  return {
    fetching,
    fetchError,
    lastUpdatedAt,
    historyFetching,
    ...exchange,
    assets: assets.map(asset => valueAsset(asset, exchange.rates)),
    setAssets,
    itemHistory,
    itemHistoryError,
    itemHistoryLastSuccess,
    history,
    setHistory,
    loading,
    setLoading,
    isServerOnline,
    fetchData,
    refreshItemHistory: fetchItemHistory,
    refreshAssets: fetchData
  };
};
