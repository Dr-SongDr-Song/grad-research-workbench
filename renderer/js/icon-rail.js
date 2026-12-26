window.App.initSidebarToggle = function () {
  document.querySelectorAll('#nav .nav-item').forEach(item => {
    const label = item.querySelector('span:not(.nav-ico)')?.textContent.trim() || item.title || item.dataset.page;
    item.title = label;
    item.setAttribute('aria-label', label);
  });
  const toggle = document.getElementById('railLabels');
  const nav = document.getElementById('nav');
  const rail = document.getElementById('sidebar');
  const roomy=matchMedia('(min-width: 1260px)');
  let saved=null;
  try { saved=localStorage.getItem('workbench.nav-labels'); } catch {}
  let expanded=saved===null?roomy.matches:saved==='1';
  roomy.addEventListener('change',()=>{
    if (saved!==null) return;
    expanded=roomy.matches; apply();
    requestAnimationFrame(()=>nav.querySelector('[aria-current=page]')?.scrollIntoView({block:'nearest'}));
  });
  function apply() {
    rail.classList.toggle('rail-wide', expanded);
    rail.parentElement.classList.toggle('rail-wide', expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.title = expanded ? '收起名称' : '显示名称';
    toggle.setAttribute('aria-label', toggle.title);
  }
  apply();
  toggle.onclick = () => {
    expanded = !expanded;
    saved=expanded?'1':'0';
    apply();
    try { localStorage.setItem('workbench.nav-labels', expanded ? '1' : '0'); } catch {}
    requestAnimationFrame(() => {
      nav.querySelector('[aria-current=page]')?.scrollIntoView({block:'nearest'});
      window.dispatchEvent(new Event('resize'));
    });
  };
  document.querySelector('#railSearch span').textContent='条目与文件';
  document.getElementById('railSearch').onclick = () => ResearchQuick.open().catch(e => App.toast(e.message,'error'));
  const label = document.createElement('div');
  label.id = 'railHint';
  label.hidden = true;
  label.setAttribute('aria-hidden','true');
  document.body.append(label);
  function hint(e) {
    const item = e.target.closest('.nav-item');
    if (!item || expanded) return;
    const bounds = item.getBoundingClientRect();
    label.textContent = item.getAttribute('aria-label');
    label.style.top = (bounds.top + bounds.height / 2) + 'px';
    label.hidden = false;
  }
  for (const type of ['pointerover', 'focusin']) nav.addEventListener(type, hint);
  for (const type of ['pointerout','focusout','scroll','click']) nav.addEventListener(type, () => { label.hidden = true; });
  document.getElementById('agentTaskCard').title = '后台任务';
  document.getElementById('appRestartBtn').setAttribute('aria-label','重启科研工作台');
};

(() => {
  const icons = {
    lab:['#087b73','M9 3v6l-6 10a1.3 1.3 0 0 0 1.2 2h15.6a1.3 1.3 0 0 0 1.2-2L15 9V3Z','M7 3h10M7 13h10M10 17h1M14 15h1'],
    revisions:['#9c5d15','M5 3h13a1 1 0 0 1 1 1v5M15 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1','M8 8h7M8 12h4M12 18l.6-3L19 8.6l3 3-6.4 6.3L12 18Z'],
    compare:['#5946b7','M3 3h12v15H3Z','M9 19v2h12V6h-4M6 7h6M9 5v4M6 13h6M18 10v7'],
    cityCost:['#087c87','M12 22Q4 14 4 9a8 8 0 1 1 16 0Q20 14 12 22Z','M8 9l4-4 4 4M9 8v5h6V8'],
    today:['#c05b06','M5 17a7 7 0 0 1 14 0Z','M2 17h20M6 21h12M12 2v3M3 8l2 2M21 8l-2 2'],
    tasks:['#16805a','M4 4h16v17H4Z','M8 2v4M16 2v4M4 9h16M8 15l3 3 5-6'],
    pm:['#2964cb','M3 6h7l2 3h9v11H3Z','M7 13h10M7 16h6'],
    submissions:['#087a9e','M2 10 22 2 15 22 11 14Z','M11 14 22 2'],
    assistant:['#7940d6','M10 2Q11 10 19 11Q11 12 10 21Q9 12 1 11Q9 10 10 2Z','M19 2v5M16.5 4.5h5M19 16v6M16 19h6'],
    reader:['#275ac2','M3 3h13v7a6 6 0 0 0-6 10H3Z','M6 7h7M6 11h3M20 15a5 5 0 1 1-10 0 5 5 0 1 1 10 0M19 19l3 3'],
    palette:['#087c74','M12 3a9 9 0 1 0 0 18c2 0 3-2 2-4s0-4 3-4h1a3 3 0 0 0 3-3c0-4-4-7-9-7z','M7 11h.4M10 7h.4M15 7h.4'],
    treasures:['#0e8b81','M5 4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v17l-7-4-7 4Z','M9 9h6M12 6v6'],
    gallery:['#c03576','M2 5h20v15H2Z','M3 18l6-6 4 4 3-3 5 5M18 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0'],
    inspirations:['#b87000','M9 17C9 14 5 14 5 9a7 7 0 1 1 14 0c0 5-4 5-4 8Z','M9 20h6M11 23h2M12 17v-6l-2-2M12 11l2-2'],
    originLayout:['#bd4426','M3 3h8v8H3ZM14 3h7v8h-7ZM3 14h8v7H3Z','M14 21v-3M17.5 21v-7M21 21v-5'],
    watermark:['#087d89','M12 3C10 7 6 11 6 14a6 6 0 1 0 12 0c0-3-4-7-6-11Z','M2 7V2h5M17 2h5v5M2 17v5h5M17 22h5v-5M9 14q0 3 3 3'],
    realspace:['#6552cc','M2 7 12 2 22 7V17L12 22 2 17Z','M2 7l10 5 10-5M12 12v10M7 5l10 5'],
    graduation:['#304c99','M1 9 12 3 23 9 12 15Z','M5 12v5q7 6 14 0v-5M22 10v8'],
    achievements:['#bc6b00','M6 3h12v6a6 6 0 0 1-12 0Z','M6 5H2q0 7 5 7M18 5h4q0 7-5 7M12 15v5M7 21h10'],
    site:['#007d95','M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z','M2 12h20M12 2q-9 10 0 20 9-10 0-20'],
    assetTrends:['#08784d','M3 6h17v15H3ZM3 6l14-4v4','M21 11h-7a2.5 2.5 0 0 0 0 5h7ZM15 13.5h.3'],
    power:['#cf4912','M14 1 3 14h8l-1 9 11-14h-8Z'],
    resources:['#007e73','M3 3h18v18H3Z','M7 16v-5M12 16V7M17 16v-3'],
    usage:['#1764b0','M2 3h20v14H2Z','M5 11h3l2-5 4 8 2-5 1 2h2M12 17v4M8 21h8'],
    settings:['#475569','M12 2 21 7v10l-9 5-9-5V7Z','M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0']
  };
  for (const item of document.querySelectorAll('#nav .nav-item')) {
    const holder=item.querySelector('.nav-ico'), data=icons[item.dataset.page];
    if (!holder) continue;
    item.style.setProperty('--rail-color',data?.[0] || '#3861a0');
    if (!data) continue;
    const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    for (const [k,v] of Object.entries({stroke:'currentColor','stroke-width':'1.9','stroke-linejoin':'round','stroke-linecap':'round'})) svg.setAttribute(k,v);
    data.slice(1).forEach((d,i)=>{
      const p=document.createElementNS(ns,'path');
      p.setAttribute('d',d); p.setAttribute('fill',i?'none':'currentColor');
      p.setAttribute('fill-opacity',data.length===2?'0.85':'0.23');
      svg.append(p);
    });
    holder.replaceChildren(svg);
  }
})();
