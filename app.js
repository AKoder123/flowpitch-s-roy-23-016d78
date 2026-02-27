(() => {
  const state = {
    data: null,
    slides: [],
    activeIndex: 0,
    observer: null,
    compact: false
  };

  // Utilities
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

  function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme || 'blue');
  }

  function updateTopOffset() {
    const nav = $('.topbar');
    if (!nav) return;
    const h = Math.ceil(nav.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--topOffset', h + 'px');
  }

  function updateCompactMode() {
    const h = window.innerHeight;
    const compact = h < 700; // automatic compact layout for small heights
    if (compact !== state.compact) {
      state.compact = compact;
      document.body.classList.toggle('compact', compact);
    }
  }

  function createEl(tag, className, html) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (html != null) el.innerHTML = html;
    return el;
  }

  function anim(el, delayMs) {
    el.setAttribute('data-animate', '');
    el.style.setProperty('--delay', (delayMs || 0) + 'ms');
    return el;
  }

  function buildSlide(s, idx) {
    const section = createEl('section', 'slide type-' + s.type);
    section.setAttribute('data-index', String(idx));
    section.style.scrollMarginTop = 'var(--topOffset)';

    const inner = createEl('div', 'inner');

    if (s.type === 'title') {
      const h1 = anim(createEl('h1', 'headline grad', escapeHtml(s.headline)), 0);
      const sub = s.subheadline ? anim(createEl('p', 'subheadline', escapeHtml(s.subheadline)), 90) : null;
      inner.appendChild(h1);
      if (sub) inner.appendChild(sub);
      if (Array.isArray(s.bullets)) {
        const ul = createEl('ul', 'bullets');
        s.bullets.forEach((b, i) => ul.appendChild(anim(createEl('li', '', escapeHtml(b)), 150 + i * 60)));
        inner.appendChild(ul);
      }
    }

    if (s.type === 'section') {
      const k = anim(createEl('div', 'section-kicker', ''), 0);
      const h2 = anim(createEl('h2', 'section-title grad', escapeHtml(s.headline)), 60);
      inner.appendChild(k);
      inner.appendChild(h2);
      if (s.subheadline) inner.appendChild(anim(createEl('p', 'section-sub', escapeHtml(s.subheadline)), 120));
    }

    if (s.type === 'content') {
      const header = createEl('div', 'content-head');
      header.appendChild(anim(createEl('h3', 'headline', escapeHtml(s.headline)), 0));
      if (s.subheadline) header.appendChild(anim(createEl('p', 'eyebrow', escapeHtml(s.subheadline)), 60));
      inner.appendChild(header);
      const body = createEl('div', 'content-body');
      if (Array.isArray(s.bullets)) {
        const ul = createEl('ul', 'bullets cards');
        s.bullets.forEach((b, i) => {
          const li = createEl('li', 'card');
          li.appendChild(anim(createEl('div', 'card-dot', ''), 120 + i * 60));
          li.appendChild(anim(createEl('div', 'card-text', escapeHtml(b)), 120 + i * 60));
          ul.appendChild(li);
        });
        body.appendChild(ul);
      }
      inner.appendChild(body);
    }

    if (s.type === 'closing') {
      inner.appendChild(anim(createEl('h2', 'headline grad', escapeHtml(s.headline)), 0));
      if (s.subheadline) inner.appendChild(anim(createEl('p', 'subheadline', escapeHtml(s.subheadline)), 90));
      if (Array.isArray(s.bullets)) {
        const ul = createEl('ul', 'bullets');
        s.bullets.forEach((b, i) => ul.appendChild(anim(createEl('li', '', escapeHtml(b)), 150 + i * 60)));
        inner.appendChild(ul);
      }
    }

    section.appendChild(inner);

    // Add decorative frame for flair
    const frame = createEl('div', 'frame');
    section.appendChild(frame);

    return section;
  }

  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function render(data) {
    state.data = data;
    const brandTitle = $('#brandTitle');
    if (brandTitle) brandTitle.textContent = data?.meta?.title || 'Deck';
    document.title = data?.meta?.title || 'FlowPitch';
    setTheme(data?.meta?.theme || 'blue');

    const slidesWrap = $('#slides');
    if (!slidesWrap) return;
    slidesWrap.innerHTML = '';
    state.slides = data.slides.map((s, idx) => buildSlide(s, idx));
    state.slides.forEach(s => slidesWrap.appendChild(s));

    setupObserver();
    setupKeyboard();
    updateTopOffset();
    updateCompactMode();
  }

  function setupObserver() {
    if (state.observer) {
      try { state.observer.disconnect(); } catch (_) {}
    }
    const options = { root: null, rootMargin: '-20% 0px -20% 0px', threshold: 0.5 };
    state.observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        const el = entry.target;
        if (entry.isIntersecting) {
          el.classList.add('is-active');
          const idx = parseInt(el.getAttribute('data-index') || '0', 10);
          state.activeIndex = idx;
        } else {
          el.classList.remove('is-active');
        }
      });
    }, options);
    state.slides.forEach(s => state.observer.observe(s));
  }

  function setupKeyboard() {
    const deck = $('#deck');
    const smoothOK = !prefersReducedMotion();

    function goTo(idx) {
      if (!state.slides.length) return;
      idx = clamp(idx, 0, state.slides.length - 1);
      const el = state.slides[idx];
      if (el) el.scrollIntoView({ behavior: smoothOK ? 'smooth' : 'auto', block: 'start' });
    }

    window.addEventListener('keydown', (e) => {
      const tag = (e.target && (e.target.tagName || '')).toLowerCase();
      // Avoid hijacking when typing in inputs/buttons
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (e.shiftKey) goTo(state.activeIndex - 1); else goTo(state.activeIndex + 1);
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === 'ArrowDown') {
        e.preventDefault();
        goTo(state.activeIndex + 1);
      }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'ArrowUp') {
        e.preventDefault();
        goTo(state.activeIndex - 1);
      }
      if (e.key === 'Home') { e.preventDefault(); goTo(0); }
      if (e.key === 'End') { e.preventDefault(); goTo(state.slides.length - 1); }
    });
  }

  function setupResize() {
    window.addEventListener('resize', () => {
      updateTopOffset();
      updateCompactMode();
    });
    window.addEventListener('orientationchange', () => {
      setTimeout(() => { updateTopOffset(); updateCompactMode(); }, 50);
    });
    document.fonts && document.fonts.ready && document.fonts.ready.then(updateTopOffset);
  }

  // PDF Export
  function setupPdfExport() {
    const btn = $('#exportPdfBtn');
    if (!btn) return;

    btn.addEventListener('click', async () => {
      if (!state.slides.length) return;
      const originalLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Exporting…';
      document.body.classList.add('exportingPdf');

      try {
        await loadScriptCdn('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
        await loadScriptCdn('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
      } catch (err) {
        alert('PDF export libraries failed to load. Please allow cdnjs.cloudflare.com or self-host html2canvas and jsPDF.');
        cleanupExport(btn, originalLabel);
        return;
      }

      try {
        const scale = Math.max(2, window.devicePixelRatio || 1);
        const { jsPDF } = window.jspdf;
        let doc = null;

        // Stage for capture
        let stage = document.getElementById('pdfStage');
        if (!stage) {
          stage = document.createElement('div');
          stage.id = 'pdfStage';
          document.body.appendChild(stage);
        }

        for (let i = 0; i < state.slides.length; i++) {
          // Clear stage
          stage.innerHTML = '';

          // Clone background layers
          const bg = $('#bgLayers');
          if (bg) {
            const bgClone = bg.cloneNode(true);
            stage.appendChild(bgClone);
          }

          // Clone slide and force .is-active
          const s = state.slides[i].cloneNode(true);
          s.classList.add('is-active');
          stage.appendChild(s);

          // Wait a frame to ensure layout
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

          const canvas = await window.html2canvas(stage, {
            backgroundColor: '#050611',
            scale,
          });
          const img = canvas.toDataURL('image/jpeg', 0.95);

          if (!doc) {
            doc = new jsPDF({ orientation: 'landscape', unit: 'px', format: [1920, 1080] });
          } else {
            doc.addPage([1920, 1080], 'landscape');
          }
          doc.addImage(img, 'JPEG', 0, 0, 1920, 1080);
        }

        if (doc) doc.save('FlowPitch.pdf');
      } catch (err) {
        console.error(err);
        alert('Export failed. If the page blocks canvas capture, try again or allow third-party resources.');
      }

      cleanupExport(btn, originalLabel);
    });
  }

  function cleanupExport(btn, label) {
    document.body.classList.remove('exportingPdf');
    btn.disabled = false;
    btn.textContent = label;
    const stage = document.getElementById('pdfStage');
    if (stage && stage.parentNode) stage.parentNode.removeChild(stage);
  }

  function loadScriptCdn(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Failed to load ' + src));
      document.head.appendChild(s);
    });
  }

  // Fetch content.json and boot
  async function init() {
    setupResize();
    setupPdfExport();

    try {
      const res = await fetch('./content.json?ts=' + Date.now(), { cache: 'no-store' });
      const data = await res.json();
      render(data);
    } catch (err) {
      console.error('Failed to load content.json', err);
      const slidesWrap = $('#slides');
      if (slidesWrap) slidesWrap.innerHTML = '<section class="slide"><div class="inner"><h2>Failed to load content</h2><p>Please ensure content.json is available.</p></div></section>';
      updateTopOffset();
      updateCompactMode();
    }

    // Initial nav offset after everything
    setTimeout(updateTopOffset, 50);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
