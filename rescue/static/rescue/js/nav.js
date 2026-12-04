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
      if (bestScore) {
        bestScore.textContent = Number(
          localStorage.getItem('otter-rescue-high-score') || 255
        ).toLocaleString('es-AR');
      }
    }
  };

  const closeModal = (modal) => {
    if (!modal) return;
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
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

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') modals.forEach(closeModal);
  });
})();
