// Teacher data access.
//
// Mode switch (VITE_USE_MOCK):
//   true  -> local seeded demo data persisted to sessionStorage (original mock)
//   false -> Firebase callable functions (listTeachers/createTeacher/
//            updateTeacher/softDeleteTeacher/assignTeacherToTrade)
//
// Backend notes: createTeacher generates the login email + temporary
// password server-side from the teacher's name and accepts a single primary
// tradeId; additional trades from the form are attached afterwards via
// assignTeacherToBatch/assignTeacherToTrade-style calls (best effort).
// softDeleteTeacher marks the teacher INACTIVE, so inactive teachers are
// filtered out here to mirror the mock delete behaviour.

import { MOCK_TEACHERS } from './mock/mockData';
import { USE_MOCK } from '../firebase/firebaseConfig';
import { callFunction } from '../firebase/callable';
import { teacherFromBackend, toBackendStatus } from './mappers';

const KEY = 'lmti-teachers';
let cache = null;

const load = () => {
  if (cache) return cache;
  try {
    const raw = sessionStorage.getItem(KEY);
    cache = raw ? JSON.parse(raw) : structuredClone(MOCK_TEACHERS);
  } catch {
    cache = structuredClone(MOCK_TEACHERS);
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

const mockTeacherService = {
  async getTeachers() {
    return structuredClone(load());
  },
  async getTeacherById(id) {
    const t = load().find((x) => x.id === id);
    return t ? { ...t } : null;
  },
  async getTeacherByUsername(username) {
    const t = load().find((x) => x.username.toLowerCase() === String(username).toLowerCase());
    return t ? { ...t } : null;
  },
  async createTeacher(data) {
    const list = load();
    const teacher = {
      id: `t-${Date.now()}`,
      employeeId: `EMP-${String(list.length + 1).padStart(3, '0')}`,
      status: 'Active',
      ...data
    };
    list.push(teacher);
    persist();
    return { ...teacher };
  },
  async updateTeacher(id, data) {
    const list = load();
    const idx = list.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...data };
    persist();
    return { ...list[idx] };
  },
  async deleteTeacher(id) {
    const list = load();
    const idx = list.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    list.splice(idx, 1);
    persist();
    return true;
  }
};

const realTeacherService = {
  async getTeachers() {
    const res = await callFunction('listTeachers', {});
    const teachers = res?.teachers || [];
    return teachers
      .map(teacherFromBackend)
      .filter((t) => t.status !== 'Inactive');
  },
  async getTeacherById(id) {
    const teachers = await realTeacherService.getTeachers();
    return teachers.find((x) => x.id === id) || null;
  },
  async getTeacherByUsername(username) {
    const u = String(username || '').trim().toLowerCase();
    if (!u) return null;
    const teachers = await realTeacherService.getTeachers();
    return (
      teachers.find(
        (x) =>
          x.username.toLowerCase() === u ||
          x.email.toLowerCase() === u ||
          x.email.split('@')[0].toLowerCase() === u
      ) || null
    );
  },
  async createTeacher(data) {
    const trades = data.trades || (data.tradeId ? [data.tradeId] : []);
    const res = await callFunction('createTeacher', {
      name: data.name,
      tradeId: trades[0] || undefined,
      batchId: data.batchId || undefined,
      status: toBackendStatus(data.status) || 'ACTIVE',
    });
    // Attach any additional trades selected in the form (best effort — the
    // teacher account already exists at this point).
    for (const tradeId of trades.slice(1)) {
      try {
        await callFunction('assignTeacherToTrade', { teacherUid: res.uid, tradeId });
      } catch {
        /* ignore: primary trade is already assigned */
      }
    }
    return { ...teacherFromBackend(res), ...data, id: res.uid, uid: res.uid, trades };
  },
  async updateTeacher(id, data) {
    const res = await callFunction('updateTeacher', {
      teacherUid: id,
      tradeId: data.tradeId || data.trades?.[0] || undefined,
      batchId: data.batchId || undefined,
      status: data.status !== undefined ? toBackendStatus(data.status) : undefined,
    });
    return { ...teacherFromBackend(res), ...data, id: res.uid || id, uid: res.uid || id };
  },
  async deleteTeacher(id) {
    await callFunction('softDeleteTeacher', { teacherUid: id });
    return true;
  }
};

export const teacherService = USE_MOCK ? mockTeacherService : realTeacherService;
