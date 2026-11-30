// The signature pad (like TCP's): white ink on a dark pad, finger or mouse. Gives back a PNG (data URL), or '' when
// cleared. The signed PDF draws it on a dark box, then the drawn signature is deleted from the app.
import { useEffect, useRef } from 'react';

export default function Signature({ onChange, attr = 'signature' }) {
  const ref = useRef(null);
  const drawing = useRef(false), drew = useRef(false), last = useRef(null);

  useEffect(() => {
    const c = ref.current, ratio = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const w = c.clientWidth, h = c.clientHeight;
    c.width = Math.round(w * ratio); c.height = Math.round(h * ratio);
    const x = c.getContext('2d'); x.scale(ratio, ratio);
    x.strokeStyle = '#FFFFFF'; x.lineWidth = 2.6; x.lineCap = 'round'; x.lineJoin = 'round';
  }, []);

  const pos = (e) => { const r = ref.current.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function down(e) { e.preventDefault(); ref.current.setPointerCapture && ref.current.setPointerCapture(e.pointerId); drawing.current = true; last.current = pos(e); }
  function move(e) {
    if (!drawing.current) return;
    e.preventDefault();
    const p = pos(e), x = ref.current.getContext('2d');
    x.beginPath(); x.moveTo(last.current.x, last.current.y); x.lineTo(p.x, p.y); x.stroke();
    last.current = p; drew.current = true;
  }
  function up() {
    if (!drawing.current) return;
    drawing.current = false;
    if (drew.current) onChange(ref.current.toDataURL('image/png'));
  }
  function clear() {
    const c = ref.current; c.getContext('2d').clearRect(0, 0, c.width, c.height);
    drew.current = false; onChange('');
  }
  return (
    <div className="sig">
      <canvas ref={ref} className="sig-pad" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} data-input={attr} />
      <div className="sig-row"><span className="muted small">Sign with your finger or mouse</span>
        <button type="button" className="btn btn-ghost btn-small" onClick={clear} data-action="clear-signature">CLEAR</button></div>
    </div>
  );
}
