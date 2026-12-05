/* The public brief is an experiment in its own right: no app boot or storage. */
(function () {
  'use strict';
  if (!customElements.get('finite-comparison')) return;
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = [...document.querySelectorAll('.experiment-panel')];
  if (!tabs.length || panels.some(panel => !panel.querySelector('finite-comparison')?.shadowRoot)) return;
  function activate(index, focus = false) {
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
      const scene = panels[i].querySelector('finite-comparison');
      scene.stop();
      if (i === index) scene.schedule();
    });
    if (focus) tabs[index].focus();
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(index));
    tab.addEventListener('keydown', event => {
      const targets = {ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1};
      if (!(event.key in targets)) return;
      event.preventDefault();
      activate(targets[event.key], true);
    });
  });
  document.querySelector('.experiment-tabs').hidden = false;
  document.querySelector('.height-control').hidden = false;
  document.getElementById('preview-fallback').hidden = true;
  activate(0);

  const input = document.getElementById('preview-height');
  const hint = document.getElementById('height-hint');
  const size = document.querySelector('finite-comparison[mode="scale"]');
  input.addEventListener('input', () => {
    size.stop();
    const valid = input.validity.valid && Number(input.value) > 0;
    if (valid) size.setAttribute('human-height', Number(input.value) / 100);
    else size.removeAttribute('human-height');
    const invalid = input.validity.badInput || (input.value !== '' && !valid);
    input.setAttribute('aria-invalid', String(invalid));
    hint.textContent = invalid ? 'Enter 30–300 cm. Using the 170 cm reference for now.' : valid ? 'Using your height for this visit. Nothing is saved.' : 'Using a 170 cm reference. Nothing is saved.';
  });
})();
