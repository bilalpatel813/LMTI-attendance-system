const PILL_CLASS = {
  Present: 'pill-present',
  Absent: 'pill-absent',
  Leave: 'pill-leave',
  Holiday: 'pill-holiday',
  Weekend: 'pill-holiday',
  Pending: 'pill-pending',
  Approved: 'pill-approved',
  Rejected: 'pill-rejected'
};

export const StatusPill = ({ status }) => {
  const cls = PILL_CLASS[status] || 'pill-holiday';
  return <span className={`pill ${cls}`}>{status}</span>;
};

export const RolePill = ({ role }) => (
  <span className="pill pill-role" style={{ textTransform: 'capitalize' }}>
    {role}
  </span>
);
