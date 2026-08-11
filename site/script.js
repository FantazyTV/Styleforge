/**
 * Consent Passport for Creators, landing page behaviour.
 *
 * Four pieces, no dependencies:
 *   1. header      sticky border that appears once the page has moved
 *   2. reveals     one-shot scroll-triggered entrance per section
 *   3. lattice     hero canvas, painted only on entrance, pointer, or resize
 *   4. flow        the revocation illustration, driven by a button press
 *
 * Animation rule borrowed from the product's own companion (architecture/
 * companion.md): motion means an event happened. Nothing here loops, idles,
 * or runs on a timer with no user behind it.
 */

(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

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

  /* --------------------------------------------------------------- lattice */

  /**
   * A field of marks behind the hero: most withheld (a short muted dash), a
   * few disclosed (an accent dot). It draws itself in once, then repaints only
   * while the pointer is moving over the hero. When nothing is happening, no
   * frame is requested at all.
   */
  function initLattice() {
    var canvas = document.getElementById('lattice');
    var hero = canvas && canvas.parentElement;
    if (!canvas || !hero || !canvas.getContext) return;

    var ctx = canvas.getContext('2d');
    var marks = [];
    var width = 0;
    var height = 0;
    var start = 0;
    var raf = 0;

    var pointer = { x: -9999, y: -9999, tx: -9999, ty: -9999 };
    var focus = 0;
    var focusTarget = 0;

    var colors = { dim: '#888', accent: '#666' };

    var ENTRANCE_MS = 1100;
    var RADIUS = 190;

    function readColors() {
      var cs = getComputedStyle(document.documentElement);
      colors.dim = cs.getPropertyValue('--muted').trim() || '#888';
      colors.accent = cs.getPropertyValue('--accent').trim() || '#666';
    }

    /* Stable pseudo-random per cell, so a repaint never reshuffles the field. */
    function noise(n) {
      var v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return v - Math.floor(v);
    }

    function build() {
      var rect = hero.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));

      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var gap = width < 640 ? 24 : 30;
      var cols = Math.ceil(width / gap) + 1;
      var rows = Math.ceil(height / gap) + 1;
      var diagonal = width + height;

      marks = [];
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var i = r * cols + c;
          var jitter = (noise(i * 2.3) - 0.5) * gap * 0.35;
          var x = c * gap + jitter;
          var y = r * gap + (noise(i * 5.7) - 0.5) * gap * 0.35;
          marks.push({
            x: x,
            y: y,
            disclosed: noise(i) > 0.915,
            /* Diagonal sweep: marks nearer the top left arrive first. */
            delay: ((x + y * 0.6) / diagonal) * 0.65
          });
        }
      }
    }

    function easeOut(t) {
      return 1 - Math.pow(1 - t, 3);
    }

    function draw(reveal) {
      ctx.clearRect(0, 0, width, height);

      for (var i = 0; i < marks.length; i++) {
        var m = marks[i];

        var local = 1;
        if (reveal < 1) {
          local = (reveal - m.delay) / (1 - m.delay || 1);
          if (local <= 0) continue;
          if (local > 1) local = 1;
          local = easeOut(local);
        }

        var boost = 0;
        if (focus > 0.01) {
          var dx = m.x - pointer.x;
          var dy = m.y - pointer.y;
          var d = Math.sqrt(dx * dx + dy * dy);
          if (d < RADIUS) boost = (1 - d / RADIUS) * focus;
        }

        if (m.disclosed) {
          ctx.globalAlpha = Math.min(1, (0.42 + boost * 0.55) * local);
          ctx.fillStyle = colors.accent;
          ctx.beginPath();
          ctx.arc(m.x, m.y, 1.9 + boost * 1.1, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.globalAlpha = Math.min(1, (0.14 + boost * 0.34) * local);
          ctx.strokeStyle = colors.dim;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(m.x - 3, m.y);
          ctx.lineTo(m.x + 3, m.y);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    /** Advance one frame. Returns true when there is nothing left to animate. */
    function step(now) {
      if (!start) start = now;
      var reveal = Math.min(1, (now - start) / ENTRANCE_MS);

      focus += (focusTarget - focus) * 0.12;
      pointer.x += (pointer.tx - pointer.x) * 0.18;
      pointer.y += (pointer.ty - pointer.y) * 0.18;

      draw(reveal);

      var pointerSettled =
        Math.abs(pointer.tx - pointer.x) < 0.6 && Math.abs(pointer.ty - pointer.y) < 0.6;
      var focusSettled = Math.abs(focusTarget - focus) < 0.004;

      if (focusSettled) focus = focusTarget;
      return reveal >= 1 && pointerSettled && focusSettled;
    }

    function frame(now) {
      raf = 0;
      if (!step(now)) request();
    }

    function request() {
      if (!raf) raf = window.requestAnimationFrame(frame);
    }

    function repaintStatic() {
      start = 1;
      draw(1);
    }

    readColors();
    build();

    if (reduceMotion.matches) {
      repaintStatic();
    } else {
      request();
    }

    /* Pointer is a real event, so it may move the field. */
    if (!reduceMotion.matches && window.matchMedia('(hover: hover)').matches) {
      hero.addEventListener('pointermove', function (e) {
        var rect = hero.getBoundingClientRect();
        pointer.tx = e.clientX - rect.left;
        pointer.ty = e.clientY - rect.top;
        if (pointer.x < -900) {
          pointer.x = pointer.tx;
          pointer.y = pointer.ty;
        }
        focusTarget = 1;
        request();
      }, { passive: true });

      hero.addEventListener('pointerleave', function () {
        focusTarget = 0;
        request();
      }, { passive: true });
    }

    /* Fade the field out as the hero leaves, so it never competes with copy. */
    var fadeTicking = false;
    function fade() {
      fadeTicking = false;
      var progress = Math.min(1, window.scrollY / Math.max(1, height * 0.85));
      canvas.style.opacity = String(1 - progress);
    }
    window.addEventListener('scroll', function () {
      if (fadeTicking) return;
      fadeTicking = true;
      window.requestAnimationFrame(fade);
    }, { passive: true });
    fade();

    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        build();
        repaintStatic();
        fade();
      }, 150);
    });

    /* Repaint in the new palette if the system theme flips mid-visit. */
    var dark = window.matchMedia('(prefers-color-scheme: dark)');
    if (dark.addEventListener) {
      dark.addEventListener('change', function () {
        readColors();
        repaintStatic();
      });
    }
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
    initReveals();
    initLattice();
    initFlow();
    initLinks();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
