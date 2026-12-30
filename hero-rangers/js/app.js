(function (HR) {
  'use strict';

  const { $ } = HR;

  function safeRun(fn) {
    try {
      fn();
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[HeroRangers init error]', err);
      }
    }
  }

  function boot() {
    safeRun(() => HR.fx && HR.fx.fxResize());
    safeRun(() => HR.initSoundBtns && HR.initSoundBtns());
    safeRun(() => HR.ui && HR.ui.initMainDeco());
    safeRun(() => HR.ui && HR.ui.initUIEvents());
    safeRun(() => HR.run && HR.run.initRunEvents());
    safeRun(() => HR.quiz && HR.quiz.initQuizEvents());
    safeRun(() => HR.sync && HR.sync.initSyncUI());

    // Render Title Start Screen first, prepare main UI in background
    safeRun(() => HR.ui && HR.ui.initTitleScreen());
    safeRun(() => HR.ui && HR.ui.renderMain());

    // Priority-preload only active character & UI cards, trickle-load rest on idle
    setTimeout(() => {
      safeRun(() => {
        if (HR.art && HR.art.preloadPriority) {
          HR.art.preloadPriority(HR.P.d.hero, HR.P.d.skin);
        }
      });
    }, 150);

    // Background GitHub pull after initial paint
    setTimeout(() => {
      if (HR.sync && HR.sync.pull) {
        Promise.resolve(HR.sync.pull(false)).catch(() => {});
      }
    }, 50);

    let rsT = 0;
    window.addEventListener('resize', () => {
      clearTimeout(rsT);
      rsT = setTimeout(() => {
        if (HR.fx) HR.fx.fxResize();
        if (HR.run && HR.run.isActive() && $('#run') && $('#run').classList.contains('active')) {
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
