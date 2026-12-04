export default function MaintenanceNotice({ title, text, note, manager = false }) {
  return (
    <div className="adm-maint" role="status">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4" /><path d="M12 17h.01" /></svg>
      <div>
        <b>{title}</b>
        <p>{text}</p>
        {note && <p className="n">{note}</p>}
        {manager && <p className="n">Te managerként továbbra is használhatod a panelt.</p>}
      </div>
    </div>
  );
}
