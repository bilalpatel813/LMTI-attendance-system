import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '../../../app/providers/AuthProvider';
import { teacherService } from '../../../services/teacherService';
import { DataTable } from '../../../components/common/DataTable';
import { SearchBar } from '../../../components/common/SearchBar';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { Input, Select } from '../../../components/common/Input';
import { Loader } from '../../../components/common/Loader';
import { TRADES } from '../../../constants/trades';

const emptyForm = { name: '', username: '', trades: [], phone: '', email: '', status: 'Active' };

export const TeachersPage = () => {
  const { can } = useAuth();
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const canCreate = can('teacher.create');
  const canEdit = can('teacher.edit');
  const canDelete = can('teacher.delete');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setTeachers(await teacherService.getTeachers());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter((t) => `${t.name} ${t.username} ${t.email}`.toLowerCase().includes(q));
  }, [teachers, search]);

  const toggleTrade = (code) => {
    setForm((f) => ({
      ...f,
      trades: f.trades.includes(code) ? f.trades.filter((c) => c !== code) : [...f.trades, code]
    }));
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setError('');
    setShowForm(true);
  };

  const openEdit = (t) => {
    setEditing(t.id);
    setForm({ name: t.name, username: t.username, trades: t.trades || [], phone: t.phone || '', email: t.email || '', status: t.status || 'Active' });
    setError('');
    setShowForm(true);
  };

  const submit = async () => {
    if (!form.name.trim() || !form.username.trim()) {
      setError('Name and username are required.');
      return;
    }
    if (editing) {
      await teacherService.updateTeacher(editing, form);
    } else {
      await teacherService.createTeacher(form);
    }
    setShowForm(false);
    load();
  };

  const confirmDelete = async () => {
    if (deleteTarget) {
      await teacherService.deleteTeacher(deleteTarget.id);
      setDeleteTarget(null);
      load();
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Name',
      sortable: true,
      render: (t) => <span style={{ fontWeight: 600, color: 'var(--navy)' }}>{t.name}</span>
    },
    { key: 'username', label: 'Username', sortable: true },
    {
      key: 'trades',
      label: 'Trades assigned',
      render: (t) => (
        <span>
          {(t.trades || []).map((c) => (
            <span key={c} className="chip">
              {c}
            </span>
          ))}
          {!(t.trades || []).length && <span style={{ color: 'var(--muted)' }}>—</span>}
        </span>
      )
    },
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email' },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (t) => <span className={`pill ${t.status === 'Active' ? 'pill-present' : 'pill-leave'}`}>{t.status}</span>
    },
    ...(canEdit || canDelete
      ? [
          {
            key: 'actions',
            label: 'Actions',
            render: (t) => (
              <span className="row-actions">
                {canEdit && (
                  <button type="button" className="btn btn-sm" aria-label={`Edit ${t.name}`} onClick={() => openEdit(t)}>
                    <Pencil size={13} /> Edit
                  </button>
                )}
                {canDelete && (
                  <button type="button" className="btn btn-sm btn-danger" aria-label={`Delete ${t.name}`} onClick={() => setDeleteTarget(t)}>
                    <Trash2 size={13} /> Delete
                  </button>
                )}
              </span>
            )
          }
        ]
      : [])
  ];

  return (
    <div>
      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1>Teachers</h1>
          <p>{teachers.length} teachers · managed by Admin and Principal</p>
        </div>
        {canCreate && (
          <Button variant="primary" onClick={openCreate}>
            <Plus size={15} /> Create teacher
          </Button>
        )}
      </div>

      <div className="filters">
        <div className="f-item search">
          <label htmlFor="teacher-search">Search</label>
          <SearchBar value={search} onChange={setSearch} placeholder="Search by name, username or email…" />
        </div>
      </div>

      <div className="card">
        {loading ? (
          <Loader label="Loading teachers…" />
        ) : (
          <DataTable columns={columns} rows={filtered} emptyMessage="No matching records found" />
        )}
      </div>

      <Modal
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editing ? 'Edit teacher' : 'Create teacher'}
        footer={
          <>
            <Button onClick={() => setShowForm(false)}>Cancel</Button>
            <Button variant="primary" onClick={submit}>
              {editing ? 'Save changes' : 'Create teacher'}
            </Button>
          </>
        }
      >
        {error && (
          <div className="error-banner" role="alert">
            {error}
          </div>
        )}
        <Input label="Full name" name="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input
          label="Username (login)"
          name="username"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
          placeholder="e.g. teacher13"
        />
        <div>
          <label className="field">Trades assigned</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {TRADES.map((t) => (
              <button
                key={t.code}
                type="button"
                className="btn btn-sm"
                aria-pressed={form.trades.includes(t.code)}
                onClick={() => toggleTrade(t.code)}
                style={
                  form.trades.includes(t.code)
                    ? { background: 'var(--blue)', color: '#fff', borderColor: 'var(--blue)' }
                    : undefined
                }
              >
                {t.code}
              </button>
            ))}
          </div>
        </div>
        <div className="form-row">
          <Input label="Phone" name="phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input label="Email" name="email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>
        <Select label="Status" name="status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
          <option>Active</option>
          <option>On Leave</option>
          <option>Inactive</option>
        </Select>
        <p style={{ color: 'var(--muted)', fontSize: 12.5, margin: 0 }}>
          New teachers sign in with password <strong>teacher123</strong> in this demo.
        </p>
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete teacher"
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
          Delete teacher <strong>{deleteTarget?.name}</strong>? Their login access will be removed.
        </p>
      </Modal>
    </div>
  );
};
