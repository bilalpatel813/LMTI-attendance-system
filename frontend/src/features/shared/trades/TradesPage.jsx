import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, AirVent, Wrench, Zap, CircuitBoard, ArrowUpFromLine, MonitorSmartphone, Plus, Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '../../../app/providers/AuthProvider';
import { useHolidays } from '../../../contexts/HolidayContext';
import { reportService } from '../../../services/reportService';
import { tradeService } from '../../../services/tradeService';
import { Button } from '../../../components/common/Button';
import { Modal } from '../../../components/common/Modal';
import { Input, Select } from '../../../components/common/Input';
import { Loader } from '../../../components/common/Loader';
import { todayKey } from '../../../utils/dateUtils';

const ICONS = {
  RAC: AirVent,
  Fitter: Wrench,
  Electrician: Zap,
  Electronic: CircuitBoard,
  Lift: ArrowUpFromLine,
  ITES: MonitorSmartphone
};

const emptyForm = { code: '', short: '', level: 'SR', name: '' };

export const TradesPage = () => {
  const { user, can } = useAuth();
  const { extraHolidays } = useHolidays();
  const navigate = useNavigate();
  const [trades, setTrades] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const canCreate = can('trade.create');
  const canEdit = can('trade.edit');
  const canDelete = can('trade.delete');
  const today = todayKey();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, dayStats] = await Promise.all([
        tradeService.getTrades(),
        reportService.getTradeStatsForDate(today, extraHolidays)
      ]);
      setTrades(list);
      const map = {};
      dayStats.forEach((s) => {
        map[s.code] = s;
      });
      setStats(map);
    } finally {
      setLoading(false);
    }
  }, [extraHolidays, today]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setShowForm(true);
  };

  const openEdit = (trade, e) => {
    e.stopPropagation();
    setEditing(trade.code);
    setForm({ code: trade.code, short: trade.short, level: trade.level, name: trade.name });
    setFormError('');
    setShowForm(true);
  };

  const submitForm = async () => {
    if (!form.code.trim() || !form.short.trim() || !form.name.trim()) {
      setFormError('Code, short name and full name are required.');
      return;
    }
    try {
      if (editing) {
        await tradeService.updateTrade(editing, form);
      } else {
        await tradeService.createTrade(form);
      }
      setShowForm(false);
      load();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const confirmDelete = async () => {
    if (deleteTarget) {
      await tradeService.deleteTrade(deleteTarget.code);
      setDeleteTarget(null);
      load();
    }
  };

  // Teachers only see trades assigned to them.
  const isTeacher = user?.role === 'teacher';
  const myTrades = isTeacher ? user.trades || [] : null;
  const visibleTrades = myTrades ? trades.filter((t) => myTrades.includes(t.code)) : trades;

  if (loading && !trades.length) return <Loader label="Loading trades…" />;

  return (
    <div>
      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1>Trades</h1>
          <p>
            {visibleTrades.length} trades · attendance for {today}
            {isTeacher &&
              (myTrades.length
                ? ` · Showing your trades: ${myTrades.join(', ')}`
                : ' · No trades assigned to you yet — contact the office')}
          </p>
        </div>
        {canCreate && (
          <Button variant="primary" onClick={openCreate}>
            <Plus size={15} /> Add trade
          </Button>
        )}
      </div>

      {isTeacher && !visibleTrades.length && !loading ? (
        <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--muted)' }}>
          No trades are assigned to you yet. Please contact the office.
        </div>
      ) : null}
      <div className="grid-trades">
        {visibleTrades.map((t) => {
          const Icon = ICONS[t.short] || Wrench;
          const s = stats[t.code];
          return (
            <div
              key={t.code}
              className="card trade-card"
              role="button"
              tabIndex={0}
              aria-label={`Open ${t.code} trade`}
              onClick={() => navigate(`/trades/${t.code}`)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') navigate(`/trades/${t.code}`);
              }}
            >
              <span className="t-arr">
                <ArrowUpRight size={18} />
              </span>
              <div className="t-icon">
                <Icon size={22} />
              </div>
              <div className="t-code">
                {t.short} – {t.level}
              </div>
              <div className="t-name">{t.name}</div>
              <div className="t-meta">
                <span style={{ color: 'var(--muted)', fontSize: 13 }}>
                  {s?.total ?? 24} students
                </span>
                <span className="pill pill-present">{s?.percent ?? 0}%</span>
              </div>
              {(canEdit || canDelete) && (
                <div style={{ display: 'flex', gap: 6, marginTop: 12 }} onClick={(e) => e.stopPropagation()}>
                  {canEdit && (
                    <button type="button" className="btn btn-sm" aria-label={`Edit ${t.code}`} onClick={(e) => openEdit(t, e)}>
                      <Pencil size={13} /> Edit
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      aria-label={`Delete ${t.code}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(t);
                      }}
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <Modal
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editing ? 'Edit trade' : 'Add trade'}
        footer={
          <>
            <Button onClick={() => setShowForm(false)}>Cancel</Button>
            <Button variant="primary" onClick={submitForm}>
              {editing ? 'Save changes' : 'Add trade'}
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
          label="Trade code (e.g. RACS)"
          name="code"
          value={form.code}
          disabled={!!editing}
          onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
          placeholder="RACS"
        />
        <div className="form-row">
          <Input label="Short name" name="short" value={form.short} onChange={(e) => setForm({ ...form, short: e.target.value })} placeholder="RAC" />
          <Select label="Level" name="level" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
            <option value="SR">SR</option>
            <option value="JR">JR</option>
          </Select>
        </div>
        <Input label="Full name" name="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Senior Refrigeration & Air Conditioning" />
        <p style={{ color: 'var(--muted)', fontSize: 12.5, margin: 0 }}>
          Note: deleting a trade does not remove its students. The trade will simply disappear from this list.
        </p>
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete trade"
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
          Delete trade <strong>{deleteTarget?.code}</strong> ({deleteTarget?.name})?
        </p>
      </Modal>
    </div>
  );
};
