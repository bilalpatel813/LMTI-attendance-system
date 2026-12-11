// Seeded mock data. Swap these services for Firebase later — UI never imports this file directly.
// TODO(firebase): replace with Firestore collections students/teachers/trades.

import { TRADES } from '../../constants/trades';
import { rngFor } from '../../utils/seededRandom';

export const FIRST_NAMES = [
  'Aarav', 'Aditi', 'Akash', 'Ananya', 'Arjun', 'Asha', 'Ayush', 'Deepak', 'Divya', 'Harsh',
  'Isha', 'Karan', 'Kavita', 'Kunal', 'Manish', 'Meera', 'Nikhil', 'Nisha', 'Pooja', 'Pradeep',
  'Priya', 'Rahul', 'Rajesh', 'Rani', 'Ravi', 'Ritu', 'Rohit', 'Sandeep', 'Shreya', 'Suman',
  'Suraj', 'Vikash', 'Vijay', 'Vineeta', 'Yash', 'Zoya', 'Ankit', 'Neha', 'Pankaj', 'Sneha'
];

export const LAST_NAMES = [
  'Sharma', 'Verma', 'Gupta', 'Singh', 'Yadav', 'Kumar', 'Mehrotra', 'Srivastava', 'Pandey',
  'Mishra', 'Tiwari', 'Chauhan', 'Rathore', 'Agarwal', 'Bharti'
];

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const phoneFrom = (rng) => '9' + String(Math.floor(rng() * 900000000) + 100000000);

const buildStudents = () => {
  const out = [];
  TRADES.forEach((trade) => {
    for (let i = 1; i <= 24; i++) {
      const roll = `${trade.code}-${String(i).padStart(3, '0')}`;
      const rng = rngFor(`roster|${roll}`);
      const first = pick(rng, FIRST_NAMES);
      const last = pick(rng, LAST_NAMES);
      const name = `${first} ${last}`;
      out.push({
        id: `stu-${trade.code}-${i}`,
        name,
        roll,
        trade: trade.name,
        tradeCode: trade.code,
        phone: phoneFrom(rng),
        email: `${first.toLowerCase()}.${last.toLowerCase()}${i}@example.edu`,
        guardianName: `${pick(rng, FIRST_NAMES)} ${last}`,
        admissionYear: trade.level === 'SR' ? 2023 : 2024,
        batch: trade.level === 'SR' ? '2023-25' : '2024-26',
        status: 'Active'
      });
    }
  });
  return out;
};

export const MOCK_STUDENTS = buildStudents();

export const MOCK_TEACHERS = [
  { id: 't1', name: 'Rajesh Kumar', username: 'teacher1', employeeId: 'EMP-001', trades: ['RACS', 'RACJ'], phone: '9812345678', email: 'rajesh.kumar@example.edu', status: 'Active' },
  { id: 't2', name: 'Sunita Verma', username: 'teacher2', employeeId: 'EMP-002', trades: ['FITS', 'FITJ'], phone: '9823456789', email: 'sunita.verma@example.edu', status: 'Active' },
  { id: 't3', name: 'Amitabh Srivastava', username: 'teacher3', employeeId: 'EMP-003', trades: ['ELSR', 'ELJR'], phone: '9834567890', email: 'amitabh.s@example.edu', status: 'Active' },
  { id: 't4', name: 'Kavita Mishra', username: 'teacher4', employeeId: 'EMP-004', trades: ['ETSR', 'ETJR'], phone: '9845678901', email: 'kavita.mishra@example.edu', status: 'Active' },
  { id: 't5', name: 'Vikram Singh', username: 'teacher5', employeeId: 'EMP-005', trades: ['LFTS', 'LFTJ'], phone: '9856789012', email: 'vikram.singh@example.edu', status: 'Active' },
  { id: 't6', name: 'Priya Nair', username: 'teacher6', employeeId: 'EMP-006', trades: ['ITES', 'ITEJ'], phone: '9867890123', email: 'priya.nair@example.edu', status: 'Active' },
  { id: 't7', name: 'Manoj Tiwari', username: 'teacher7', employeeId: 'EMP-007', trades: ['RACS', 'ELSR'], phone: '9878901234', email: 'manoj.tiwari@example.edu', status: 'Active' },
  { id: 't8', name: 'Rekha Gupta', username: 'teacher8', employeeId: 'EMP-008', trades: ['FITJ', 'ETJR'], phone: '9889012345', email: 'rekha.gupta@example.edu', status: 'On Leave' },
  { id: 't9', name: 'Suresh Yadav', username: 'teacher9', employeeId: 'EMP-009', trades: ['LFTS', 'ITES'], phone: '9890123456', email: 'suresh.yadav@example.edu', status: 'Active' },
  { id: 't10', name: 'Anjali Chauhan', username: 'teacher10', employeeId: 'EMP-010', trades: ['ELJR', 'ITEJ'], phone: '9901234567', email: 'anjali.chauhan@example.edu', status: 'Active' },
  { id: 't11', name: 'Deepak Rathore', username: 'teacher11', employeeId: 'EMP-011', trades: ['RACJ', 'LFTJ'], phone: '9912345678', email: 'deepak.rathore@example.edu', status: 'Active' },
  { id: 't12', name: 'Neha Agarwal', username: 'teacher12', employeeId: 'EMP-012', trades: ['FITS', 'ETSR'], phone: '9923456789', email: 'neha.agarwal@example.edu', status: 'Active' }
];

export const DEMO_ACCOUNTS = [
  { username: 'admin', password: 'admin123', role: 'admin', name: 'System Administrator', designation: 'Administrator' },
  { username: 'principal', password: 'principal123', role: 'principal', name: 'Dr. Meena Sharma', designation: 'Principal' }
];
