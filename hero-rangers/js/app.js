(function (HR) {
  'use strict';

  const { $ } = HR;

  function boot() {
    HR.fx.fxResize();
    HR.initSoundBtns();
    HR.ui.initMainDeco();
    HR.ui.initUIEvents();
    HR.run.initRunEvents();
    HR.quiz.initQuizEvents();
    HR.sync.initSyncUI();

    HR.ui.renderMain();
    HR.ui.openNameModal();
    HR.sync.pull(false);

    let rsT = 0;
    window.addEventListener('resize', () => {
      clearTimeout(rsT);
      rsT = setTimeout(() => {
        HR.fx.fxResize();
        if (HR.run.isActive() && $('#run').classList.contains('active')) {
          HR.run.resize();
        }
      }, 80);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.HR = window.HR || {});
