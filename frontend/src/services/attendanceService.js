// Attendance data access.
//
// Mode switch (VITE_USE_MOCK):
//   true  -> deterministic seeded generator (`studentDay`) — original mock
//   false -> `dailyReport` callable joined against the student roster.
//            Backend records carry PRESENT/ABSENT/LATE (no in/out times),
//            so times render as "-" and LATE counts as Present. Students
//            with no record for a working day show as Absent; on Sundays,
//            fixed holidays and extra holidays everyone shows as Leave.
//
// Note: there is currently no student-readable attendance callable, so for
// STUDENT callers `dailyReport` rejects and this service degrades to
// Absent/Leave rows instead of crashing the dashboard.

import { rngFor } from '../utils/seededRandom';
import { STATUSES } from '../constants/statuses';
import { isSunday, isFixedHoliday, todayKey, monthKey, eachDayOfMonth, fmtTime } from '../utils/dateUtils';
import { studentService } from './studentService';
import { USE_MOCK } from '../firebase/firebaseConfig';
import { callFunction } from '../firebase/callable';

export const isExtraHoliday = (key, extraHolidays = []) =>
  extraHolidays.some((h) => (typeof h === 'string' ? h : h.date) === key);

export const isOffDay = (key, extraHolidays = []) =>
  isSunday(key) || isFixedHoliday(key) || isExtraHoliday(key, extraHolidays);

// Mock-only deterministic generator. Kept exported because the mock report
// service uses it directly.
export const studentDay = (student, key, extraHolidays = []) => {
  if (isOffDay(key, extraHolidays)) {
    return { studentId: student.id, roll: student.roll, status: STATUSES.LEAVE, inTime: null, outTime: null, date: key };
  }
  const rng = rngFor(`${key}|${student.roll}`);
  const r = rng();
  if (r < 0.03) {
    return { studentId: student.id, roll: student.roll, status: STATUSES.LEAVE, inTime: null, outTime: null, date: key };
  }
  if (r < 0.11) {
    return { studentId: student.id, roll: student.roll, status: STATUSES.ABSENT, inTime: null, outTime: null, date: key };
  }
  const inTime = 8 * 60 + 45 + Math.floor(rng() * 31);
  const outTime = 16 * 60 + Math.floor(rng() * 16);
  return { studentId: student.id, roll: student.roll, status: STATUSES.PRESENT, inTime, outTime, date: key };
};

const fromBackendStatus = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'PRESENT':
    case 'LATE':
      return STATUSES.PRESENT;
    case 'ABSENT':
      return STATUSES.ABSENT;
    default:
      return STATUSES.ABSENT;
  }
};

// Real-mode helper: one day's attendance records from the backend.
// Returns [] when the caller may not read reports (e.g. STUDENT) so the UI
// degrades gracefully instead of throwing.
export const getDailyRecords = async (date) => {
  try {
    const res = await callFunction('dailyReport', { date });
    return res?.records || [];
  } catch {
    return [];
  }
};

const recordFor = (records, student) =>
  records.find((r) => r.studentUid === student.id || r.studentUid === student.uid) || null;

const mockAttendanceService = {
  async getAttendanceForDate(key, extraHolidays = []) {
    const students = await studentService.getStudents();
    return students.map((s) => {
      const rec = studentDay(s, key, extraHolidays);
      return { ...s, ...rec, inLabel: fmtTime(rec.inTime), outLabel: fmtTime(rec.outTime) };
    });
  },

  async getStudentDay(student, key, extraHolidays = []) {
    return studentDay(student, key, extraHolidays);
  },

  async getStudentMonth(student, monthRefKey, extraHolidays = []) {
    const mk = monthKey(monthRefKey);
    const today = todayKey();
    const days = eachDayOfMonth(monthRefKey)
      .filter((d) => mk < monthKey(today) || d <= today)
      .map((d) => studentDay(student, d, extraHolidays));
    let present = 0;
    let absent = 0;
    let leave = 0;
    days.forEach((d) => {
      if (d.status === STATUSES.PRESENT) present++;
      else if (d.status === STATUSES.ABSENT) absent++;
      else leave++;
    });
    const workingDays = days.filter((d) => !isOffDay(d.date, extraHolidays)).length;
    const percent = workingDays === 0 ? 100 : Math.round((present / workingDays) * 1000) / 10;
    return { days, present, absent, leave, workingDays, totalDays: days.length, percent };
  },

  async getDaySummary(key, extraHolidays = []) {
    const rows = await this.getAttendanceForDate(key, extraHolidays);
    const total = rows.length;
    const present = rows.filter((r) => r.status === STATUSES.PRESENT).length;
    const absent = rows.filter((r) => r.status === STATUSES.ABSENT).length;
    const leave = rows.filter((r) => r.status === STATUSES.LEAVE).length;
    const percent = total === 0 ? 0 : Math.round((present / total) * 1000) / 10;
    return { total, present, absent, leave, percent };
  }
};

