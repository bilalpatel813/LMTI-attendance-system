/**
 * Seeded emulator verification for Phase B (frontend <-> backend wiring).
 *
 * Prereqs: emulators running (`firebase emulators:start` in backend/).
 * Run:     node seed-verify.cjs        (from backend/functions/)
 *
 * Seeds one principal / trade / teacher / student / attendance record via
 * the real callable functions, then asserts the 8 end-to-end flows:
 *   1. Principal login (Firebase Auth + PRINCIPAL claim)
 *   2. Trade create + list (callable)
 *   3. Teacher create (callable) + known-password login setup
 *   4. Student create (callable) + known-password login setup
 *   5. Teacher login + scoped listStudents
 *   6. Student login (roll-derived email) + getStudent own record
 *   7. processAttendance + dailyReport + monthlyReport
 *   8. updateTrade/updateStudent + softDeleteStudent (INACTIVE)
 *
 * NOTE (emulator seed only): createStudent/createTeacher generate random
 * temporary passwords server-side and never return them (by design — they
 * are shared out-of-band / reset via email in production). For local
 * verification we set a known password on the seeded Auth users via the
 * Admin SDK, so the login flows (>5, 6) can be exercised end to end.
 */

process.env.FIREBASE_AUTH_EMULATOR_HOST = 'localhost:9099';
process.env.FIRESTORE_EMULATOR_HOST = 'localhost:8080';
process.env.GCLOUD_PROJECT = 'iti-attendance-system-dev';

const admin = require('firebase-admin');

const PROJECT = 'iti-attendance-system-dev';
const REGION = 'asia-south1';
const FUNCTIONS_BASE = `http://localhost:5001/${PROJECT}/${REGION}`;
const AUTH_BASE = 'http://localhost:9099/identitytoolkit.googleapis.com/v1';

const today = new Date().toISOString().slice(0, 10);
const [year, month] = today.split('-').map(Number);

let passed = 0;
let failed = 0;
function check(flow, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  flow ${flow} — ${detail}`);
  if (ok) passed++; else failed++;
}

async function call(fn, data, idToken) {
  const res = await fetch(`${FUNCTIONS_BASE}/${fn}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({ data }),
  });
  const json = await res.json().catch(() => ({}));
  if (json.error) {
    const err = new Error(json.error.message || json.error.status || `HTTP ${res.status}`);
    err.code = json.error.status;
    throw err;
  }
  return json.result;
}

