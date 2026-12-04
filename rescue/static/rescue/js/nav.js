(() => {
  const $ = (selector) => document.querySelector(selector);
  const modals = [...document.querySelectorAll('.modal')];
  


  const openModal = (modal) => {
    if (!modal) return;
    modals.forEach((item) => {
      const open = item === modal;
      item.classList.toggle('show', open);
      item.setAttribute('aria-hidden', String(!open));
    });

    const dialog = modal.querySelector('.dialog');
    if (dialog) requestAnimationFrame(() => { dialog.scrollTop = 0; });

    if (modal.id === 'ranking-modal') {
      let stats = { trash: 0, shells: 0 };
      try { stats = { ...stats, ...JSON.parse(localStorage.getItem('otter-rescue-stats') || '{}') }; } catch {}
      const bestScore = $('#stat-best');
      const trash = $('#stat-trash');
      const shells = $('#stat-shells');
      if (bestScore) bestScore.textContent = Number(localStorage.getItem('otter-rescue-high-score') || 0).toLocaleString('es-AR');
      if (trash) trash.textContent = Number(stats.trash || 0).toLocaleString('es-AR');
      if (shells) shells.textContent = Number(stats.shells || 0).toLocaleString('es-AR');
    }
  };

  const closeModal = (modal) => {
    if (!modal) return;
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
  };

  document.querySelectorAll('[data-nav-modal]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      openModal($('#' + trigger.dataset.navModal));
      if (trigger.dataset.navModal === 'guide-modal') {
        requestAnimationFrame(() => window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: 'smooth'
        }));
      }
    });
  });

  document.querySelectorAll('.modal .close').forEach((trigger) => {
    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      closeModal(trigger.closest('.modal'));
    });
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
