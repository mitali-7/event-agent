export const STATUS = {
  pending_cmo: ['Awaiting CMO', 'amber'],
  rejected_by_cmo: ['Rejected by CMO', 'red'],
  pending_ceo: ['Awaiting CEO', 'blue'],
  rejected_by_ceo: ['Rejected by CEO', 'red'],
  approved: ['Approved', 'green'],
  completed: ['Completed', 'grey'],
};
export const Badge = ({ status, text, tone }) => {
  const [t, c] = STATUS[status] || [text, tone || 'grey'];
  return <span className={`badge ${c}`}>{t}</span>;
};
export const Card = ({ title, right, children }) => (
  <section className="card">
    {(title || right) && (
      <header>
        <h3>{title}</h3>
        {right}
      </header>
    )}
    {children}
  </section>
);
export const Field = ({ label, children }) => (
  <label className="field">
    <span>{label}</span>
    {children}
  </label>
);
export const Alert = ({ children, tone = 'red' }) => (children ? <div className={`alert ${tone}`}>{children}</div> : null);
export const fmt = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
