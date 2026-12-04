/* heroone.art Inner Circle invitation
   Quiet, state-aware private invitation card.
   - lives inside #hx-persist so it survives page changes without resetting
   - counts 20 seconds of active visible time before arriving in a calm pause
   - never interrupts active scrolling, typing, menus, the deck, or booking
   - softens while scrolling, stays silent once joined or dismissed */
(function () {
  'use strict';
  if (window.__heroCircle) return;

  var DELAY_MS = 20000;
  var DISMISS_DAYS = 14;
  var QUIET_HOURS = 24;
  var SCROLL_SETTLE_MS = 900;
  var MAX_SCROLL_WAIT_MS = 4000;
  var IDLE_RETIRE_MS = 38000;
  var IDLE_SCROLL_PX = 900;

  var KEY_JOINED = 'hx_circle_joined';
  var KEY_UNTIL = 'hx_circle_until';
  var KEY_SEEN_SESSION = 'hx_circle_session';
  var KEY_ELAPSED = 'hx_circle_elapsed';

  var API = ((window.HERO_MUSIC || {}).api || '/api').replace(/\/$/, '');
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function lget(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lset(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
  function sget(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function sset(k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} }

  function isExcludedPath() {
    return /^\/studio(\/|$)/.test(location.pathname);
  }

  function isBlockedByHistory() {
    if (lget(KEY_JOINED) === '1') return true;
    var until = parseInt(lget(KEY_UNTIL) || '0', 10);
    if (until && Date.now() < until) return true;
    if (sget(KEY_SEEN_SESSION) === 'done') return true;
    return false;
  }

  function hasBlockingOverlay() {
    var html = document.documentElement;
    if (html.classList.contains('hx-deck-open') || html.classList.contains('bk-open')) return true;
    var hdr = document.querySelector('.site-header.is-open');
    if (hdr) return true;
    var dlg = document.querySelector('dialog[open]');
    if (dlg) return true;
    return false;
  }

  function isUserTypingElsewhere() {
    var a = document.activeElement;
    if (!a || (root && root.contains(a))) return false;
    return a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable;
  }

  var root, card, form, input, submitBtn, msgEl, bodyEl;
  var visible = false;
  var retired = false;
  var engaged = false;
  var hovered = false;
  var focused = false;
  var scrollYieldTimer = null;
  var lastScrollAt = 0;
  var scrollDistanceWhileShown = 0;
  var lastScrollY = window.scrollY || 0;
  var shownAt = 0;
  var readyAt = 0;
  var elapsed = Math.max(0, parseInt(sget(KEY_ELAPSED) || '0', 10) || 0);
  var lastTick = Date.now();
  var tickInterval = null;
  var observer = null;

  function build() {
    if (root) return;
    var host = document.getElementById('hx-persist') || document.body;
    root = document.createElement('aside');
    root.id = 'hx-circle';
    root.setAttribute('aria-label', 'Hero One Inner Circle');
    root.innerHTML =
      '<div class="ic-card" role="region" aria-labelledby="ic-heading">' +
        '<div class="ic-top">' +
          '<span class="ic-eyebrow">' +
            '<svg class="ic-seal" viewBox="0 0 20 20" fill="none" aria-hidden="true">' +
              '<circle cx="10" cy="10" r="8.5" stroke="currentColor" stroke-width="1"/>' +
              '<circle cx="10" cy="10" r="4.2" stroke="currentColor" stroke-width=".9" stroke-opacity=".75"/>' +
              '<circle cx="10" cy="10" r="1.3" fill="currentColor"/>' +
            '</svg>' +
            'Inner Circle' +
          '</span>' +
          '<button class="ic-close" type="button" aria-label="Close">' +
            '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">' +
              '<path d="M4 4l8 8M12 4l-8 8"/>' +
            '</svg>' +
          '</button>' +
        '</div>' +
        '<div class="ic-body">' +
          '<p class="ic-copy" id="ic-heading">Join Hero One’s inner circle to receive latest updates.</p>' +
          '<form class="ic-form" novalidate autocomplete="on">' +
            '<div class="ic-field">' +
              '<input class="ic-input" type="email" name="email" autocomplete="email" inputmode="email" placeholder="Email address" aria-label="Email address" required>' +
              '<input class="ic-hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
              '<button class="ic-submit" type="submit" aria-label="Join inner circle">' +
                '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                  '<path d="M3 8h10M9 4l4 4-4 4"/>' +
                '</svg>' +
              '</button>' +
            '</div>' +
            '<p class="ic-msg" role="status" aria-live="polite"></p>' +
          '</form>' +
        '</div>' +
      '</div>';

    host.appendChild(root);
    card = root.querySelector('.ic-card');
    bodyEl = root.querySelector('.ic-body');
    form = root.querySelector('.ic-form');
    input = root.querySelector('.ic-input');
    submitBtn = root.querySelector('.ic-submit');
    msgEl = root.querySelector('.ic-msg');

    root.querySelector('.ic-close').addEventListener('click', function () {
      dismiss(DISMISS_DAYS * 86400000);
    });

    form.addEventListener('submit', onSubmit);

    card.addEventListener('pointerenter', function () {
      hovered = true;
      engaged = true;
      root.classList.remove('is-yielding');
    });
    card.addEventListener('pointerleave', function () {
      hovered = false;
    });
    card.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = card.getBoundingClientRect();
      if (!r.width || !r.height) return;
      root.style.setProperty('--ic-mx', (((e.clientX - r.left) / r.width) * 100).toFixed(1) + '%');
      root.style.setProperty('--ic-my', (((e.clientY - r.top) / r.height) * 100).toFixed(1) + '%');
    });

    card.addEventListener('focusin', function () {
      focused = true;
      engaged = true;
      root.classList.remove('is-yielding');
    });
    card.addEventListener('focusout', function () {
      setTimeout(function () {
        focused = !!(root && root.contains(document.activeElement));
      }, 0);
    });

    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && visible) {
        e.stopPropagation();
        dismiss(DISMISS_DAYS * 86400000);
      }
    });
  }

  function show(force) {
    if (!force && (visible || retired || isExcludedPath() || isBlockedByHistory())) return;
    if (!force && (hasBlockingOverlay() || isUserTypingElsewhere())) return;
    build();
    visible = true;
    retired = false;
    shownAt = Date.now();
    scrollDistanceWhileShown = 0;
    lastScrollY = window.scrollY || 0;
    root.classList.remove('is-suppressed', 'is-yielding');
    requestAnimationFrame(function () {
      if (root) root.classList.add('is-visible');
    });
    syncOverlayState();
  }

  function hideQuietly() {
    if (!root || !visible) return;
    visible = false;
    retired = true;
    root.classList.remove('is-visible', 'is-yielding');
    sset(KEY_SEEN_SESSION, 'done');
    var existing = parseInt(lget(KEY_UNTIL) || '0', 10);
    var nextUntil = Date.now() + QUIET_HOURS * 3600000;
    if (nextUntil > existing) lset(KEY_UNTIL, String(nextUntil));
  }

  function dismiss(cooldownMs) {
    if (root) root.classList.remove('is-visible', 'is-yielding');
    visible = false;
    retired = true;
    sset(KEY_SEEN_SESSION, 'done');
    if (cooldownMs) lset(KEY_UNTIL, String(Date.now() + cooldownMs));
  }

  function setMsg(text, isErr, isHtml) {
    if (!msgEl) return;
    msgEl.classList.toggle('is-err', !!isErr);
    if (isHtml) msgEl.innerHTML = text;
    else msgEl.textContent = text || '';
  }

  function onSubmit(e) {
    e.preventDefault();
    if (!input || !submitBtn) return;
    var hp = root.querySelector('.ic-hp');
    if (hp && hp.value) { finishJoined(); return; }

    var email = String(input.value || '').trim();
    if (!email || !EMAIL_RE.test(email)) {
      setMsg('Enter a valid email address.', true);
      input.focus();
      return;
    }

    engaged = true;
    submitBtn.disabled = true;
    setMsg('Saving...');

    var payload = {
      email: email,
      page: location.pathname,
      referrer: sget('hx_ref') || document.referrer || '',
      utm_source: sget('hx_utm_source') || '',
      utm_medium: sget('hx_utm_medium') || '',
      utm_campaign: sget('hx_utm_campaign') || '',
    };

    fetch(API + '/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload),
    }).then(function (r) {
      if (!r.ok) throw new Error(String(r.status));
      return r;
    }).then(function () {
      finishJoined();
    }).catch(function () {
      submitBtn.disabled = false;
      var mail = 'mailto:mraltd@yahoo.com?subject=' + encodeURIComponent('Hero One Inner Circle') +
        '&body=' + encodeURIComponent('Please add ' + email + ' to Hero One’s inner circle.');
      setMsg('Could not connect just now. Try again or <a href="' + mail + '">send by email</a>.', true, true);
    });
  }

  function finishJoined() {
    lset(KEY_JOINED, '1');
    sset(KEY_SEEN_SESSION, 'done');
    if (typeof window.gtag === 'function') {
      try { window.gtag('event', 'inner_circle_join', { page_path: location.pathname }); } catch (e) {}
    }
    if (bodyEl) {
      bodyEl.innerHTML =
        '<div class="ic-done" role="status" aria-live="polite">' +
          '<span class="ic-done__mark" aria-hidden="true">' +
            '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
              '<path d="M3.5 8.5l3 3 6-7"/>' +
            '</svg>' +
          '</span>' +
          '<p class="ic-done__text">Welcome to Hero One’s inner circle.</p>' +
        '</div>';
    }
    setTimeout(function () {
      if (root) root.classList.remove('is-visible');
      visible = false;
      retired = true;
    }, 3600);
  }

  function syncOverlayState() {
    if (!root || !visible) return;
    var blocked = hasBlockingOverlay() || isExcludedPath();
    root.classList.toggle('is-suppressed', blocked);
  }

  function onScroll() {
    var now = Date.now();
    var y = window.scrollY || 0;
    var dy = Math.abs(y - lastScrollY);
    lastScrollY = y;
    lastScrollAt = now;

    if (visible && !hovered && !focused && !engaged) {
      scrollDistanceWhileShown += dy;
      if (dy > 4 && root) {
        root.classList.add('is-yielding');
        clearTimeout(scrollYieldTimer);
        scrollYieldTimer = setTimeout(function () {
          if (root) root.classList.remove('is-yielding');
        }, 720);
      }
    }
  }

  function tick() {
    var now = Date.now();
    var dt = Math.min(2000, Math.max(0, now - lastTick));
    lastTick = now;

    if (document.visibilityState !== 'visible') return;

    if (visible) {
      syncOverlayState();
      if (!engaged && !hovered && !focused) {
        var openFor = now - shownAt;
        if (openFor >= IDLE_RETIRE_MS && scrollDistanceWhileShown >= IDLE_SCROLL_PX) {
          hideQuietly();
        }
      }
      return;
    }

    if (retired || isExcludedPath() || isBlockedByHistory()) return;

    if (!hasBlockingOverlay()) {
      elapsed += dt;
      sset(KEY_ELAPSED, String(Math.round(elapsed)));
    }

    if (elapsed >= DELAY_MS) {
      if (!readyAt) readyAt = now;
      var scrollSettled = (now - lastScrollAt) >= SCROLL_SETTLE_MS;
      var waitedLongEnough = (now - readyAt) >= MAX_SCROLL_WAIT_MS;
      if ((scrollSettled || waitedLongEnough) && !hasBlockingOverlay() && !isUserTypingElsewhere()) {
        show(false);
      }
    }
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', function () {
    lastTick = Date.now();
  });
  document.addEventListener('hx:navigated', function () {
    lastScrollY = window.scrollY || 0;
    syncOverlayState();
  });

  observer = new MutationObserver(syncOverlayState);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  document.addEventListener('click', function (e) {
    setTimeout(syncOverlayState, 30);
    var trigger = e.target.closest && e.target.closest('[data-inner-circle]');
    if (!trigger) return;
    e.preventDefault();
    show(true);
    if (input) setTimeout(function () { input.focus(); }, 250);
  });

  tickInterval = setInterval(tick, 500);

  if (/^#inner-circle$/.test(location.hash)) {
    setTimeout(function () { show(true); }, 350);
  }

  window.__heroCircle = {
    open: function () { show(true); },
    close: function () { dismiss(0); },
    reset: function () {
      lset(KEY_JOINED, null);
      lset(KEY_UNTIL, null);
      sset(KEY_SEEN_SESSION, null);
      sset(KEY_ELAPSED, '0');
      elapsed = 0;
      readyAt = 0;
      retired = false;
      engaged = false;
    },
  };
})();
