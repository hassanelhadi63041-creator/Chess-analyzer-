(() => {
  const boardEl = document.getElementById('board') || document.querySelector('.chess-board');
  const pgnInput = document.getElementById('pgn') || document.getElementById('pgn-input');
  const btnPaste = document.getElementById('btn-paste-pgn');
  const moveListEl = document.getElementById('moves') || document.getElementById('move-list');
  const sheet = document.getElementById('settings-sheet');
  const backdrop = document.getElementById('settings-backdrop');

  const hideKeyboardAndFocusBoard = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (boardEl) {
    let startX = 0;
    let startY = 0;

    boardEl.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }, { passive: true });

    boardEl.addEventListener('touchend', (e) => {
      if (e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;

      const targetId = dx < 0 ? 'next' : 'prev';
      document.getElementById(targetId)?.click();
    }, { passive: true });
  }

  btnPaste?.addEventListener('click', async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text || !pgnInput) return;
      pgnInput.value = text;
      pgnInput.dispatchEvent(new Event('input', { bubbles: true }));
      hideKeyboardAndFocusBoard();
      document.getElementById('quick')?.click();
    } catch {
      pgnInput?.focus();
    }
  });

  ['quick', 'deep'].forEach((id) => {
    document.getElementById(id)?.addEventListener('click', hideKeyboardAndFocusBoard);
  });

  if (moveListEl) {
    const observer = new MutationObserver(() => {
      const active = moveListEl.querySelector('.on, .active');
      active?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
    observer.observe(moveListEl, { subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  const setSheetOpen = (open) => {
    sheet?.classList.toggle('hidden', !open);
    backdrop?.classList.toggle('hidden', !open);
    sheet?.setAttribute('aria-hidden', String(!open));
  };

  document.getElementById('btn-settings')?.addEventListener('click', () => setSheetOpen(true));
  document.getElementById('btn-close-sheet')?.addEventListener('click', () => setSheetOpen(false));
  backdrop?.addEventListener('click', () => setSheetOpen(false));
})();