const realAttendanceService = {
  async getAttendanceForDate(key, extraHolidays = []) {
    const [students, records] = await Promise.all([
      studentService.getStudents(),
      getDailyRecords(key),
    ]);
    const offDay = isOffDay(key, extraHolidays);
    return students.map((s) => {
      const rec = recordFor(records, s);
      const status = rec
        ? fromBackendStatus(rec.status)
        : offDay
          ? STATUSES.LEAVE
          : STATUSES.ABSENT;
      return {
        ...s,
        studentId: s.id,
        roll: s.roll,
        status,
        inTime: null,
        outTime: null,
        date: key,
        inLabel: '-',
        outLabel: '-',
      };
    });
  },

  async getStudentDay(student, key, extraHolidays = []) {
    if (isOffDay(key, extraHolidays)) {
      return { studentId: student.id, roll: student.roll, status: STATUSES.LEAVE, inTime: null, outTime: null, date: key };
    }
    const records = await getDailyRecords(key);
    const rec = recordFor(records, student);
    return {
      studentId: student.id,
      roll: student.roll,
      status: rec ? fromBackendStatus(rec.status) : STATUSES.ABSENT,
      inTime: null,
      outTime: null,
      date: key,
    };
  },

  async getStudentMonth(student, monthRefKey, extraHolidays = []) {
    const mk = monthKey(monthRefKey);
    const today = todayKey();
    const keys = eachDayOfMonth(monthRefKey).filter((d) => mk < monthKey(today) || d <= today);
    const days = await Promise.all(
      keys.map(async (d) => {
        if (isOffDay(d, extraHolidays)) {
          return { studentId: student.id, roll: student.roll, status: STATUSES.LEAVE, inTime: null, outTime: null, date: d };
        }
        const records = await getDailyRecords(d);
        const rec = recordFor(records, student);
        return {
          studentId: student.id,
          roll: student.roll,
          status: rec ? fromBackendStatus(rec.status) : STATUSES.ABSENT,
          inTime: null,
          outTime: null,
          date: d,
        };
      })
    );
    let present = 0;
    let absent = 0;
    let leave = 0;
    days.forEach((d) => {
      if (d.status === STATUSES.PRESENT) present++;
      else if (d.status === STATUSES.ABSENT) absent++;
      else leave++;
    });
    const workingDays = days.filter((d) => !isOffDay(d.date, extraHolidays)).length;
    const percent = workingDays === 0 ? 100 : Math.round((present / workingDays) * 1000) / 10;
    return { days, present, absent, leave, workingDays, totalDays: days.length, percent };
  },

  async getDaySummary(key, extraHolidays = []) {
    const rows = await this.getAttendanceForDate(key, extraHolidays);
    const total = rows.length;
    const present = rows.filter((r) => r.status === STATUSES.PRESENT).length;
    const absent = rows.filter((r) => r.status === STATUSES.ABSENT).length;
    const leave = rows.filter((r) => r.status === STATUSES.LEAVE).length;
    const percent = total === 0 ? 0 : Math.round((present / total) * 1000) / 10;
    return { total, present, absent, leave, percent };
  }
};

export const attendanceService = USE_MOCK ? mockAttendanceService : realAttendanceService;
