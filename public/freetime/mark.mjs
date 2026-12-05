/* FINITE — the one seam between the screens and the living Allotment.

   Every screen draws the mark through mountMark(el, data), so the drawing
   can change in one place. It mounts (or updates) a <finite-allotment>
   (public/allotment/allotment.mjs) inside `el`.

   data: { free, parts, intention?, detail?, finished?, label?, reduced?,
           committed?, still? }
   - parts and free set what is drawn; changing them animates (ease-out,
     at least 600 ms; reduced motion jumps).
   - intention is where a fresh mark starts from, so the first sight of a
     week moves from what was intended to what was lived. After that first
     draw it is cleared, so re-attaching the same mark (a re-render) never
     replays it; replayMark() is the only way to see it move again. */

import '../allotment/allotment.mjs';

export function mountMark(el, data = {}) {
  if (!el) return null;
  let m = el.querySelector('finite-allotment');
  const fresh = !m;
  if (fresh) m = el.ownerDocument.createElement('finite-allotment');
  if (data.reduced) m.setAttribute('motion', 'reduced'); else m.removeAttribute('motion');
  if (data.detail) m.setAttribute('detail', ''); else m.removeAttribute('detail');
  if (data.still) m.setAttribute('still', ''); else m.removeAttribute('still');
  if (data.label) m.setAttribute('label', data.label); else m.removeAttribute('label');
  if (data.committed != null) m.committed = data.committed;
  if (fresh) {
    m.intention = data.intention || null;
    m.free = data.free || 0;
    m.parts = data.parts || null;
    m.finished = data.finished || null;
    el.append(m);
    m.intention = null;
  } else {
    m.free = data.free || 0;
    m.parts = data.parts || null;
    m.finished = data.finished || null;
  }
  return m;
}

/* Replays a mounted mark from `from` (an intention) to what it shows now. */
export function replayMark(el, from) {
  const m = el && el.querySelector('finite-allotment');
  if (!m || typeof m.replay !== 'function') return;
  m.intention = from || null;
  m.replay();
  m.intention = null;
}
