import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Download, Plus, Trash2, Pencil } from 'lucide-react';
import { useAuth } from '../../../app/providers/AuthProvider';
import { useHolidays } from '../../../contexts/HolidayContext';
import { attendanceService } from '../../../services/attendanceService';
import { studentService } from '../../../services/studentService';
import { tradeService } from '../../../services/tradeService';
import { DataTable } from '../../../components/common/DataTable';
import { Pagination, SearchBar } from '../../../components/common/SearchBar';
import { StatusPill } from '../../../components/common/StatusPill';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { Input, Select } from '../../../components/common/Input';
import { Loader } from '../../../components/common/Loader';
import { todayKey } from '../../../utils/dateUtils';
import { downloadCsv, INSTITUTE } from '../../../utils/csv';
import { TRADES } from '../../../constants/trades';

const PAGE_SIZE = 25;

const emptyForm = {
  name: '',
  tradeCode: 'RACS',
  phone: '',
  email: '',
  guardianName: '',
  admissionYear: 2024,
  batch: '2024-26'
};

export const StudentsPage = () => {
  const { user, can } = useAuth();
  const { extraHolidays } = useHolidays();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const [date, setDate] = useState(params.get('date') || todayKey());
  const [search, setSearch] = useState(params.get('q') || '');
  const [status, setStatus] = useState(params.get('status') || '');
  const [page, setPage] = useState(1);

  const [, setStudents] = useState([]);
  const [rows, setRows] = useState([]);
  const [trades, setTrades] = useState(TRADES);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [formError, setFormError] = useState('');

  const today = todayKey();
  const canEdit = can('student.edit');
  const canCreate = can('student.create');
  const canDelete = can('student.delete');
  const canExport = can('student.export');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, tradeList, all] = await Promise.all([
        studentService.getStudents(),
        tradeService.getTrades(),
        attendanceService.getAttendanceForDate(date, extraHolidays)
      ]);
      setStudents(list);
      setTrades(tradeList);
      setRows(all);
    } finally {
      setLoading(false);
    }
  }, [date, extraHolidays]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setParams(
      {
        ...(search ? { q: search } : {}),
        ...(status ? { status } : {}),
        ...(date !== today ? { date } : {})
      },
      { replace: true }
    );
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status, date]);

  // Teachers only see students of the trades assigned to them.
  const isTeacher = user?.role === 'teacher';
  const myTrades = isTeacher ? user.trades || [] : null;
  const myTradesKey = myTrades ? myTrades.join(',') : '';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (myTrades && !myTrades.includes(r.tradeCode)) return false;
      if (status && r.status !== status) return false;
      if (q && !(`${r.name} ${r.roll}`.toLowerCase().includes(q))) return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, search, status, myTradesKey]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setShowForm(true);
  };

  const openEdit = (row, e) => {
    e?.stopPropagation();
    setEditing(row.id);
    setForm({
      name: row.name,
      tradeCode: row.tradeCode,
      phone: row.phone || '',
      email: row.email || '',
      guardianName: row.guardianName || '',
      admissionYear: row.admissionYear || 2024,
      batch: row.batch || '2024-26'
    });
    setFormError('');
    setShowForm(true);
  };

  const submitForm = async () => {
    if (!form.name.trim()) {
      setFormError('Name is required.');
      return;
    }
    if (editing) {
      await studentService.updateStudent(editing, form);
    } else {
      await studentService.createStudent(form);
    }
    setShowForm(false);
    load();
  };

  const confirmDelete = async () => {
    if (deleteTarget) {
      await studentService.deleteStudent(deleteTarget.id);
      setDeleteTarget(null);
      load();
    }
  };

  const exportCsv = () => {
    const header = [INSTITUTE, '', 'Students attendance', `Date: ${date}`, ''];
    const cols = ['Name', 'Roll Number', 'Trade', 'In Time', 'Out Time', 'Status'];
    const body = filtered.map((r) => [r.name, r.roll, `${r.tradeCode} (${r.trade})`, r.inLabel, r.outLabel, r.status]);
    downloadCsv(`students-${date}.csv`, [...header, cols, ...body]);
  };

  const columns = [
    {
      key: 'name',
      label: 'Student',
      sortable: true,
      render: (r) => (
        <span style={{ fontWeight: 600, color: 'var(--navy)' }}>{r.name}</span>
      )
    },
    { key: 'roll', label: 'Roll number', sortable: true },
    {
      key: 'tradeCode',
      label: 'Trade',
      sortable: true,
      render: (r) => `${r.tradeCode} (${r.trade})`
    },
    { key: 'inLabel', label: 'In time' },
    { key: 'outLabel', label: 'Out time' },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (r) => <StatusPill status={r.status} />
    },
    ...(canEdit || canDelete
      ? [
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <span className="row-actions" onClick={(e) => e.stopPropagation()}>
                {canEdit && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-label={`Edit ${r.name}`}
                    onClick={(e) => openEdit(r, e)}
                  >
                    <Pencil size={13} /> Edit
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    aria-label={`Delete ${r.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(r);
                    }}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                )}
              </span>
            )
          }
        ]
      : [])
  ];

  if (user?.role === 'student') {
    return (
      <div className="card" style={{ padding: 28, textAlign: 'center' }}>
        <h2 style={{ color: 'var(--navy)', marginTop: 0 }}>My Attendance</h2>
        <p style={{ color: 'var(--muted)' }}>View your personal attendance record.</p>
        <Link className="btn btn-primary" to={`/students/${user.studentId || ''}`}>
          Open my record
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1>Students</h1>
          <p>
            Attendance records for {date}
            {isTeacher &&
              (myTrades.length
                ? ` · Showing students of your trades: ${myTrades.join(', ')}`
                : ' · No trades assigned to you yet — contact the office')}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {canExport && (
            <Button onClick={exportCsv}>
              <Download size={15} /> Export CSV
            </Button>
          )}
          {canCreate && (
            <Button variant="primary" onClick={openCreate}>
              <Plus size={15} /> Add student
            </Button>
          )}
        </div>
      </div>

      <div className="filters">
        <div className="f-item search">
          <label htmlFor="student-search">Search</label>
          <SearchBar value={search} onChange={setSearch} placeholder="Search by name or roll number…" />
        </div>
        <div className="f-item">
          <label htmlFor="date-filter">Date</label>
          <input
            id="date-filter"
            className="input"
            type="date"
            max={today}
            value={date}
            onChange={(e) => setDate(e.target.value || today)}
          />
        </div>
        <div className="f-item">
          <label htmlFor="status-filter">Status</label>
          <select id="status-filter" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option>Present</option>
            <option>Absent</option>
            <option>Leave</option>
          </select>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <Loader label="Loading students…" />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={pageRows}
              emptyMessage="No matching records found"
              onRowClick={(row) => navigate(`/students/${row.id}`)}
            />
            <Pagination
              page={page}
              totalPages={totalPages}
              onChange={setPage}
              info={`Showing ${pageRows.length} of ${filtered.length} students`}
            />
          </>
        )}
      </div>

      <Modal
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editing ? 'Edit student' : 'Add student'}
        footer={
          <>
            <Button onClick={() => setShowForm(false)}>Cancel</Button>
            <Button variant="primary" onClick={submitForm}>
              {editing ? 'Save changes' : 'Add student'}
            </Button>
          </>
        }
      >
        {formError && (
          <div className="error-banner" role="alert">
            {formError}
          </div>
        )}
        <Input
          label="Full name"
          name="name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="Student name"
        />
        <Select
          label="Trade"
          name="tradeCode"
          value={form.tradeCode}
          onChange={(e) => setForm({ ...form, tradeCode: e.target.value })}
        >
          {trades.map((t) => (
            <option key={t.code} value={t.code}>
              {t.code} — {t.name}
            </option>
          ))}
        </Select>
        <div className="form-row">
          <Input label="Phone" name="phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input label="Email" name="email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>
        <Input
          label="Guardian name"
          name="guardianName"
          value={form.guardianName}
          onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
        />
        <div className="form-row">
          <Input
            label="Admission year"
            name="admissionYear"
            type="number"
            value={form.admissionYear}
            onChange={(e) => setForm({ ...form, admissionYear: Number(e.target.value) })}
          />
          <Input label="Batch" name="batch" value={form.batch} onChange={(e) => setForm({ ...form, batch: e.target.value })} />
        </div>
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete student"
        footer={
          <>
            <Button onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="danger" onClick={confirmDelete}>
              <Trash2 size={14} style={{ verticalAlign: -2 }} /> Delete
            </Button>
          </>
        }
      >
        <p style={{ margin: 0 }}>
          Are you sure you want to delete <strong>{deleteTarget?.name}</strong> ({deleteTarget?.roll})? This cannot be
          undone.
        </p>
      </Modal>
    </div>
  );
};
