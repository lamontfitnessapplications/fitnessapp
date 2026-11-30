// Swatches + "OR TYPE A COLOUR CODE" + USE. Used by STUDIO LOOK, the master's own colour and the starting colour.
// Sam, 30 Nov: no preview square beside the code (the white ring round the chosen swatch already shows it), and USE is
// the same size as ENTER. `ids` keeps each screen's own test names: { swatch, input, action }.
import { useEffect, useState } from 'react';
import { SWATCHES, cleanHex } from '../lib/theme.js';

export default function ColourPick({ value, busy, onPick, ids, placeholder = '#9C7A3C' }) {
  const [typed, setTyped] = useState(value || '');
  useEffect(() => { setTyped(value || ''); }, [value]);
  return (
    <>
      <div className="swatches">
        {SWATCHES.map((c) => (
          <button key={c} type="button" className={'swatch' + (c === cleanHex(value) ? ' on' : '')} style={{ background: c }} disabled={!!busy}
            onClick={() => onPick(c)} aria-label={'Colour ' + c} {...{ [ids.swatch]: c }} />
        ))}
      </div>
      <div className="hex-row">
        <label className="field"><span>OR TYPE A COLOUR CODE</span>
          <input value={typed} placeholder={placeholder} maxLength={7} onChange={(e) => setTyped(e.target.value)} data-input={ids.input} /></label>
        <button type="button" className="btn btn-fixed" disabled={!!busy} onClick={() => onPick(typed)} data-action={ids.action}>USE</button>
      </div>
    </>
  );
}
