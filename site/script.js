/**
 * Consent Passport for Creators, landing page behaviour.
 *
 * Five pieces, no dependencies:
 *   1. header      sticky border that appears once the page has moved
 *   2. theme       light/dark toggle, remembered, no flash on load
 *   3. reveals     one-shot scroll-triggered entrance per section
 *   4. heroBits    renders the hero's bitstring sample once, statically
 *   5. flow        the revocation illustration, driven by a button press
 *
 * Animation rule borrowed from the product's own companion (architecture/
 * companion.md): motion means an event happened. Nothing here loops, idles,
 * or runs on a timer with no user behind it.
 */

(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ----------------------------------------------------------------- theme */

  /**
   * The inline head script already applied a stored 'light' choice before
   * paint, so there is nothing to do here except handle the click: flip the
   * attribute, persist it, and update the button's own accessible state.
   */
  function initTheme() {
    var toggle = document.getElementById('theme-toggle');
    if (!toggle) return;
    var root = document.documentElement;

    function isLight() {
      return root.getAttribute('data-theme') === 'light';
    }

    function reflect() {
      var light = isLight();
      toggle.setAttribute('aria-pressed', String(light));
      toggle.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
    }

    toggle.addEventListener('click', function () {
      if (isLight()) {
        root.removeAttribute('data-theme');
        localStorage.setItem('theme', 'dark');
      } else {
        root.setAttribute('data-theme', 'light');
        localStorage.setItem('theme', 'light');
      }
      reflect();
    });

    reflect();
  }

  /* ---------------------------------------------------------------- header */

  function initHeader() {
    var header = document.getElementById('site-header');
    if (!header) return;
    var ticking = false;

    function apply() {
      ticking = false;
      header.classList.toggle('is-stuck', window.scrollY > 8);
    }

    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(apply);
    }, { passive: true });

    apply();
  }

  /* --------------------------------------------------------------- reveals */

  /**
   * Reveal each marked element once, the first time it enters the viewport.
   * The observer unhooks itself per element, so nothing re-animates on the
   * way back up.
   */
  function initReveals() {
    var items = document.querySelectorAll('[data-reveal]');
    if (!items.length) return;

    if (!('IntersectionObserver' in window) || reduceMotion.matches) {
      for (var i = 0; i < items.length; i++) items[i].classList.add('is-visible');
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });

    for (var j = 0; j < items.length; j++) observer.observe(items[j]);
  }

  /* -------------------------------------------------------------- heroBits */

  /**
   * A static sample of the real status list shape: mostly zero, one bit set.
   * Rendered once and never touched again - it is an illustration of a
   * structure, not a feed, and the panel label says so.
   */
  function initHeroBits() {
    var el = document.getElementById('hero-bits');
    if (!el) return;
    var TOTAL = 96;
    var SET_INDEX = 61;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < TOTAL; i++) {
      var cell = document.createElement('span');
      var set = i === SET_INDEX;
      cell.textContent = set ? '1' : '0';
      if (set) cell.className = 'is-set';
      frag.appendChild(cell);
    }
    el.appendChild(frag);
  }

  /* ------------------------------------------------------------------ flow */

  /**
   * The revocation illustration. One button drives three nodes: the creator
   * revokes, the published bitstring flips at index 7, and the verifier's next
   * check refuses. Sequenced only because the order is the point, and skipped
   * entirely under reduced motion.
   */
  function initFlow() {
    var flow = document.getElementById('flow');
    var btn = document.getElementById('revoke-btn');
    var bitsEl = document.getElementById('bits');
    if (!flow || !btn || !bitsEl) return;

    var passState = document.getElementById('pass-state');
    var bitWord = document.getElementById('bit-word');
    var verdict = document.getElementById('verdict');
    var reason = document.getElementById('verdict-reason');
    var receipt = document.getElementById('receipt');
    var sparks = [document.getElementById('spark-1'), document.getElementById('spark-2')];

    var TOTAL_BITS = 24;
    var TARGET_BIT = 7;
    var bits = [];
    var timers = [];

    for (var i = 0; i < TOTAL_BITS; i++) {
      var b = document.createElement('b');
      b.textContent = '0';
      if (i === TARGET_BIT) b.className = 'target';
      bitsEl.appendChild(b);
      bits.push(b);
    }

    function clearTimers() {
      for (var t = 0; t < timers.length; t++) window.clearTimeout(timers[t]);
      timers = [];
    }

    function after(ms, fn) {
      if (reduceMotion.matches) {
        fn();
        return;
      }
      timers.push(window.setTimeout(fn, ms));
    }

    function fire(spark) {
      if (!spark || reduceMotion.matches) return;
      spark.classList.remove('run');
      /* Force a reflow so the animation can be replayed on a second press. */
      void spark.offsetWidth;
      spark.classList.add('run');
    }

    function setBit(revoked) {
      var cell = bits[TARGET_BIT];
      cell.textContent = revoked ? '1' : '0';
      cell.classList.toggle('set', revoked);
      bitWord.textContent = revoked ? '1, revoked' : '0, not revoked';
      bitsEl.setAttribute(
        'aria-label',
        'Status list bitstring, index 7 is ' + (revoked ? '1, revoked' : '0, not revoked')
      );
    }

    function setVerifier(revoked) {
      verdict.textContent = revoked ? 'refused' : 'allowed';
      reason.textContent = revoked
        ? 'pass revoked by the creator, status list re-read'
        : 'signature valid, status checked, pass active';
      receipt.textContent = revoked
        ? 'receipt: denied, fields touched: none'
        : 'receipt: read, fields touched: terms.style';
    }

    function revoke() {
      clearTimers();
      flow.setAttribute('data-state', 'revoked');
      passState.textContent = 'revoked';
      btn.textContent = 'Reset the illustration';
      btn.classList.remove('btn-danger');

      fire(sparks[0]);
      after(260, function () {
        setBit(true);
        fire(sparks[1]);
      });
      after(600, function () {
        setVerifier(true);
      });
    }

    function reset() {
      clearTimers();
      flow.setAttribute('data-state', 'allowed');
      passState.textContent = 'active';
      btn.textContent = 'Revoke the pass';
      btn.classList.add('btn-danger');
      setBit(false);
      setVerifier(false);
    }

    setBit(false);
    setVerifier(false);

    btn.addEventListener('click', function () {
      if (flow.getAttribute('data-state') === 'revoked') reset();
      else revoke();
    });
  }

  /* ----------------------------------------------------------------- links */

  /** Point every repo/demo CTA at the real destinations, in one place. */
  function initLinks() {
    var REPO_URL = 'https://github.com/ghassenov/ai-passport-hackathon';
    var DEMO_PATH = '/demo';

    var repoLinks = document.querySelectorAll('.js-repo-link');
    for (var i = 0; i < repoLinks.length; i++) {
      repoLinks[i].href = REPO_URL;
      repoLinks[i].target = '_blank';
      repoLinks[i].rel = 'noopener noreferrer';
    }

    var demoLinks = document.querySelectorAll('.js-demo-link');
    for (var j = 0; j < demoLinks.length; j++) demoLinks[j].href = DEMO_PATH;
  }

  /* ----------------------------------------------------------------- boot */

  function boot() {
    initHeader();
    initTheme();
    initReveals();
    initHeroBits();
    initFlow();
    initLinks();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
