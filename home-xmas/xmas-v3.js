/*! ttxmas v3 — DISABLED Dec 26, 2026 at Coty's request (Christmas theme removed).
   Clean no-op: the Home code block still loads this file, so it stays present and
   error-free but renders nothing (no Merry Toastmas strip, lights, snow, sleigh or hats).
   Also clears any leftover ttxmas nodes/classes if they exist. Original kept in git history.
*/
(function (W, D) {
  'use strict';
  if (W.ttXmasRun) return;
  W.ttXmasRun = 1;
  try {
    var nodes = D.querySelectorAll('#ttxmas-root,#ttxmas-snow,#ttxmas-sleigh,.ttxmas-hat');
    for (var i = 0; i < nodes.length; i++) { if (nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i]); }
    var st = D.getElementById('ttxmas-css');
    if (st && st.parentNode) st.parentNode.removeChild(st);
    if (D.documentElement) D.documentElement.classList.remove('ttxmas-on');
    if (D.body) D.body.classList.remove('ttxmas-on');
  } catch (e) {}
})(window, document);