async function signIn(email, password) {
  const res = await fetch(`${AUTH_BASE}/accounts:signInWithPassword?key=demo-api-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.idToken) {
    throw new Error(`sign-in failed for ${email}: ${json.error?.message || res.status}`);
  }
  return json; // { idToken, localId, email, ... }
}

function decodeClaims(idToken) {
  const payload = idToken.split('.')[1];
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
}

async function main() {
  admin.initializeApp({ projectId: PROJECT });
  const auth = admin.auth();
  const db = admin.firestore();

  // --- Seed principal (Admin SDK; callable createUser refuses PRINCIPAL) ---
  const principalEmail = 'principal@iti.edu';
  let principal;
  try {
    principal = await auth.getUserByEmail(principalEmail);
  } catch {
    principal = await auth.createUser({
      email: principalEmail,
      password: 'Principal123!',
      displayName: 'Principal',
    });
  }
  await auth.setCustomUserClaims(principal.uid, { role: 'PRINCIPAL' });
  const now = admin.firestore.Timestamp.now();
  await db.collection('users').doc(principal.uid).set({
    uid: principal.uid, name: 'Principal', email: principalEmail,
    role: 'PRINCIPAL', status: 'ACTIVE', createdAt: now, updatedAt: now,
  }, { merge: true });

  // Flow 1 — principal login
  let pToken;
  try {
    const s = await signIn(principalEmail, 'Principal123!');
    pToken = s.idToken;
    check(1, decodeClaims(pToken).role === 'PRINCIPAL', `principal login, claim role=${decodeClaims(pToken).role}`);
  } catch (e) { check(1, false, e.message); }

  // Flow 2 — create + list trade
  let tradeCode = 'RACS';
  try {
    await call('createTrade', { code: tradeCode, name: 'Refrigeration & AC SR', level: 'SR', capacity: 30 }, pToken);
  } catch (e) { if (!/already exists/i.test(e.message)) throw e; }
  const trades = await call('listTrades', {}, pToken);
  check(2, (trades.trades || []).some((t) => t.code === tradeCode), `listTrades contains ${tradeCode} (${(trades.trades || []).length} trades)`);

  // Batch doc required by updateStudent validation (batchId '2024-26').
  // createBatch derives the doc id from the name: '2024-26' -> '2024-26'.
  await call('createBatch', { name: '2024-26', tradeId: tradeCode, academicYear: '2024-2026' }, pToken);

  // Flow 3 — create teacher (callable), set known password for login
  let teacherUid, teacherEmail;
  try {
    const t = await call('createTeacher', { name: 'Rajesh Kumar', tradeId: tradeCode }, pToken);
    teacherUid = t.uid; teacherEmail = t.email;
  } catch (e) {
    if (/already exists/i.test(e.message)) {
      const u = await auth.getUserByEmail('teacher-rajesh.kumar@iti.edu');
      teacherUid = u.uid; teacherEmail = u.email;
    } else throw e;
  }
  await auth.updateUser(teacherUid, { password: 'teacher123' });
  // Real assignment doc so teacher scoping is genuine (best effort).
  try { await call('assignTeacherToTrade', { teacherUid, tradeId: tradeCode }, pToken); } catch { /* scoped list still works unassigned */ }
  check(3, !!teacherUid && !!teacherEmail, `teacher created uid=${teacherUid?.slice(0, 8)}… email=${teacherEmail}`);

  // Flow 4 — create student (callable), set known password for login
  let studentUid, studentEmail;
  try {
    const s = await call('createStudent', {
      name: 'Aarav Sharma', tradeId: tradeCode, batchId: '2024-26', rollNumber: 'RACS-001',
    }, pToken);
    studentUid = s.uid; studentEmail = s.email;
  } catch (e) {
    if (/already exists/i.test(e.message)) {
      const u = await auth.getUserByEmail('student-racs-001@iti.edu');
      studentUid = u.uid; studentEmail = u.email;
    } else throw e;
  }
  await auth.updateUser(studentUid, { password: 'student123' });
  check(4, studentEmail === 'student-racs-001@iti.edu', `student created email=${studentEmail} (roll-derived)`);

  // Flow 5 — teacher login + listStudents
  let tToken;
  try {
    const s = await signIn(teacherEmail, 'teacher123');
    tToken = s.idToken;
    const list = await call('listStudents', {}, tToken);
    const has = (list.students || []).some((x) => x.rollNumber === 'RACS-001');
    check(5, decodeClaims(tToken).role === 'TEACHER' && has, `teacher login (${decodeClaims(tToken).role}), listStudents sees RACS-001`);
  } catch (e) { check(5, false, e.message); }

  // Flow 6 — student login via roll-derived email + getStudent own
  try {
    const s = await signIn('student-racs-001@iti.edu', 'student123');
    const claims = decodeClaims(s.idToken);
    const me = await call('getStudent', { studentUid: studentUid }, s.idToken);
    check(6, claims.role === 'STUDENT' && me.rollNumber === 'RACS-001', `student login (${claims.role}), getStudent own roll=${me.rollNumber}`);
  } catch (e) { check(6, false, e.message); }

  // Flow 7 — attendance + reports
  try {
    const proc = await call('processAttendance', {
      records: [{ studentUid, date: today, subjectId: 'SUBJ-1', status: 'PRESENT', markedBy: principal.uid }],
    }, pToken);
    const daily = await call('dailyReport', { date: today }, pToken);
    const monthly = await call('monthlyReport', { year, month }, pToken);
    const ok = (proc.processed?.length >= 1)
      && daily.present >= 1
      && (daily.records || []).some((r) => r.studentUid === studentUid)
      && monthly.present >= 1;
    check(7, ok, `processAttendance processed=${proc.processed?.length}, daily present=${daily.present}, monthly present=${monthly.present}`);
  } catch (e) { check(7, false, e.message); }

  // Flow 8 — updates + soft delete
  try {
    const upd = await call('updateTrade', { tradeId: tradeCode, capacity: 31 }, pToken);
    await call('updateStudent', { studentUid, batchId: '2024-26' }, pToken);
    await call('softDeleteStudent', { studentUid }, pToken);
    const after = await call('getStudent', { studentUid }, pToken);
    check(8, upd.capacity === 31 && after.status === 'INACTIVE', `updateTrade capacity=${upd.capacity}, student after softDelete status=${after.status}`);
  } catch (e) { check(8, false, e.message); }

  console.log(`\nSeeded accounts: principal=${principalEmail} / Principal123! | teacher=${teacherEmail} / teacher123 | student=${studentEmail} / student123`);
  console.log(`RESULT: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('FATAL', err);
  process.exit(2);
});
