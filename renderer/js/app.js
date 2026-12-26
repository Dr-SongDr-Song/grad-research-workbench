'use strict';

/* ============ 核心工具与导航 ============ */

const App = {
  state: {
    settings: null,
    projects: [],
    activePage: 'today'
  },

  /* ---------- 通用工具 ---------- */
  el(id) { return document.getElementById(id); },

  esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  },

  toast(msg, type = 'info', ms = 3200) {
    const root = this.el('toastRoot');
    const t = document.createElement('div');
    t.className = `toast ${type === 'error' ? 'err' : type === 'ok' ? 'ok' : ''}`;
    t.textContent = msg;
    root.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, ms - 300);
    setTimeout(() => t.remove(), ms);
  },

  todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  fmtDate(input) {
    if (!input) return '';
    // 兼容 Date 对象与 YYYY-MM-DD 字符串；非法输入原样返回
    let s = input instanceof Date
      ? `${input.getFullYear()}-${String(input.getMonth() + 1).padStart(2, '0')}-${String(input.getDate()).padStart(2, '0')}`
      : String(input);
    if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return s;
    const d = new Date(s.slice(0, 10) + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return s;
    const w = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
    const [, m, day] = s.slice(0, 10).split('-');
    return `${Number(m)}月${Number(day)}日 周${w}`;
  },

  priorityLabel(p) { return { high: '高', medium: '中', low: '低' }[p] || '中'; },

  /* ---------- Markdown 渲染（轻量） ---------- */
  markdown(text) {
    if (!text) return '';
    let s = this.esc(text);
    // 代码块（``` 围栏，优先于行内代码处理；esc 已转义 < > &，lang 为纯标识符）
    s = s.replace(/```([\w+-]*)\s*\n?([\s\S]*?)```/g, (m, lang, code) => `<pre class="code-block">${lang ? `<span class="code-lang">${lang}</span>` : ''}${code}</pre>`);
    // 代码行
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    // 标题
    s = s.replace(/^### (.*)$/gm, '<h3>$1</h3>');
    s = s.replace(/^## (.*)$/gm, '<h2>$1</h2>');
    s = s.replace(/^# (.*)$/gm, '<h1>$1</h1>');
    // 引用
    s = s.replace(/^&gt; (.*)$/gm, '<blockquote>$1</blockquote>');
    // 无序列表
    s = s.replace(/^[-*] (.*)$/gm, '<li>$1</li>');
    // 有序列表
    s = s.replace(/^\d+[.、] (.*)$/gm, '<li>$1</li>');
    // 粗体
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // 链接
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank">$1</a>');
    // 分割线
    s = s.replace(/^---$/gm, '<hr>');
    // 段落换行
    const lines = s.split('\n');
    let html = '';
    let inList = false;
    let listType = null;
    for (const line of lines) {
      if (line.startsWith('<li>')) {
        const type = /^\d+[.、]/.test(line.replace(/<[^>]+>/g, '')) ? 'ol' : 'ul';
        if (!inList || listType !== type) {
          if (inList) html += `</${listType}>`;
          html += `<${type}>`;
          inList = true;
          listType = type;
        }
        html += line;
      } else {
        if (inList) { html += `</${listType}>`; inList = false; listType = null; }
        if (line === '' || line === '<hr>') html += line;
        else if (/^<(h1|h2|h3|blockquote|hr)>/.test(line)) html += line;
        else html += `<p>${line}</p>`;
      }
    }
    if (inList) html += `</${listType}>`;
    // 提取 li 里的纯文本用于有序/无序判断时已处理，这里修正 ul/ol 标签
    html = html.replace(/<ol><li/g, '<ul><li').replace(/<\/li><\/ol>/g, '</li></ul>');
    return html;
  },

  /* ---------- 导航 ---------- */
  initNavProjection() {
    // Keep a stable tiebreaker for shortcuts absent from older saved orders.
    this.navItems = [...document.querySelectorAll('#nav .nav-item')];
    for (const item of this.navItems) {
      item.href = '#page-' + item.dataset.page;
      item.addEventListener('keydown', event => {
        if (event.key === ' ') { event.preventDefault(); item.click(); }
      });
    }
  },

  /** 侧边栏可显示的功能项（直接从 DOM 读取，避免维护第二份清单） */
  navPages() {
    return [...document.querySelectorAll('.nav-item:not([hidden])')].map((n) => ({
      page: n.dataset.page,
      key: n.dataset.visibilityKey || n.dataset.page,
      label: n.dataset.baseLabel || (n.querySelector('span:not(.nav-ico)') || {}).textContent || n.dataset.page
    }));
  },

  fixedNavPages: new Set(),
  defaultNavPages: new Set(['assistant', 'graduation', 'today', 'pm', 'lab', 'submissions', 'revisions', 'compare', 'tasks', 'dailyPlan', 'literature', 'gallery', 'palette', 'treasures', 'realspace', 'inspirations', 'assetTrends', 'financeRecords', 'power', 'resources', 'usage', 'originLayout', 'watermark', 'cityCost', 'settings']),

  navPageVisible(page, key, map) {
    return this.fixedNavPages.has(page) || (map[key] ?? this.defaultNavPages.has(page));
  },

  /** 按设置里的 navVisible 隐藏/显示导航项；隐藏入口时保留当前页面 */
  applyNavVisibility(visible) {
    const map = visible || (this.state.settings && this.state.settings.navVisible) || {};
    const nav = document.getElementById('nav');
    const {navGrouped,navGroupOrder,navOrder} = this.state.settings || {};
    const order = navGrouped !== false && Array.isArray(navGroupOrder) && navGroupOrder.length
      ? navGroupOrder : navOrder;
    if (Array.isArray(order) && order.length && nav) {
      // Grouped mode inherits the user's ordering until edited independently.
      const rank = new Map(order.map((page, index) => [page, index]));
      for (const [page,anchor] of [['lab','pm'],['revisions','submissions'],['compare','revisions'],
        ['resources','power'],['cityCost','assetTrends'],['gallery','reader'],['palette','gallery'],['treasures','palette'],['realspace','gallery']]) {
        if (!rank.has(page)&&rank.has(anchor)) rank.set(page,rank.get(anchor)+.3);
      }
      const sorted = Array.from(this.navItems || nav.querySelectorAll('.nav-item'))
        .sort((a, b) => (rank.get(a.dataset.page) ?? 999) - (rank.get(b.dataset.page) ?? 999));
      nav.replaceChildren(...sorted);
    } else if (nav) {
      nav.replaceChildren(...nav.querySelectorAll('.nav-item'));
    }
    nav?.querySelectorAll('.nav-item').forEach(item => item.style.setProperty('order','0','important'));
    document.querySelectorAll('.nav-item').forEach((n) => {
      const page = n.dataset.page;
      const show = this.navPageVisible(page, n.dataset.visibilityKey || page, map);
      n.classList.toggle('nav-hidden', !show);
    });
    window.CompactNav.project();
    window.WorkbenchFlow?.groupNav(nav, Array.isArray(order) && order.length>0, navGrouped !== false);
  },

  // 核心页面同步可用。首次打开其他页面时才加载本机模块，重复点击共用一次读取。
  scripts: new Map(),
  modules: {
    lab: ['js/lab-notebook.js'], revisions: ['js/revisions.js'], compare: ['js/manuscript.js'],
    cityCost: ['js/city-cost.js'], graduation: ['js/graduation.js'],
    reader: ['js/reader.js'], palette: ['js/palette-page.js'], gallery: ['js/gallery.js'], treasures: ['js/treasures.js'], realspace: ['js/realspace.js'],
    originLayout: ['js/figure-engine.js', 'js/figure-export.js', 'js/figure-studio.js', 'js/origin-style.js', 'js/origin-style-ui.js', 'js/origin-layout.js'], watermark: ['js/watermark.js'],
    board: ['vendor/echarts.min.js'], literature: ['vendor/echarts.min.js'],
    projects: ['vendor/echarts.min.js'], time: ['vendor/echarts.min.js'],
    assetTrends: ['vendor/echarts.min.js', 'js/asset-trends.js'],
    financeRecords: ['vendor/echarts.min.js', 'js/finance-records.js'],
    resources: ['js/resource-meter.js'], power: ['wb-power.js'], usage: ['wb-usage.js']
  },
  loadScript(src) {
    if (this.scripts.has(src)) return this.scripts.get(src);
    const pending = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => resolve();
      script.onerror = () => {
        this.scripts.delete(src);
        script.remove();
        reject(new Error('无法读取 ' + src + '，请重试或检查程序文件'));
      };
      document.head.append(script);
    });
    this.scripts.set(src, pending);
    return pending;
  },

  initialSettings() {
    return this.bootRead ||= window.api.store.getSettings();
  },

  async init() {
    let settings = {};
    try { settings = await this.initialSettings() || {}; }
    catch (error) {
      this.toast('无法读取设置，已保留原文件。可在设置的「本地数据」中还原备份。' + error.message, 'error', 12000);
      if (window.Settings) window.Settings.area = 'data';
      settings = { startupPage: 'settings' };
    }
    this.bootRead = null;
    this.state.settings = settings;

    // nav 点击采用容器级事件委托（见文件底部 bindNav），此处不再逐项绑定，避免双重触发
    this.initSidebarToggle();
    const logo = document.querySelector('#sidebar .brand-mark');
    if (logo) {
      logo.tabIndex = 0;
      logo.setAttribute('role','button');
      logo.setAttribute('aria-label','打开设置');
      logo.title = '打开设置';
      logo.style.cssText += ';cursor:pointer;pointer-events:auto!important;-webkit-app-region:no-drag';
      logo.addEventListener('click', () => this.navigate('settings'));
      logo.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); logo.click(); }
      });
    }
    this.initNavProjection();
    this.applyNavVisibility();
    if (settings.startupAnimation === true) window.BootSequence.init();
    if (!this.routeId) await this.navigate(this.startPages.includes(settings.startupPage) ? settings.startupPage : 'today');
  },

  startPages: ['today', 'tasks', 'pm', 'lab', 'submissions', 'revisions', 'compare', 'literature', 'assistant', 'graduation', 'inspirations', 'board', 'dailyPlan', 'time', 'settings'],
  routeId: 0,
  async navigate(page, options = {}) {
    const activePage = document.getElementById(`page-${page}`);
    if (!activePage || !activePage.classList.contains('page')) {
      this.toast('未找到对应页面，请从侧栏重新打开。', 'error');
      return false;
    }
    const route = ++this.routeId;
    const previousPage = this.state.activePage;
    if (previousPage === 'assistant' && page !== 'assistant') window.Assistant.researchKey = null;
    this.state.activePage = page;
    if (previousPage !== page) document.dispatchEvent(new CustomEvent('workbench:page', { detail: { page, previousPage } }));
    const main = document.querySelector('.main');
    this.pageScroll ||= {};
    if (previousPage !== page) this.pageScroll[previousPage] = main.scrollTop;
    const lightWorkspaces = new Set(['graduation', 'today', 'assistant', 'tasks', 'projects', 'pm', 'lab', 'submissions', 'revisions', 'compare', 'literature', 'inspirations', 'achievements', 'reports', 'github', 'settings', 'time', 'dailyPlan', 'fitness', 'reader', 'gallery', 'palette', 'treasures', 'realspace', 'site', 'assetTrends', 'financeRecords', 'power', 'resources', 'usage', 'originLayout', 'watermark','cityCost']);
    main.dataset.workspace = page;
    main.classList.toggle('workspace-light', lightWorkspaces.has(page));
    window.CompactNav.activate(page);
    if (page === 'assetTrends' || page === 'financeRecords') {
      try { localStorage.setItem('research-workbench.money-tab', page); } catch (e) { /* ignore */ }
    }
    document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.id === `page-${page}`));
    if (previousPage !== page) main.scrollTop = 0;
    const selected = document.querySelector('#nav [aria-current="page"]:not(.nav-hidden)');
    if (selected) selected.scrollIntoView({ block:'nearest', inline:'nearest' });
    const routers = { lab:'LabNotebook', revisions:'Revisions', compare:'Manuscript', cityCost:'CityCost', graduation: 'Graduation', today: 'TodayResearch', assistant: 'Assistant', tasks: 'Tasks', board: 'Board', literature: 'Literature', reader: 'Reader', palette: 'PalettePage', gallery: 'Gallery', treasures: 'Treasures', realspace: 'RealSpace', projects: 'Projects', pm: 'ResearchPM', submissions: 'Submissions', inspirations: 'Inspirations', achievements: 'Achievements', reports: 'Reports', github: 'Github', time: 'Time', dailyPlan: 'DailyPlan', fitness: 'Fitness', assetTrends: 'AssetTrends', financeRecords: 'FinanceRecords', resources: 'ResourceMeter', power: 'PowerMonitor', usage: 'UsageMonitor', originLayout: 'OriginLayout', watermark: 'WatermarkTool', settings: 'Settings', site: 'Site' };
    activePage.querySelector(':scope > .wb-load-error')?.remove();
    const resources = this.modules[page];
    const waiting = resources && resources.some(src => !this.scripts.has(src));
    if (waiting) activePage.setAttribute('aria-busy','true');
    try {
      if (resources) await Promise.all(resources.map(src => this.loadScript(src)));
      if (route !== this.routeId) return false;
      const fn = window[routers[page]];
      if (!fn || typeof fn.render !== 'function') throw new Error('页面组件尚未就绪，请重新打开');
      await fn.render();
      if (route !== this.routeId) return false;
      if (previousPage !== page) {
        main.scrollTop = this.pageScroll[page] || 0;
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          activePage.animate([{ opacity: .74 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
        }
      }
      window.WorkbenchFlow?.commit(page,options?.flowIndex);
      window.Assistant?.refreshResearchScope();
      return true;
    } catch (error) {
      if (route !== this.routeId) return false;
      console.error(`页面加载失败 (${page}):`, error);
      if (resources?.some(src => !this.scripts.has(src))) {
        const alert = document.createElement('div');
        alert.className = 'wb-load-error';
        alert.setAttribute('role','alert');
        const label = document.createElement('span');
        label.textContent = error.message;
        const button = document.createElement('button');
        button.className = 'btn'; button.type = 'button'; button.textContent = '重新加载';
        button.addEventListener('click', () => this.navigate(page), {once:true});
        alert.append(label,button);
        activePage.prepend(alert);
      } else this.toast(`页面加载失败：${error.message}`, 'error');
      return false;
    } finally {
      if (route === this.routeId || this.state.activePage !== page) activePage.removeAttribute('aria-busy');
    }
  },

  updateAiStatus() {
    return window.Assistant?.refreshModelLabel();
  },

  projectName(id) {
    const p = this.state.projectChoices?.find((x) => x.taskId === id) || this.state.projects.find((x) => x.id === id);
    return p ? p.name : null;
  }
};

