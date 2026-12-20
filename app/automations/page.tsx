import { AUTOMATIONS } from '@/lib/automations';

export default function AutomationsPage() {
  return (
    <>
      <h1>Automations</h1>
      <p className="sub">Every automation only creates drafts for human review. None can publish.</p>

      <div className="grid two">
        {AUTOMATIONS.map((a) => (
          <div key={a.id} className="card stack">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b>{a.name}</b>
              <span className={`badge ${a.enabled ? 'ok' : ''}`}>{a.enabled ? 'On' : 'Off'}</span>
            </div>
            <p className="muted">{a.description}</p>
            <span className="badge accent">Creates drafts only</span>
          </div>
        ))}
      </div>

      <div className="notice" style={{ marginTop: 16 }}>
        Background scheduling is not running in Phase 1. These switches are placeholders.
      </div>
    </>
  );
}
