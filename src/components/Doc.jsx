// A legal document to READ (it opens and closes) with its tick underneath. The version agreed to is sent with the form.
import { useState } from 'react';

export default function Doc({ doc, checked, onCheck, label, attr }) {
  const [open, setOpen] = useState(false);
  if (!doc) return <p className="form-msg">This document isn’t ready yet. Please try again later.</p>;
  return (
    <div className="doc" data-doc={attr}>
      <div className="doc-head">
        <span className="doc-title"><span>{doc.title}</span><span className="doc-version">Version {doc.version}</span></span>
        <button type="button" className="doc-read" onClick={() => setOpen(!open)} aria-expanded={open} data-action={'read-' + attr}>{open ? 'CLOSE' : 'READ'}</button>
      </div>
      {open && <div className="doc-body" data-doc-body={attr}>{String(doc.body).split('\n').map((p, i) => (p.trim() ? <p key={i}>{p}</p> : null))}</div>}
      <label className="tick"><input type="checkbox" checked={!!checked} onChange={(e) => onCheck(e.target.checked)} data-tick={attr} />
        <span>{label || 'I have read and agree to the ' + doc.title + '.'}</span></label>
    </div>
  );
}
