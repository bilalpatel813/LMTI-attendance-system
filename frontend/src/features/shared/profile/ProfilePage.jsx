import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, UserRound } from 'lucide-react';
import { useAuth } from '../../../app/providers/AuthProvider';
import { studentService } from '../../../services/studentService';
import { teacherService } from '../../../services/teacherService';
import { Avatar } from '../../../components/common/Avatar';
import { Button } from '../../../components/common/Button';
import { Input } from '../../../components/common/Input';
import { Modal } from '../../../components/common/Modal';
import { Loader } from '../../../components/common/Loader';
import { ROLE_LABEL } from '../../../constants/roles';

export const ProfilePage = () => {
  const { user, can } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showPw, setShowPw] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [displayName, setDisplayName] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        if (user?.role === 'student' && user.studentId) {
          const s = await studentService.getStudentById(user.studentId);
          if (alive) setProfile(s);
        } else if (user?.role === 'teacher') {
          const t = await teacherService.getTeacherByUsername(user.username);
          if (alive) setProfile(t);
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [user]);

  useEffect(() => { setDisplayName(user?.name || ''); }, [user]);

  if (!user) return null;

  const submitPassword = () => {
    setPwError(''); setPwSuccess('');
    if (!current) return setPwError('Enter your current password.');
    if (next.length < 6) return setPwError('New password must be at least 6 characters.');
    if (next !== confirm) return setPwError('New passwords do not match.');
    // TODO(firebase): update password via Firebase Auth.
    setPwSuccess('Password changed successfully (demo).');
    setCurrent(''); setNext(''); setConfirm('');
    setTimeout(() => setShowPw(false), 600);
  };

  const isStudent = user.role === 'student';

  return (
    <div>
      <div className="page-head">
        <h1>My Profile</h1>
        <p>Your account details for the Lalji Mehrotra Technical Institute Attendance System</p>
      </div>

      <div className="card" style={{ padding: '24px 26px', marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
          <Avatar name={user.name} size="lg" />
          <div style={{ flex: 1, minWidth: 220 }}>
            <h2 style={{ margin: '0 0 4px', color: 'var(--navy)' }}>{displayName || user.name}</h2>
            <p style={{ margin: 0, color: 'var(--muted)' }}>
              {ROLE_LABEL[user.role] || user.role}
              {user.designation ? ` · ${user.designation}` : ''}
              {user.username ? ` · ${user.username}` : ''}
            </p>
            <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
              <span className="pill pill-role" style={{ textTransform: 'capitalize' }}>{user.role}</span>
              {isStudent && <Link className="btn btn-sm" to={`/students/${user.studentId}`}>View my attendance</Link>}
            </div>
          </div>
          {can('profile.edit') && (
            <Button onClick={() => { setShowPw(true); setPwError(''); setPwSuccess(''); }}>
              <KeyRound size={15} /> Change password
            </Button>
          )}
        </div>

        <div style={{ marginTop: 22, maxWidth: 520 }}>
          <Input label="Display name" name="displayName" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          <p style={{ color: 'var(--muted)', fontSize: 12.5, marginTop: 6 }}>Demo only — name changes are not persisted to a database yet.</p>
        </div>
      </div>

      <div className="card" style={{ padding: '22px 24px' }}>
        <h3 className="section-title"><UserRound size={16} style={{ verticalAlign: -2 }} /> Account details</h3>
        {loading ? <Loader label="Loading profile…" /> : (
          <div className="kv-grid" style={{ marginTop: 14 }}>
            <div className="kv"><div className="k">Username</div><div className="v">{user.username || '—'}</div></div>
            <div className="kv"><div className="k">Role</div><div className="v" style={{ textTransform: 'capitalize' }}>{user.role}</div></div>
            {isStudent && profile && (<>
              <div className="kv"><div className="k">Roll number</div><div className="v">{profile.roll}</div></div>
              <div className="kv"><div className="k">Trade</div><div className="v">{profile.tradeCode} — {profile.trade}</div></div>
              <div className="kv"><div className="k">Phone</div><div className="v">{profile.phone || '—'}</div></div>
              <div className="kv"><div className="k">Email</div><div className="v">{profile.email || '—'}</div></div>
              <div className="kv"><div className="k">Guardian</div><div className="v">{profile.guardianName || '—'}</div></div>
              <div className="kv"><div className="k">Batch</div><div className="v">{profile.batch || '—'}</div></div>
            </>)}
            {user.role === 'teacher' && profile && (<>
              <div className="kv"><div className="k">Employee ID</div><div className="v">{profile.employeeId || '—'}</div></div>
              <div className="kv"><div className="k">Trades assigned</div><div className="v">{(profile.trades || []).join(', ') || '—'}</div></div>
              <div className="kv"><div className="k">Phone</div><div className="v">{profile.phone || '—'}</div></div>
              <div className="kv"><div className="k">Email</div><div className="v">{profile.email || '—'}</div></div>
              <div className="kv"><div className="k">Status</div><div className="v">{profile.status || 'Active'}</div></div>
            </>)}
            {(user.role === 'admin' || user.role === 'principal') && (<>
              <div className="kv"><div className="k">Designation</div><div className="v">{user.designation || ROLE_LABEL[user.role]}</div></div>
              <div className="kv"><div className="k">Institute</div><div className="v">Lalji Mehrotra Technical Institute</div></div>
            </>)}
          </div>
        )}
      </div>

      <Modal open={showPw} onClose={() => setShowPw(false)} title="Change password"
        footer={<><Button onClick={() => setShowPw(false)}>Cancel</Button><Button variant="primary" onClick={submitPassword}>Change password</Button></>}>
        {pwError && <div className="error-banner" role="alert">{pwError}</div>}
        {pwSuccess && <div className="error-banner" style={{ background: '#e6f7ef', borderColor: '#bfe6d2', color: '#138454' }} role="status">{pwSuccess}</div>}
        <Input label="Current password" name="currentPassword" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        <Input label="New password" name="newPassword" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        <Input label="Confirm new password" name="confirmPassword" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Modal>
    </div>
  );
};
