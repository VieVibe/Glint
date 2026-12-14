/* =========================================================
   轻启 Glint — site behaviour
   1. Live launcher demo (real matching, keyboard nav)
   2. File-preview demo (tabs, zoom, pager, markdown toggle, code)
   3. Chrome: sticky bar, checksum copy
   ========================================================= */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------
     1. Launcher demo
     --------------------------------------------------------- */
  const APPS = [
    { name: '微信',            en: 'WeChat',                 py: 'wei xin',                  ini: 'wx',      alias: ['weixin', 'wechat', 'wx'],               src: '开始菜单', pinned: true,  uses: 128 },
    { name: 'Visual Studio Code', en: 'VS Code',             py: 'wei suan',                 ini: 'vsc',     alias: ['vscode', 'code', 'vs'],                 src: '开始菜单', pinned: true,  uses: 96  },
    { name: '终端',            en: 'Windows Terminal',       py: 'zhong duan',               ini: 'zd',      alias: ['terminal', 'wt', 'cmd', 'ming ling'],    src: '开始菜单', pinned: false, uses: 54  },
    { name: 'PowerPoint',      en: 'PowerPoint',             py: 'yan shi',                  ini: 'ppt',     alias: ['ppt', '演示', 'yan shi wen gao'],        src: 'Microsoft Office', pinned: false, uses: 31 },
    { name: '计算器',          en: 'Calculator',             py: 'ji suan qi',               ini: 'jsq',     alias: ['calc', 'calculator'],                    src: '系统应用', pinned: false, uses: 12 },
    { name: 'Microsoft Edge',  en: 'Edge',                   py: 'liu lan qi',               ini: 'ed',      alias: ['edge', '浏览器', 'browser'],             src: '开始菜单', pinned: false, uses: 40 },
    { name: '网易云音乐',      en: 'NetEase Cloud Music',    py: 'wang yi yun yin yue',      ini: 'wyyy',    alias: ['music', 'yinyue', 'wyy'],                src: '开始菜单', pinned: false, uses: 22 },
    { name: '文件资源管理器',  en: 'File Explorer',          py: 'wen jian zi yuan guan li qi', ini: 'wjzyglq', alias: ['explorer', 'wjzy', '资源管理器'],        src: '系统应用', pinned: false, uses: 75 },
    { name: '记事本',          en: 'Notepad',                py: 'ji shi ben',               ini: 'jsb',     alias: ['notepad', 'np'],                         src: '系统应用', pinned: false, uses: 18 },
    { name: 'Steam',           en: 'Steam',                  py: '',                         ini: 'st',      alias: [],                                        src: '开始菜单', pinned: true,  uses: 33 },
    { name: '画图',            en: 'Paint',                  py: 'hua tu',                   ini: 'ht',      alias: ['paint', 'mspaint'],                      src: '系统应用', pinned: false, uses: 7  },
    { name: 'Excel',           en: 'Microsoft Excel',        py: 'biao ge',                  ini: 'ex',      alias: ['biaoge', '表格', 'xlsx'],                src: 'Microsoft Office', pinned: false, uses: 29 }
  ].map((app, i) => ({
    ...app,
    initial: (app.name.match(/[\u4e00-\u9fff]/) ? app.name[0] : app.name[0].toUpperCase()),
    order: i
  }));

  const CJK = /[\u4e00-\u9fff]/;
  const norm = (s) => (s || '').toLowerCase().replace(/\s+/g, ' ').trim();

  function scoreApp(app, q) {
    if (!q) return 1;
    const needle = q.replace(/\s+/g, '');
    if (!needle) return 1;

    let best = 0;
    const bump = (value) => { if (value > best) best = value; };

    const rank = (haystackRaw, base) => {
      if (!haystackRaw) return;
      const hay = haystackRaw.toLowerCase();
      const h = hay.replace(/\s+/g, '');
      if (hay === q || h === needle) return bump(base + 120);
      if (hay.startsWith(q) || h.startsWith(needle)) return bump(base + 80);
      if (hay.includes(q) || h.includes(needle)) return bump(base);
    };

    // Chinese / latin display names matter most
    rank(app.name, 900);
    if (app.en && app.en !== app.name) rank(app.en, 860);
    for (const a of app.alias) rank(a, 880);
    rank(app.py, 820);
    // initials: prefix-matching gets full credit, otherwise partial
    if (app.ini) {
      if (app.ini === needle) bump(900);
      else if (app.ini.startsWith(needle)) bump(840);
      else if (app.ini.includes(needle)) bump(700);
      else if (needle.length > 1 && subsequence(needle, app.ini)) bump(620);
    }
    // last resort: be forgiving with long latin names
    if (!best && app.en) {
      const words = app.en.toLowerCase().split(/\s+/);
      if (words.some((w) => w.startsWith(needle))) bump(640);
    }
    return best;
  }

  function subsequence(needle, hay) {
    let i = 0;
    for (const ch of hay) {
      if (ch === needle[i]) i += 1;
      if (i === needle.length) return true;
    }
    return i === needle.length;
  }

  function searchApps(query) {
    const q = norm(query);
    const results = APPS
      .map((app) => ({ app, score: scoreApp(app, q) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (a.app.pinned !== b.app.pinned) return a.app.pinned ? -1 : 1;
        if (b.app.uses !== a.app.uses) return b.app.uses - a.app.uses;
        return a.app.order - b.app.order;
      })
      .slice(0, 8)
      .map((r) => r.app);
    return results;
  }

  const launcher = $('.launcher');
  const input = $('#demoSearch');
  const listEl = $('#demoResults');
  const emptyEl = $('#demoEmpty');
  const countEl = $('#demoCount');
  const sectionEl = $('#demoSection');
  const hotkeyEl = $('#demoHotkey');
  const clearBtn = $('#demoClear');

  let visible = [];
  let cursor = 0;
  let launching = false;

  function glintMark() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('class', 'result-glint');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M10 1 12.1 7.9 19 10 12.1 12.1 10 19 7.9 12.1 1 10 7.9 7.9Z');
    path.setAttribute('fill', '#315E45');
    svg.appendChild(path);
    return svg;
  }

  function render(query) {
    const q = norm(query);
    visible = searchApps(q);
    if (visible.length && cursor > visible.length - 1) cursor = visible.length - 1;
    if (!visible.length) cursor = -1;

    listEl.innerHTML = '';
    visible.forEach((app, i) => {
      const li = document.createElement('li');
      li.className = 'result' + (i === cursor ? ' is-selected' : '');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', i === cursor ? 'true' : 'false');
      li.dataset.index = String(i);
      li.tabIndex = -1;

      li.appendChild(glintMark());

      const icon = document.createElement('span');
      icon.className = 'result-icon';
      icon.textContent = app.initial;
      li.appendChild(icon);

      const body = document.createElement('span');
      body.style.minWidth = '0';
      const name = document.createElement('span');
      name.className = 'result-name';
      if (app.pinned) {
        const pin = document.createElement('span');
        pin.className = 'result-pin';
        pin.textContent = '★';
        name.appendChild(pin);
      }
      const nm = document.createElement('b');
      nm.textContent = app.name;
      name.appendChild(nm);
      body.appendChild(name);

      const src = document.createElement('span');
      src.className = 'result-source';
      src.textContent = app.src;
      body.appendChild(src);
      li.appendChild(body);

      const sc = document.createElement('span');
      sc.className = 'result-shortcut';
      sc.textContent = `Alt+${i + 1}`;
      li.appendChild(sc);

      listEl.appendChild(li);
    });

    emptyEl.hidden = visible.length > 0;
    listEl.hidden = visible.length === 0;
    countEl.textContent = q
      ? `${visible.length} 项结果`
      : `${APPS.length} 个应用`;
    sectionEl.textContent = q ? '搜索结果' : '常用应用';
  }

  function select(index, { scroll = true } = {}) {
    cursor = index;
    updateIsland();
    $$('.result', listEl).forEach((el, i) => {
      const on = i === index;
      el.classList.toggle('is-selected', on);
      el.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on && scroll) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function setQuery(value, { fromUser = false } = {}) {
    input.value = value;
    cursor = 0;
    render(value);
    if (!fromUser) select(0, { scroll: false });
  }

  function launch(index) {
    const app = visible[index];
    if (!app || launching) return;
    launching = true;
    updateIsland(`模拟打开 · ${app.name}`);
    const row = $$('.result', listEl)[index];
    if (row && !reduceMotion()) {
      row.animate?.(
        [{ background: 'var(--select)' }, { background: 'var(--hover)' }],
        { duration: 220, easing: 'ease-out' }
      );
    }
    setTimeout(() => { launching = false; }, 420);
  }

  const island = $('.island', launcher);
  const islandText = $('#islandText');
  let islandTimer;
  function updateIsland(message) {
    clearTimeout(islandTimer);
    const active = norm(input.value) || cursor > 0;
    const app = visible[cursor];
    island.dataset.state = message ? 'opened' : active && app ? 'selected' : 'idle';
    islandText.textContent = message || (active ? app?.name || '没有匹配项' : 'Alt + Space');
    if (message) islandTimer = setTimeout(updateIsland, 1600);
  }

  if (input && listEl) {
    setQuery('');

    input.addEventListener('input', () => {
      cancelIntro();
      cursor = 0;
      render(input.value);
      select(0);
    });

    launcher.addEventListener('pointerdown', () => cancelIntro());
    input.addEventListener('focus', () => {
      cancelIntro();
      const selected = $('.result.is-selected', listEl);
      if (selected) selected.scrollIntoView({ block: 'nearest' });
    });

    input.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      const n = visible.length;
      if (e.key === 'ArrowDown' && n) {
        e.preventDefault();
        select((cursor + 1) % n);
      } else if (e.key === 'ArrowUp' && n) {
        e.preventDefault();
        select((cursor - 1 + n) % n);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (cursor >= 0) launch(cursor);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (input.value) { setQuery(''); input.blur(); }
        else input.blur();
      } else if (e.altKey && /^[1-8]$/.test(e.key)) {
        e.preventDefault();
        launch(Number(e.key) - 1);
      } else if (e.key === 'Home' && n) {
        e.preventDefault(); select(0);
      } else if (e.key === 'End' && n) {
        e.preventDefault(); select(n - 1);
      }
    });

    listEl.addEventListener('click', (e) => {
      const row = e.target.closest('.result');
      if (!row) return;
      const index = Number(row.dataset.index);
      select(index, { scroll: false });
      launch(index);
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        setQuery('');
        input.focus();
      });
    }

    /* one orchestrated load moment: show a sample search, then restore the app list */
    let introTimers = [];
    const cancelIntro = () => {
      demoObserver.disconnect();
      introTimers.forEach(clearTimeout);
      introTimers = [];
      launcher.classList.remove('typing');
    };

    const startIntro = () => {
      if (reduceMotion()) return;
      launcher.classList.add('typing');
      if (input.value || document.activeElement === input) return;
      introTimers.push(setTimeout(() => setQuery('w'), 900));
      introTimers.push(setTimeout(() => setQuery('wx'), 1150));
      introTimers.push(setTimeout(() => {
        launcher.classList.remove('typing');
        cursor = 0;
        select(0, { scroll: false });
      }, 1500));
      introTimers.push(setTimeout(() => setQuery(''), 3600));
    };

    const demoObserver = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        startIntro();
        demoObserver.disconnect();
      }
    }, { threshold: 0.4 });
    demoObserver.observe(launcher);
  }

  /* ---------------------------------------------------------
     2. Preview demo
     --------------------------------------------------------- */
  const chips = $$('.file-chip');
  const panels = {
    png: $('#panel-png'),
    pdf: $('#panel-pdf'),
    xlsx: $('#panel-xlsx'),
    md: $('#panel-md'),
    cs: $('#panel-cs')
  };
  const zoomBox = $('#zoomBox');
  const pagerBox = $('#pagerBox');
  const viewerHint = $('#viewerHint');

  const HINTS = {
    png: '图片预览：滚轮或 − / + 调整比例，点击百分比恢复默认。',
    pdf: 'PDF 预览：← → 翻页，滚轮上下浏览。',
    xlsx: 'Excel 预览：只读表格，可切换工作表。原始样式、图表与图片请用默认应用查看。',
    md: 'Markdown：默认排版显示，按 Ctrl+M 切换排版与源码。',
    cs: '源码预览：显示行号，按 Ctrl+W 切换自动换行。'
  };

  let activeFile = 'png';

  function showPanel(key) {
    activeFile = key;
    chips.forEach((chip) => {
      const on = chip.dataset.panel === key;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    Object.entries(panels).forEach(([k, el]) => {
      if (!el) return;
      const on = k === key;
      el.classList.toggle('is-active', on);
      el.hidden = !on;
    });
    if (zoomBox) zoomBox.hidden = key !== 'png';
    if (pagerBox) pagerBox.hidden = key !== 'pdf';
    if (viewerHint) viewerHint.textContent = HINTS[key] || '';
    if (key === 'cs') wrapCode(false);
  }

  chips.forEach((chip) => chip.addEventListener('click', () => showPanel(chip.dataset.panel)));

  /* --- zoom --- */
  const zoomTarget = $('#zoomTarget');
  const zoomValueEl = $('#zoomValue');
  const ZOOM_MIN = 40, ZOOM_MAX = 320, ZOOM_STEP = 20;
  let zoom = 100;

  function applyZoom(next) {
    zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(next)));
    if (zoomTarget) zoomTarget.style.transform = `scale(${zoom / 100})`;
    if (zoomValueEl) zoomValueEl.textContent = `${zoom}%`;
  }
  $('#zoomIn')?.addEventListener('click', () => applyZoom(zoom + ZOOM_STEP));
  $('#zoomOut')?.addEventListener('click', () => applyZoom(zoom - ZOOM_STEP));
  zoomValueEl?.addEventListener('click', () => applyZoom(100));
  $('.img-canvas')?.addEventListener('wheel', (e) => {
    if (activeFile !== 'png') return;
    e.preventDefault();
    applyZoom(zoom + (e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP));
  }, { passive: false });

  /* --- pdf pager --- */
  const PDF_PAGES = [
    `<h3>轻启 Glint 使用说明</h3>
     <p class="pdf-lead">应用快捷搜索与文件预览</p>
     <p>按 Alt+Space 唤出搜索框。输入中文、英文、拼音全拼或首字母，例如 微信 / weixin / wx。</p>
     <p>↑↓ 在结果中选择，Enter 启动，Alt+1 至 Alt+8 直接打开对应结果。</p>
     <p class="pdf-muted">Esc、再次按唤出快捷键或点击其他窗口即可收起；后台托盘图标可打开或退出。</p>`,
    `<h3>文件预览</h3>
     <p class="pdf-lead">选中文件，按一下 Space</p>
     <p>在资源���理器或桌面选中文件后按 Space，预览窗口置顶出现；再按 Space 或 Esc 关闭，Enter 用默认应用打开。</p>
     <p>预览中直接滚动滚轮上下浏览，按住 Shift 滚动可放大或缩小。底部 − / + 可调节比例。</p>
     <p class="pdf-muted">不会接管搜索框、地址栏或重命名输入中的空格。</p>`,
    `<h3>索引与设置</h3>
     <p class="pdf-lead">首次启动建立索引</p>
     <p>首次启动从开始菜单和 Windows 应用列表建立索引；开始菜单变化后自动合并刷新请求，另有每十分钟一次的补充刷新。</p>
     <p>F2 打开设置，可添加或移除便携应用、修改快捷键、选择开机启动；F5 刷新索引。</p>
     <p class="pdf-muted">设置、使用次数、固定应用和别名保存在 %LOCALAPPDATA%\\Glint\\settings.json。</p>`
  ];
  const pdfPageEl = $('#pdfPage');
  const pdfPageNo = $('#pdfPageNo');
  let pdfIndex = 0;

  function renderPdf(next) {
    pdfIndex = (next + PDF_PAGES.length) % PDF_PAGES.length;
    if (pdfPageEl) pdfPageEl.innerHTML = PDF_PAGES[pdfIndex];
    if (pdfPageNo) pdfPageNo.textContent = `${pdfIndex + 1} / ${PDF_PAGES.length}`;
  }
  $('#pdfPrev')?.addEventListener('click', () => renderPdf(pdfIndex - 1));
  $('#pdfNext')?.addEventListener('click', () => renderPdf(pdfIndex + 1));
  if (pdfPageEl) renderPdf(0);

  /* --- markdown toggle --- */
  const mdBody = $('#mdBody');
  const mdSource = $('#mdSource');
  function toggleMarkdown() {
    if (activeFile !== 'md' || !mdBody || !mdSource) return false;
    const toSource = !mdSource.hidden;
    mdSource.hidden = toSource;
    mdBody.hidden = !toSource;
    return true;
  }
  mdSource?.addEventListener('click', toggleMarkdown);

  /* --- code panel --- */
  const CS_CODE = `using System.Collections.Generic;
using System.Linq;

namespace Glint.Core;

public sealed class AppMatcher
{
    private readonly IReadOnlyList<AppEntry> _entries;

    public AppMatcher(IEnumerable<AppEntry> entries)
    {
        _entries = entries.ToList();
    }

    // 相关性优先，其次使用次数与最近使用
    public IEnumerable<AppEntry> Search(string query, int take = 8)
    {
        if (string.IsNullOrWhiteSpace(query))
        {
            return _entries
                .OrderByDescending(e => e.Pinned)
                .ThenByDescending(e => e.UseCount)
                .Take(take);
        }

        return _entries
            .Select(entry => (entry, score: entry.MatchScore(query)))
            .Where(pair => pair.score > 0)
            .OrderByDescending(pair => pair.score)
            .Take(take)
            .Select(pair => pair.entry);
    }
}`;

  const KEYWORDS = new Set(('using namespace public private sealed class readonly new return var if else for in ' +
    'this true false null string int bool void static partial override get set nameof out ref ' +
    'IEnumerable IReadOnlyList List string').split(' '));

  function esc(s) {
    return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  }

  function highlightLine(line) {
    const pattern = /(\/\/.*$)|("(?:[^"\\]|\\.)*")|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)/g;
    let out = '';
    let last = 0;
    let m;
    while ((m = pattern.exec(line)) !== null) {
      out += esc(line.slice(last, m.index));
      if (m[1]) out += `<span class="tok-com">${esc(m[1])}</span>`;
      else if (m[2]) out += `<span class="tok-str">${esc(m[2])}</span>`;
      else if (m[3]) out += `<span class="tok-num">${esc(m[3])}</span>`;
      else {
        const word = m[4];
        if (KEYWORDS.has(word)) out += `<span class="tok-kw">${esc(word)}</span>`;
        else if (/^[A-Z]/.test(word)) out += `<span class="tok-type">${esc(word)}</span>`;
        else out += esc(word);
      }
      last = m.index + m[0].length;
    }
    out += esc(line.slice(last));
    return out || '&nbsp;';
  }

  const codeBody = $('.code-body');
  if (codeBody) {
    codeBody.innerHTML = CS_CODE
      .split('\n')
      .map((line) => `<span class="code-line">${highlightLine(line)}</span>`)
      .join('');
  }

  const codePane = $('#codePane');
  let codeWrapped = false;
  function wrapCode(state) {
    if (!codePane) return;
    codeWrapped = typeof state === 'boolean' ? state : !codeWrapped;
    codePane.style.whiteSpace = codeWrapped ? 'normal' : 'pre';
    codePane.classList.toggle('is-wrapped', codeWrapped);
    $$('.code-line', codePane).forEach((el) => {
      el.style.whiteSpace = codeWrapped ? 'pre-wrap' : 'pre';
    });
  }

  /* keyboard: Ctrl+M / Ctrl+W / arrows — only while the viewer is on screen */
  document.addEventListener('keydown', (e) => {
    const viewer = $('.viewer');
    if (!viewer) return;
    const box = viewer.getBoundingClientRect();
    const inView = box.top < window.innerHeight * 0.9 && box.bottom > 60;
    if (!inView) return;
    if (e.ctrlKey && !e.metaKey && (e.key === 'm' || e.key === 'M')) {
      if (toggleMarkdown()) e.preventDefault();
    } else if (e.ctrlKey && !e.metaKey && (e.key === 'w' || e.key === 'W')) {
      if (activeFile === 'cs') { e.preventDefault(); wrapCode(); }
    } else if (activeFile === 'pdf' && !e.altKey && !e.ctrlKey) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); renderPdf(pdfIndex - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); renderPdf(pdfIndex + 1); }
    }
  });

  showPanel('png');
  applyZoom(100);

  /* ---------------------------------------------------------
     3. Chrome
     --------------------------------------------------------- */
  const topbar = $('#topbar');
  const onScroll = () => {
    if (!topbar) return;
    topbar.dataset.scrolled = window.scrollY > 8 ? 'true' : 'false';
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const shaBtn = $('#shaCopy');
  const shaValue = $('#shaValue');
  shaBtn?.addEventListener('click', async () => {
    if (!shaValue) return;
    const text = shaValue.textContent.trim();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(shaValue);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand?.('copy');
      sel.removeAllRanges();
    }
    const original = shaBtn.textContent;
    shaBtn.textContent = '已复制';
    shaBtn.classList.add('copied');
    setTimeout(() => {
      shaBtn.textContent = original;
      shaBtn.classList.remove('copied');
    }, 1600);
  });
})();
