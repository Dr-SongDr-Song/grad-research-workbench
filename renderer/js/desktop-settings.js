'use strict';
(() => {
  const api = window.api.desktop;
  const el = id => document.getElementById(id);
  function status(message) {
    el('deskStatus').textContent = message;
    el('stripStatus').textContent = message;
  }
  if (!api?.supported) {
    status('桌面组件仅支持 Windows 便携版。');
    return;
  }
  let sequence = 0, timer;
  function showRange(prefix, n) {
    const input = el(prefix+'Opacity');
    if (input !== document.activeElement) input.value = n;
    el(prefix+'Percent').textContent = input.value+'%';
  }
  function draw({stacks,strip}) {
    for (const id of ['deskEnabled','deskOpacity','deskLiquid','deskVisible']) el(id).disabled = !stacks.available;
    el('deskEnabled').checked = stacks.enabled;
    el('deskLiquid').checked = stacks.liquid;
    el('deskVisible').checked = stacks.visible;
    el('deskEdge').disabled = !stacks.available || !stacks.liquid;
    el('deskEdge').value = stacks.edge;
    el('deskManage').disabled = !stacks.enabled;
    showRange('desk',stacks.transparency);
    el('deskStatus').textContent = !stacks.available ? '缺少桌面叠放组件，请使用完整 Windows 便携包。'
      : !stacks.enabled ? '已关闭' : stacks.visible ? '运行中 · 桌面数据自动刷新' : '运行中 · 仅显示文件分区';
    for (const id of ['stripEnabled','stripOpacity','stripTheme','stripCompact','stripEdit']) el(id).disabled = !strip.available;
    el('stripEnabled').checked = strip.on;
    el('stripCompact').checked = strip.compact;
    el('stripTheme').value = strip.theme;
    showRange('strip',strip.transparency);
    const state = !strip.on ? '已关闭' : strip.visible ? '显示中 · '+strip.pages+' 页' : '正在等待任务栏空位';
    el('stripStatus').textContent = !strip.available ? '缺少任务栏组件，请使用完整 Windows 便携包。'
      : state+' · 已选 '+strip.ids.length+' 项';
  }
  function visible() {
    return !document.hidden && el('page-settings').classList.contains('active')
      && (!el('desktopStacks').hidden || !el('desktopStrip').hidden);
  }
  async function refresh(method='state',patch) {
    clearTimeout(timer);
    if (method === 'state' && !visible()) return;
    const request = ++sequence;
    try {
      const result = await api[method](patch);
      if (request === sequence) draw(result);
    } catch (e) {
      if (method !== 'state') {
        App.toast(e.message,'error');
        refresh();
      } else status('暂时无法加载桌面设置，请检查组件和配置文件。');
    } finally {
      if (visible() && request === sequence) timer=setTimeout(()=>refresh(),2500);
    }
  }
  for (const [id,section,key] of [
    ['deskEnabled','stacks','enabled'],['deskVisible','stacks','visible'],['deskLiquid','stacks','liquid'],
    ['deskEdge','stacks','edge'],['deskOpacity','stacks','transparency'],['stripEnabled','strip','on'],
    ['stripCompact','strip','compact'],['stripOpacity','strip','transparency'],['stripTheme','strip','theme']
  ]) {
    const input = el(id);
    input.onchange = () => {
      const value = input.type === 'checkbox' ? input.checked : key === 'theme' ? input.value : Number(input.value);
      refresh(section,{[key]:value});
    };
  }
  for (const prefix of ['desk','strip']) {
    const input = el(prefix+'Opacity');
    input.oninput = () => { el(prefix+'Percent').textContent = input.value+'%'; };
  }
  el('deskManage').onclick = ()=>refresh('manage');
  el('stripEdit').onclick = ()=>refresh('edit');
  api.onNavigate(async page=>{
    if (page === 'desktop') {
      window.Settings.area='desktop';
      await App.navigate('settings');
      el('desktopStacks').scrollIntoView({block:'nearest'});
    } else if (['resources','tasks','time','dailyPlan'].includes(page)) App.navigate(page);
  });
  const observer = new MutationObserver(()=>refresh());
  for (const id of ['desktopStacks','desktopStrip']) {
    observer.observe(el(id),{attributes:true,attributeFilter:['hidden']});
  }
  observer.observe(el('page-settings'),{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',()=>refresh());
  window.addEventListener('focus',()=>refresh());
  refresh();
})();
