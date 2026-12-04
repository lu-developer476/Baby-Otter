(() => {
  const $ = (selector) => document.querySelector(selector);
  const modals = [...document.querySelectorAll('.nav-modal')];
  const openModal = (modal) => {
    if (!modal) return;
    modals.forEach((item) => {
      const open = item === modal;
      item.classList.toggle('show', open);
      item.setAttribute('aria-hidden', String(!open));
    });
    if (modal.id === 'ranking-modal') {
      const bestScore = $('#stat-best');
      if (bestScore) bestScore.textContent = Number(localStorage.getItem('otter-rescue-high-score') || 0).toLocaleString('es-AR');
    }
    if (modal.id === 'sound-modal') syncSoundSettings();
  };
  const closeModal = (modal) => {
    if (!modal) return;
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
  };
  const syncSoundSettings = () => {
    const gameToggle = $('#sound-toggle');
    const gameVolume = $('#sound-volume');
    const enabled = gameToggle?.getAttribute('aria-pressed') !== 'false';
    const toggle = $('#nav-sound-enabled');
    const volume = $('#nav-sound-volume');
    const output = $('#nav-sound-output');
    if (toggle) toggle.checked = enabled;
    if (volume && gameVolume) volume.value = gameVolume.value;
    if (output && volume) output.textContent = `${volume.value}%`;
  };

  document.querySelectorAll('[data-nav-modal]').forEach((trigger) => {
    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      openModal($('#' + trigger.dataset.navModal));
    });
  });
  document.querySelectorAll('[data-close-nav-modal]').forEach((trigger) => {
    trigger.addEventListener('click', () => closeModal(trigger.closest('.nav-modal')));
  });
  modals.forEach((modal) => {
    modal.addEventListener('click', (event) => {
      if (event.target === modal) closeModal(modal);
    });
  });
  document.querySelectorAll('[data-open-modal]').forEach((trigger) => {
    trigger.addEventListener('click', () => modals.forEach(closeModal));
  });

  $('#nav-sound-enabled')?.addEventListener('change', (event) => {
    const gameToggle = $('#sound-toggle');
    const current = gameToggle?.getAttribute('aria-pressed') !== 'false';
    if (event.target.checked !== current) gameToggle?.click();
  });
  $('#nav-sound-volume')?.addEventListener('input', (event) => {
    const gameVolume = $('#sound-volume');
    if (!gameVolume) return;
    gameVolume.value = event.target.value;
    gameVolume.dispatchEvent(new Event('input', { bubbles: true }));
    $('#nav-sound-output').textContent = `${event.target.value}%`;
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') modals.forEach(closeModal);
  });
})();