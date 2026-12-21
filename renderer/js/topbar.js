'use strict';

/**
 * 顶栏模式交互（全部展开版）
 *
 * 布局由 css/topbar.css 把左侧栏改为顶部横向栏，所有入口直接显示、自然换行。
 * 这里只做两件事：
 *   1. 屏蔽原来的侧栏折叠（旧 localStorage 状态不再生效）
 *   2. 屏蔽分组折叠：所有分组始终保持展开，click 分组标题不再收起条目
 * 不新增按钮、不接管任何导航项，原有 DOM 与点击事件保持不变。
 */
(function bindTopbarNav() {
  const app = window.App;
  const nav = document.getElementById('nav');
  if (!app || !nav) return;

  function expandAllGroups() {
    nav.querySelectorAll('.nav-group').forEach((section) => {
      section.classList.remove('is-collapsed');
      const head = section.querySelector('.nav-group-head');
      if (head) {
        head.setAttribute('aria-expanded', 'true');
        head.setAttribute('tabindex', '-1');
        head.setAttribute('aria-hidden', 'true');
      }
    });
  }

  /* 顶栏没有展开/收起：清掉旧缓存留下的折叠态 */
  app.initSidebarToggle = function initSidebarToggle() {
    const sidebar = document.getElementById('sidebar');
    const root = document.querySelector('.app');
    if (sidebar) sidebar.classList.remove('collapsed');
    if (root) root.classList.remove('sidebar-collapsed');
  };

  /* 分组始终展开 */
  app.applyNavGroupState = function applyNavGroupState() {
    expandAllGroups();
  };
  app.setNavGroup = function setNavGroup() {
    expandAllGroups();
  };
  app.revealNavGroup = function revealNavGroup() {};

  /* 分组头在 initNavGroups 里创建后可能带折叠状态，初始化完成后再兜底一次 */
  const observer = new MutationObserver(() => {
    nav.querySelectorAll('.nav-group.is-collapsed').forEach((section) => section.classList.remove('is-collapsed'));
  });
  observer.observe(nav, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
})();
