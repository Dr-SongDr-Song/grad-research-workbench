'use strict';
(() => {
  // Group only visible entry points. The underlying page ids, permissions and order stay intact.
  const families = [
    ['条目与实验', ['pm','lab']],
    ['论文工具', ['reader','literature','inspirations','watermark']],
    ['投稿与返修', ['submissions','revisions','compare']],
    ['顶刊图库', ['gallery','palette','treasures']],
    ['财务与生活', ['assetTrends','financeRecords','cityCost']],
    ['系统监控', ['power','resources','usage']]
  ];
  const short = {reader:'阅读助手', watermark:'水印检测', compare:'版本对比', cityCost:'城市成本', assetTrends:'资产走势'};
  const byId = id => document.getElementById(id);
  const nav = byId('nav'), bar = byId('flowTop');
  const links = new Map([...nav.querySelectorAll('.nav-item')].map(el=>[el.dataset.page,el]));
  const grouped = new Map();
  const label = el=>el.querySelector('span:not(.nav-ico)');
  for (const el of links.values()) el.dataset.baseLabel = label(el).textContent.trim();
  const familyOf = page=>families.find(([,keys])=>keys.includes(page));
  const enabled = ()=>App.state.settings?.navCompact !== false;
  const primary = page=>(enabled() && familyOf(page)?.[1][0]) || page;
  const alias = page=>familyOf(page)?.[0] || '';
  const visible = el=>el && !el.hidden && !el.classList.contains('nav-hidden');
  const tabs = document.createElement('nav'), menu = document.createElement('nav');
  tabs.id = 'familyTabs';
  menu.id = 'familyMenu';
  menu.hidden = tabs.hidden = true;
  bar.querySelector('.flow-path').append(tabs);
  document.body.append(menu);
  let owner = null;
  function close(focus=false) {
    if (!owner) return;
    const prev = owner;
    owner = null;
    menu.hidden = true;
    menu.replaceChildren();
    prev.setAttribute('aria-expanded','false');
    if (focus) prev.focus({preventScroll:true});
  }
  function buttons(node, group, page) {
    node.setAttribute('aria-label',group.title);
    node.replaceChildren(...group.keys.map(key=>{
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.to = key;
      b.title = key === 'assetTrends' ? short[key] : links.get(key).dataset.baseLabel;
      b.textContent = (node === tabs && short[key]) || b.title;
      if (key === page) b.setAttribute('aria-current','page');
      b.onclick = () => {
        const fromMenu = node === menu;
        close();
        if (App.state.activePage !== key) App.navigate(key);
        if (fromMenu) tabs.querySelector('[aria-current]')?.focus({preventScroll:true});
      };
      return b;
    }));
  }
  function activate(page) {
    close();
    const group = grouped.get(page);
    const active = group?.head || links.get(page==='financeRecords'?'assetTrends':page);
    for (const el of links.values()) {
      const on = el===active && visible(el);
      el.classList.toggle('active',on);
      if (on) el.setAttribute('aria-current','page');
      else el.removeAttribute('aria-current');
    }
    const hadFocus = tabs.contains(document.activeElement);
    bar.classList.toggle('has-family',!!group);
    document.body.classList.toggle('family-money',!!group?.keys.includes('assetTrends'));
    tabs.hidden = !group;
    if (!group) return tabs.replaceChildren();
    buttons(tabs,group,page);
    const target = tabs.querySelector('[aria-current]');
    if (hadFocus) target?.focus({preventScroll:true});
    requestAnimationFrame(()=>{ if (target?.isConnected && tabs.scrollWidth>tabs.clientWidth) tabs.scrollLeft = target.offsetLeft - (tabs.clientWidth-target.offsetWidth)/2; });
  }
  function project() {
    close();
    grouped.clear();
    nav.classList.toggle('compact-nav',enabled());
    for (const el of links.values()) {
      label(el).textContent = el.title = el.dataset.baseLabel;
      el.setAttribute('aria-label',el.dataset.baseLabel);
      if (!el.dataset.family) continue;
      delete el.dataset.family;
      el.removeAttribute('aria-controls');
      el.removeAttribute('aria-expanded');
      el.removeAttribute('aria-keyshortcuts');
      el.querySelector('.family-open')?.remove();
    }
    const prefs = App.state.settings || {};
    const saved = prefs.navGrouped === false ? prefs.navOrder : prefs.navGroupOrder;
    if (enabled()) for (const [name,all] of families) {
      // Old orders often omit pages added after a user's last edit.
      // Apply a deliberate full order, and otherwise keep the normal entry point.
      const pages = all.filter(k=>k!=='financeRecords');
      if (Array.isArray(saved) && pages.every(k=>saved.includes(k))) {
        pages.sort((a,b)=>saved.indexOf(a)-saved.indexOf(b));
      }
      const keys = pages.filter(key=>visible(links.get(key)));
      if (keys.includes('assetTrends')) keys.splice(keys.indexOf('assetTrends')+1,0,'financeRecords');
      const title = all.includes('gallery') && !keys.includes('gallery') ? '配色与收藏' : name;
      if (keys.length<2 || (keys.includes('assetTrends') && !keys.includes('cityCost'))) continue;
      const head = links.get(keys[0]), group = {head,title,keys};
      for (const key of keys) {
        grouped.set(key,group);
        if (links.get(key)!==head) links.get(key).classList.add('nav-hidden');
      }
      label(head).textContent = title;
      head.dataset.family = title;
      head.setAttribute('aria-label',title);
      head.setAttribute('aria-controls','familyMenu');
      head.setAttribute('aria-expanded','false');
      head.setAttribute('aria-keyshortcuts','ArrowRight');
      head.title = title+' · '+keys.map(k=>links.get(k).dataset.baseLabel).join(' / ')+'\n按 → 或右键选择功能';
      const arrow = document.createElement('span');
      arrow.className = 'family-open';
      arrow.setAttribute('aria-hidden','true');
      arrow.title = '展开'+title;
      head.append(arrow);
    }
    activate(App.state.activePage);
  }
  function choose(e) {
    const anchor = e.target.closest('.nav-item[data-family]');
    if (!anchor || (e.type==='keydown' && (e.key!=='ArrowRight' || e.altKey || e.ctrlKey || e.metaKey))) return;
    if (e.type==='click' && !e.target.closest('.family-open')) return;
    e.preventDefault();
    e.stopPropagation();
    if (owner===anchor) return close(true);
    close();
    owner = anchor;
    owner.setAttribute('aria-expanded','true');
    byId('railHint').hidden = true;
    const group = grouped.get(owner.dataset.page);
    buttons(menu,group,App.state.activePage);
    menu.hidden = false;
    menu.style.left = Math.round(byId('sidebar').getBoundingClientRect().right+5)+'px';
    menu.style.top = Math.max(8,Math.min(owner.getBoundingClientRect().top-6,innerHeight-menu.offsetHeight-8))+'px';
    (menu.querySelector('[aria-current]') || menu.firstChild).focus({preventScroll:true});
  }
  for (const type of ['click','contextmenu','keydown']) nav.addEventListener(type,choose,true);
  menu.addEventListener('keydown',e=>{
    if (['Escape','ArrowLeft'].includes(e.key) && !e.altKey) {
      e.preventDefault();e.stopPropagation();close(true);
    } else if (['ArrowDown','ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const list = [...menu.children], n = list.indexOf(document.activeElement);
      list[(n+list.length+(e.key==='ArrowDown'?1:-1))%list.length].focus();
    }
  });
  const dismiss=e=>{ if (owner && !owner.contains(e.target) && !menu.contains(e.target)) close(); };
  for (const type of ['pointerdown','focusin','click']) document.addEventListener(type,dismiss,true);
  nav.addEventListener('scroll',()=>close(),{passive:true});
  window.addEventListener('resize',()=>close());
  window.CompactNav = {project,activate,primary,alias};
})();
