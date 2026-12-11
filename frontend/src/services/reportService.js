// Report aggregations.
//
// Most methods compose trade/student/attendance services, so they work in
// both modes unchanged. Two methods depended on the mock attendance
// generator and get real-mode branches that aggregate `dailyReport`
// records day by day instead:
//   - getMonthPercentForTrade
//   - getWatchlist
// (monthlyReport is institute-wide aggregate only, so per-trade and
// per-student month figures are derived from per-day records.)

import { attendanceService, isOffDay, getDailyRecords } from './attendanceService';
import { studentDay } from './attendanceService';
import { studentService } from './studentService';
import { tradeService } from './tradeService';
import { monthKey, eachDayOfMonth, todayKey, parseKey } from '../utils/dateUtils';
import { USE_MOCK } from '../firebase/firebaseConfig';

const round1 = (n) => Math.round(n * 10) / 10;

const monthWorkingDays = (monthRefKey, extraHolidays = []) => {
  const mk = monthKey(monthRefKey);
  const today = todayKey();
  return eachDayOfMonth(monthRefKey).filter(
    (d) => (mk < monthKey(today) || d <= today) && !isOffDay(d, extraHolidays)
  );
};

// Real-mode: present-count per studentUid over the working days of a month.
const presentCountsForMonth = async (monthRefKey, extraHolidays = []) => {
  const days = monthWorkingDays(monthRefKey, extraHolidays);
  const counts = new Map();
  await Promise.all(
    days.map(async (d) => {
      const records = await getDailyRecords(d);
      records.forEach((r) => {
        if (String(r.status).toUpperCase() === 'PRESENT' || String(r.status).toUpperCase() === 'LATE') {
          counts.set(r.studentUid, (counts.get(r.studentUid) || 0) + 1);
        }
      });
    })
  );
  return { counts, workingDays: days.length };
};

export const reportService = {
  async getTradeStatsForDate(key, extraHolidays = []) {
    const [trades, rows] = await Promise.all([
      tradeService.getTrades(),
      attendanceService.getAttendanceForDate(key, extraHolidays)
    ]);
    return trades.map((t) => {
      const mine = rows.filter((r) => r.tradeCode === t.code);
      const present = mine.filter((r) => r.status === 'Present').length;
      const absent = mine.filter((r) => r.status === 'Absent').length;
      const leave = mine.filter((r) => r.status === 'Leave').length;
      return {
        ...t,
        total: mine.length,
        present,
        absent,
        leave,
        percent: mine.length ? round1((present / mine.length) * 100) : 0
      };
    });
  },

  async getMonthPercentForTrade(code, monthRefKey, extraHolidays = []) {
    if (!USE_MOCK) {
      const students = (await studentService.getStudents()).filter((s) => s.tradeCode === code);
      if (!students.length) return 0;
      const { counts, workingDays } = await presentCountsForMonth(monthRefKey, extraHolidays);
      if (workingDays === 0) return 0;
      const present = students.reduce((sum, s) => sum + (counts.get(s.id) || 0), 0);
      return round1((present / (workingDays * students.length)) * 100);
    }
    const students = (await studentService.getStudents()).filter((s) => s.tradeCode === code);
    const mk = monthKey(monthRefKey);
    const today = todayKey();
    const days = eachDayOfMonth(monthRefKey).filter((d) => mk < monthKey(today) || d <= today);
    let present = 0;
    let working = 0;
    days.forEach((d) => {
      if (isOffDay(d, extraHolidays)) return;
      working += students.length;
      students.forEach((s) => {
        if (studentDay(s, d, extraHolidays).status === 'Present') present++;
      });
    });
    return working === 0 ? 0 : round1((present / working) * 100);
  },

  async getMonthTrend(monthRefKey, extraHolidays = []) {
    const mk = monthKey(monthRefKey);
    const today = todayKey();
    const days = eachDayOfMonth(monthRefKey).filter((d) => mk < monthKey(today) || d <= today);
    const out = [];
    for (const d of days) {
      if (isOffDay(d, extraHolidays)) {
        out.push({ date: d, label: String(parseKey(d).getDate()), percent: null, holiday: true });
      } else {
        const s = await attendanceService.getDaySummary(d, extraHolidays);
        out.push({ date: d, label: String(parseKey(d).getDate()), percent: s.percent, holiday: false });
      }
    }
    return out;
  },

  async getInstituteMonthPercent(monthRefKey, extraHolidays = []) {
    const trades = await tradeService.getTrades();
    const percents = [];
    for (const t of trades) {
      percents.push(await this.getMonthPercentForTrade(t.code, monthRefKey, extraHolidays));
    }
    if (!percents.length) return 0;
    return round1(percents.reduce((a, b) => a + b, 0) / percents.length);
  },

  async getTopBottomTrades(monthRefKey, extraHolidays = []) {
    const trades = await tradeService.getTrades();
    const withPct = [];
    for (const t of trades) {
      withPct.push({ ...t, percent: await this.getMonthPercentForTrade(t.code, monthRefKey, extraHolidays) });
    }
    const sorted = [...withPct].sort((a, b) => b.percent - a.percent);
    return { top5: sorted.slice(0, 5), bottom5: [...sorted].reverse().slice(0, 5) };
  },

  async getWatchlist(monthRefKey, extraHolidays = [], threshold = 75, limit = 12) {
    const students = await studentService.getStudents();
    const rows = [];
    if (!USE_MOCK) {
      const { counts, workingDays } = await presentCountsForMonth(monthRefKey, extraHolidays);
      if (workingDays > 0) {
        for (const s of students) {
          const present = counts.get(s.id) || 0;
          const percent = round1((present / workingDays) * 100);
          if (percent < threshold) {
            rows.push({ ...s, percent, present, workingDays });
          }
        }
      }
    } else {
      for (const s of students) {
        const m = await attendanceService.getStudentMonth(s, monthRefKey, extraHolidays);
        if (m.workingDays > 0 && m.percent < threshold) {
          rows.push({ ...s, percent: m.percent, present: m.present, workingDays: m.workingDays });
        }
      }
    }
    rows.sort((a, b) => a.percent - b.percent);
    return rows.slice(0, limit);
  }
};
