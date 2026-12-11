import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download } from 'lucide-react';
import { useAuth } from '../../../app/providers/AuthProvider';
import { useHolidays } from '../../../contexts/HolidayContext';
import { attendanceService } from '../../../services/attendanceService';
import { tradeService } from '../../../services/tradeService';
import { DataTable } from '../../../components/common/DataTable';
import { StatusPill } from '../../../components/common/StatusPill';
import { StatCard } from '../../../components/common/StatCard';
import { Button } from '../../../components/common/Button';
import { Loader } from '../../../components/common/Loader';
import { todayKey, fmtDate } from '../../../utils/dateUtils';
import { downloadCsv, INSTITUTE } from '../../../utils/csv';

export const TradeDetailPage = () => {
  const { code } = useParams();
  const { user, can } = useAuth();
  const { extraHolidays } = useHolidays();
  const navigate = useNavigate();

  const [trade, setTrade] = useState(null);
  const [rows, setRows] = useState([]);
  const [date, setDate] = useState(todayKey());
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const today = todayKey();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const t = await tradeService.getTradeByCode(code);
      if (!t) {
        setNotFound(true);
        return;
      }
      // Teachers may only open trades assigned to them.
      if (user?.role === 'teacher' && !(user.trades || []).includes(code)) {
        setNotFound(true);
        return;
      }
      setTrade(t);
      const all = await attendanceService.getAttendanceForDate(date, extraHolidays);
      setRows(all.filter((r) => r.tradeCode === code));
    } finally {
      setLoading(false);
    }
  }, [code, date, extraHolidays, user]);

  useEffect(() => {
    load();
  }, [load]);

  const present = rows.filter((r) => r.status === 'Present').length;
  const absent = rows.filter((r) => r.status === 'Absent').length;
  const leave = rows.filter((r) => r.status === 'Leave').length;
  const percent = rows.length ? Math.round((present / rows.length) * 100) : 0;

  const exportCsv = () => {
    const header = [INSTITUTE, '', `Trade attendance — ${trade?.code}`, `Date: ${date}`, `Attendance: ${percent}% (${present} of ${rows.length} present)`, ''];
    const cols = ['Name', 'Roll Number', 'Trade', 'In Time', 'Out Time', 'Status'];
    const body = rows.map((r) => [r.name, r.roll, r.tradeCode, r.inLabel, r.outLabel, r.status]);
    downloadCsv(`trade-${code}-${date}.csv`, [...header, cols, ...body]);
  };

  if (notFound) {
    return (
      <div className="card" style={{ padding: 32, textAlign: 'center' }}>
        <h2 style={{ color: 'var(--navy)' }}>Trade not found</h2>
        <p style={{ color: 'var(--muted)' }}>This trade does not exist or is not assigned to you.</p>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/trades')}>
          Back to Trades
        </button>
      </div>
    );
  }

  if (loading && !trade) return <Loader label="Loading trade…" />;

  const columns = [
    {
      key: 'name',
      label: 'Student',
      sortable: true,
      render: (r) => <span style={{ fontWeight: 600, color: 'var(--navy)' }}>{r.name}</span>
    },
    { key: 'roll', label: 'Roll number', sortable: true },
    { key: 'tradeCode', label: 'Trade' },
    { key: 'inLabel', label: 'In time' },
    { key: 'outLabel', label: 'Out time' },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (r) => <StatusPill status={r.status} />
    }
  ];

  return (
    <div>
      <button type="button" className="btn btn-sm" onClick={() => navigate('/trades')} style={{ marginBottom: 14 }}>
        <ArrowLeft size={14} /> Back to Trades
      </button>

      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1>
            {trade?.short} – {trade?.level} <span style={{ color: 'var(--muted)', fontSize: 15 }}>({trade?.code})</span>
          </h1>
          <p>
            {trade?.name} · <strong style={{ color: 'var(--blue)' }}>{percent}% attended</strong> on {fmtDate(date)}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <div>
            <label className="field" htmlFor="trade-date">
              Date
            </label>
            <input
              id="trade-date"
              className="input"
              type="date"
              max={today}
              value={date}
              onChange={(e) => setDate(e.target.value || today)}
              style={{ width: 170 }}
            />
          </div>
          {can('student.export') && (
            <Button onClick={exportCsv}>
              <Download size={15} /> Export CSV
            </Button>
          )}
        </div>
      </div>

      <div className="grid-kpi" style={{ gridTemplateColumns: 'repeat(5,1fr)', marginBottom: 16 }}>
        <StatCard label="Total students" value={rows.length} sub={fmtDate(date)} />
        <StatCard label="Present" value={present} accent="#138454" />
        <StatCard label="Absent" value={absent} accent="#c33e49" />
        <StatCard label="Leave" value={leave} accent="#c2410c" />
        <StatCard label="Attendance %" value={`${percent}%`} accent="#2864dc" sub={`${present} of ${rows.length} attended`} />
      </div>

      <div className="card" style={{ padding: '18px 20px', marginBottom: 16 }}>
        <h3 className="section-title">Students attended</h3>
        <p className="section-sub">
          {present} of {rows.length} students attended on {fmtDate(date)}
        </p>
        <div className="hbar-row">
          <span className="hb-label">Attended</span>
          <div className="hbar-track">
            <div className={`hbar-fill${percent < 60 ? ' low' : percent < 75 ? ' mid' : ''}`} style={{ width: `${percent}%` }} />
          </div>
          <span className="hb-val">{percent}%</span>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <Loader label="Loading students…" />
        ) : (
          <DataTable columns={columns} rows={rows} emptyMessage="No students in this trade" onRowClick={(r) => navigate(`/students/${r.id}`)} />
        )}
      </div>
    </div>
  );
};
