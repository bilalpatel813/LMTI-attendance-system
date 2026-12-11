// Student data access.
//
// Mode switch (VITE_USE_MOCK):
//   true  -> local seeded demo data persisted to sessionStorage (original mock)
//   false -> Firebase callable functions (listStudents/getStudent/
//            createStudent/updateStudent/softDeleteStudent)
//
// Backend notes: createStudent requires a rollNumber and batchId. The mock
// UI auto-generates roll numbers, so the real branch does the same
// (`<TRADECODE>-NNN` based on the current roster) unless the form supplies
// one. Login emails are generated server-side as
// `student-<rollnumber>@iti.edu`. softDeleteStudent marks the student
// INACTIVE, so inactive students are filtered out here to mirror the mock
// delete behaviour.

import { MOCK_STUDENTS } from './mock/mockData';
import { USE_MOCK } from '../firebase/firebaseConfig';
import { callFunction } from '../firebase/callable';
import { studentFromBackend, toBackendStatus } from './mappers';

const KEY = 'lmti-students';
let cache = null;

const load = () => {
  if (cache) return cache;
  try {
    const raw = sessionStorage.getItem(KEY);
    cache = raw ? JSON.parse(raw) : [...MOCK_STUDENTS];
  } catch {
    cache = [...MOCK_STUDENTS];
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

const mockStudentService = {
  async getStudents() {
    return [...load()];
  },
  async getStudentById(id) {
    return load().find((s) => s.id === id) || null;
  },
  async getStudentByRoll(roll) {
    return load().find((s) => s.roll.toLowerCase() === String(roll).toLowerCase()) || null;
  },
  async createStudent(data) {
    const list = load();
    const sameTrade = list.filter((s) => s.tradeCode === data.tradeCode);
    const nextNum = sameTrade.length + 1;
    const student = {
      id: `stu-${data.tradeCode}-x${Date.now()}`,
      roll: `${data.tradeCode}-${String(nextNum).padStart(3, '0')}`,
      status: 'Active',
      ...data
    };
    if (!student.roll || student.roll.includes('-x')) {
      student.roll = `${data.tradeCode}-${String(nextNum).padStart(3, '0')}`;
    }
    list.push(student);
    persist();
    return student;
  },
  async updateStudent(id, data) {
    const list = load();
    const idx = list.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...data };
    persist();
    return list[idx];
  },
  async deleteStudent(id) {
    const list = load();
    const idx = list.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    list.splice(idx, 1);
    persist();
    return true;
  }
};

const realStudentService = {
  async getStudents() {
    const res = await callFunction('listStudents', {});
    const students = res?.students || [];
    return students
      .map(studentFromBackend)
      .filter((s) => s.status !== 'Inactive');
  },
  async getStudentById(id) {
    try {
      const res = await callFunction('getStudent', { studentUid: id });
      return studentFromBackend(res);
    } catch {
      return null;
    }
  },
  async getStudentByRoll(roll) {
    const students = await realStudentService.getStudents();
    return (
      students.find((s) => s.roll.toLowerCase() === String(roll).toLowerCase()) || null
    );
  },
  async createStudent(data) {
    const tradeCode = data.tradeCode || data.tradeId || '';
    let rollNumber = data.rollNumber || data.roll || '';
    if (!rollNumber) {
      const existing = await realStudentService.getStudents();
      const nextNum = existing.filter((s) => s.tradeCode === tradeCode).length + 1;
      rollNumber = `${tradeCode}-${String(nextNum).padStart(3, '0')}`;
    }
    const res = await callFunction('createStudent', {
      name: data.name,
      tradeId: tradeCode,
      batchId: data.batchId || data.batch || '2024-26',
      rollNumber,
      deviceUserId: data.deviceUserId || undefined,
      status: toBackendStatus(data.status) || 'ACTIVE',
    });
    return { ...studentFromBackend(res), ...data, id: res.uid, uid: res.uid, roll: res.rollNumber, rollNumber: res.rollNumber };
  },
  async updateStudent(id, data) {
    const res = await callFunction('updateStudent', {
      studentUid: id,
      tradeId: data.tradeCode || data.tradeId || undefined,
      batchId: data.batchId || data.batch || undefined,
      rollNumber: data.rollNumber || data.roll || undefined,
      deviceUserId: data.deviceUserId || undefined,
      status: data.status !== undefined ? toBackendStatus(data.status) : undefined,
    });
    return { ...studentFromBackend(res), ...data, id: res.uid || id, uid: res.uid || id };
  },
  async deleteStudent(id) {
    await callFunction('softDeleteStudent', { studentUid: id });
    return true;
  }
};

export const studentService = USE_MOCK ? mockStudentService : realStudentService;