/* ---------- 弹窗通用 ---------- */
const Modal = {
  open(elId) { document.getElementById(elId).classList.remove('hidden'); },
  close(elId) { document.getElementById(elId).classList.add('hidden'); }
};

/* 挂载到 window，供各模块使用 */
window.App = App;
window.Modal = Modal;

/*
 * 导航容器级事件委托
 * 脚本加载即绑定，不依赖 App.init() 完成（前置 await/异步失败不影响导航可用）。
 * 通过 closest() 命中 .nav-item，preventDefault 阻止 <a> 默认导航/刷新，
 * 再调用 App.navigate 切换功能区域。
 */
(function bindNav() {
  const nav = document.getElementById('nav');
  if (!nav) return;
  nav.addEventListener('click', (event) => {
    const item = event.target.closest('.nav-item');
    if (!item) return;
    event.preventDefault();
    let targetPage = item.dataset.page;
    if (targetPage === 'assetTrends') {
      try {
        const last = localStorage.getItem('research-workbench.money-tab');
        if (last === 'financeRecords' || last === 'assetTrends') targetPage = last;
      } catch (e) { /* ignore */ }
    }
    App.navigate(targetPage);
  });
  document.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-money-tab]');
    if (!tab) return;
    const target = tab.dataset.moneyTab;
    if (target === 'assetTrends' || target === 'financeRecords') App.navigate(target);
  });
})();

