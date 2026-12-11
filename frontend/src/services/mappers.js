// Translation layer between backend callable shapes (uid, rollNumber,
// tradeId, status: "ACTIVE", ...) and the frontend entity shapes the pages
// already render (id, roll, tradeCode/trade, status: "Active", ...).
// Keeping this mapping inside the service layer means pages never change.

import { tradeByCode } from '../constants/trades';

// --- status ---------------------------------------------------------------

export const toFrontendStatus = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'ACTIVE':
      return 'Active';
    case 'SUSPENDED':
      return 'Suspended';
    case 'INACTIVE':
      return 'Inactive';
    default:
      return status || 'Active';
  }
};

export const toBackendStatus = (status) => {
  const s = String(status || '').trim().toLowerCase();
  if (s.startsWith('activ')) return 'ACTIVE';
  if (s.startsWith('suspend')) return 'SUSPENDED';
  if (!s) return undefined;
  return 'INACTIVE';
};

// --- trades ---------------------------------------------------------------

export const tradeFromBackend = (t) => {
  if (!t) return null;
  const code = t.code || t.id;
  const known = tradeByCode(code);
  return {
    id: t.id || code,
    code,
    short: known?.short || String(code || '').slice(0, 3),
    level: t.level || known?.level || 'SR',
    name: t.name || t.fullName || known?.name || code,
    fullName: t.fullName || t.name || known?.name || code,
    capacity: t.capacity,
    currentEnrollment: t.currentEnrollment,
    status: toFrontendStatus(t.status),
  };
};

export const tradeToBackendCreate = (data) => ({
  code: String(data.code || '').trim().toUpperCase(),
  name: data.fullName || data.name || '',
  fullName: data.fullName || data.name || '',
  level: data.level || 'SR',
  capacity: data.capacity != null ? Number(data.capacity) : undefined,
  status: toBackendStatus(data.status) || 'ACTIVE',
});

export const tradeToBackendUpdate = (data) => {
  const out = {};
  if (data.name !== undefined) out.name = data.name;
  if (data.fullName !== undefined) out.fullName = data.fullName;
  if (data.level !== undefined) out.level = data.level;
  if (data.capacity !== undefined) out.capacity = Number(data.capacity);
  if (data.status !== undefined) out.status = toBackendStatus(data.status);
  return out;
};

// --- students -------------------------------------------------------------

export const studentFromBackend = (s) => {
  if (!s) return null;
  const tradeCode = s.tradeId || s.tradeCode || '';
  const known = tradeByCode(tradeCode);
  return {
    id: s.uid || s.id,
    uid: s.uid || s.id,
    name: s.name || '',
    roll: s.rollNumber || s.roll || '',
    rollNumber: s.rollNumber || s.roll || '',
    tradeId: tradeCode,
    tradeCode,
    trade: known?.name || s.trade || tradeCode,
    batchId: s.batchId || '',
    batch: s.batchId || s.batch || '',
    email: s.email || '',
    phone: s.phone || '',
    guardianName: s.guardianName || '',
    admissionYear: s.admissionYear,
    deviceUserId: s.deviceUserId ?? null,
    status: toFrontendStatus(s.status),
  };
};

// --- teachers -------------------------------------------------------------

export const teacherFromBackend = (t) => {
  if (!t) return null;
  const trades = t.trades || (t.tradeId ? [t.tradeId] : []);
  return {
    id: t.uid || t.id,
    uid: t.uid || t.id,
    name: t.name || '',
    username: t.username || (t.email ? t.email.split('@')[0] : ''),
    email: t.email || '',
    employeeId: t.employeeId || '',
    tradeId: t.tradeId || trades[0] || '',
    batchId: t.batchId || '',
    trades,
    phone: t.phone || '',
    status: toFrontendStatus(t.status),
  };
};
