// Trade data access.
//
// Mode switch (VITE_USE_MOCK):
//   true  -> local seeded demo data persisted to sessionStorage (original mock)
//   false -> Firebase callable functions (listTrades/createTrade/updateTrade)
//
// There is no backend delete for trades, so the real branch soft-deletes by
// setting status INACTIVE via updateTrade and hides inactive trades here.

import { TRADES } from '../constants/trades';
import { USE_MOCK } from '../firebase/firebaseConfig';
import { callFunction } from '../firebase/callable';
import { tradeFromBackend, tradeToBackendCreate, tradeToBackendUpdate } from './mappers';

const KEY = 'lmti-trades';
let cache = null;

const load = () => {
  if (cache) return cache;
  try {
    const raw = sessionStorage.getItem(KEY);
    cache = raw ? JSON.parse(raw) : structuredClone(TRADES);
  } catch {
    cache = structuredClone(TRADES);
  }
  return cache;
};

const persist = () => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* ignore */
  }
};

const mockTradeService = {
  async getTrades() {
    return structuredClone(load());
  },
  async getTradeByCode(code) {
    const t = load().find((x) => x.code === code);
    return t ? { ...t } : null;
  },
  async createTrade(data) {
    const list = load();
    if (list.some((t) => t.code === data.code)) throw new Error('Trade code already exists');
    const trade = { ...data };
    list.push(trade);
    persist();
    return { ...trade };
  },
  async updateTrade(code, data) {
    const list = load();
    const idx = list.findIndex((t) => t.code === code);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...data };
    persist();
    return { ...list[idx] };
  },
  async deleteTrade(code) {
    const list = load();
    const idx = list.findIndex((t) => t.code === code);
    if (idx === -1) return false;
    list.splice(idx, 1);
    persist();
    return true;
  }
};

const visible = (t) => t.status !== 'Inactive';

const realTradeService = {
  async getTrades() {
    const res = await callFunction('listTrades', {});
    const trades = res?.trades || [];
    return trades.map(tradeFromBackend).filter(visible);
  },
  async getTradeByCode(code) {
    const trades = await realTradeService.getTrades();
    return trades.find((x) => x.code === code) || null;
  },
  async createTrade(data) {
    const res = await callFunction('createTrade', tradeToBackendCreate(data));
    return { ...tradeFromBackend(res), ...data, code: res.code || data.code };
  },
  async updateTrade(code, data) {
    const res = await callFunction('updateTrade', { tradeId: code, ...tradeToBackendUpdate(data) });
    return tradeFromBackend(res);
  },
  async deleteTrade(code) {
    await callFunction('updateTrade', { tradeId: code, status: 'INACTIVE' });
    return true;
  }
};

export const tradeService = USE_MOCK ? mockTradeService : realTradeService;