// 同步事件合并后只更新受影响页面。编辑过程保留待刷新标志，弹窗关闭或窗口恢复时补刷。
(function bindMobileSync() {
  const api = window.api?.workbenchSync;
  if (!api?.onDataChanged) return;
  const pages = {
    tasks: ['today','tasks','board','dailyPlan','projects','pm'],
    dailyPlans: ['today','tasks','board','dailyPlan','projects','pm'],
    inspirations: ['inspirations'],
    dailyFinances: ['financeRecords'], monthlyFinances: ['financeRecords']
  };
  const pending = new Set();
  let timer = 0, refreshing = false;
  function schedule(delay = 320) {
    clearTimeout(timer);
    if (pending.size && !document.hidden) timer = setTimeout(flush, delay);
  }
  const overlay = () => !!document.querySelector('.modal-mask:not(.hidden):not([hidden]), dialog[open], [aria-modal="true"]:not(.hidden):not([hidden]):not(dialog)');
  const editing = () => document.activeElement?.matches('input:not([type=button]):not([type=checkbox]), textarea, select, [contenteditable=true]');
  async function flush() {
    if (refreshing || !pending.size || document.hidden) return;
    const page = App.state.activePage;
    const affects = [...pending].some(key => !pages[key] || pages[key].includes(page));
    if (affects && (overlay() || editing())) return;
    refreshing = true;
    const batch = [...pending];
    pending.clear();
    let failed = false;
    try {
      if (affects) {
        if (page === 'board') window.Board?.invalidate();
        const ok = await App.navigate(page);
        if (!ok && App.state.activePage === page) {
          failed = true;
          batch.forEach(key => pending.add(key));
        }
      }
      if (!failed) App.toast('已同步手机端的改动', 'ok', 1800);
    } finally {
      refreshing = false;
      if (pending.size && !failed) schedule();
    }
  }
  api.onDataChanged(payload => { pending.add(payload?.domain || '*'); schedule(); });
  for (const event of ['visibilitychange','focusout','close','workbench:page']) {
    document.addEventListener(event, () => { if (pending.size) schedule(150); }, true);
  }
  const observer = new MutationObserver(() => { if (pending.size && !overlay()) schedule(150); });
  for (const el of document.querySelectorAll('.modal-mask, dialog, [aria-modal=true]')) {
    observer.observe(el, { attributes:true, attributeFilter:['hidden','open','class','aria-hidden'] });
  }
})();

// One local-midnight wake-up. If the computer was asleep, resume on focus without losing edits.
(function keepTodayCurrent() {
  let timer;
  function rollover() {
    clearTimeout(timer);
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate()+1, 0, 0, 1);
    timer = setTimeout(rollover, Math.max(1000, next.getTime()-now.getTime()));
    if (document.hidden || App.state.activePage!=='today' || !window.TodayResearch?.day ||
        TodayResearch.day===App.todayStr() || TodayResearch.mutating) return;
    const editing = document.activeElement?.matches('input,textarea,select,[contenteditable=true]');
    if (editing || document.querySelector('dialog[open],.modal-mask:not(.hidden)')) {
      clearTimeout(timer);
      timer=setTimeout(rollover,30000);
      return;
    }
    TodayResearch.view='agenda';
    TodayResearch.limit=8;
    TodayResearch.render().catch(e => App.toast(e.message,'error'));
  }
  window.addEventListener('focus',rollover);
  document.addEventListener('visibilitychange',rollover);
  rollover();
})();
