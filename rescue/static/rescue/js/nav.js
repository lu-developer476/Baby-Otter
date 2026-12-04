(() => {
  const $ = (selector) => document.querySelector(selector);
  const modals = [...document.querySelectorAll('.nav-modal')];
  
  function enableGuideTouchScroll(element){
    let lastY=0,lastTime=0,velocity=0,dragging=false,frame=0;
    const stopMomentum=()=>{if(frame)cancelAnimationFrame(frame);frame=0;velocity=0;};
    const momentum=()=>{
      element.scrollTop+=velocity*16;
      velocity*=.94;
      const max=element.scrollHeight-element.clientHeight;
      if(Math.abs(velocity)>.15&&element.scrollTop>0&&element.scrollTop<max){frame=requestAnimationFrame(momentum);}
      else{frame=0;velocity=0;}
    };
    element.addEventListener('touchstart',event=>{
      if(event.touches.length!==1||element.scrollHeight<=element.clientHeight+1){dragging=false;return;}
      stopMomentum();
      lastY=event.touches[0].clientY;
      lastTime=performance.now();
      dragging=true;
    },{passive:true});
    element.addEventListener('touchmove',event=>{
      if(!dragging||event.touches.length!==1)return;
      const now=performance.now(),y=event.touches[0].clientY,delta=lastY-y,elapsed=Math.max(1,now-lastTime);
      element.scrollTop+=delta;
      velocity=delta/elapsed;
      lastY=y;
      lastTime=now;
      if(event.cancelable)event.preventDefault();
    },{passive:false});
    const finish=()=>{
      if(!dragging)return;
      dragging=false;
      if(Math.abs(velocity)>.08)frame=requestAnimationFrame(momentum);
      else velocity=0;
    };
    element.addEventListener('touchend',finish,{passive:true});
    element.addEventListener('touchcancel',()=>{dragging=false;stopMomentum();},{passive:true});
  }
  
  document.querySelectorAll('.guide-dialog').forEach(enableGuideTouchScroll);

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
