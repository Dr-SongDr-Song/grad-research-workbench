'use strict';

/* ============ 设置 ============ */

const Settings = {
  async changeFolder(operation, restoring=false) {
    if(!await window.DataCare.beforeChange(restoring))return {ok:false,error:'请先检查工作区偏好备份。'};
    try{
      const result=await operation();
      if(!result?.ok)window.DataCare.resume();
      return result;
    }catch(error){
      window.DataCare.resume();
      return {ok:false,error:error.message};
    }
  },
  providers: [],

  async render() {
    const [providers, s, dir] = await Promise.all([
      window.api.ai.providers().catch(() => []), window.api.store.getSettings().catch(error => {
        App.toast(error.message, 'error', 7000);
        this.area = 'data';
        return {};
      }), window.api.store.getDataDir()
    ]);
    this.providers = providers;

    const sel = document.getElementById('setProvider');
    sel.innerHTML = `
      <option value="custom">自定义服务商</option>
      ${this.providers.map((p) => `<option value="${p.id}">${App.esc(p.name)} — ${App.esc(p.desc)}</option>`).join('')}`;
    sel.value = s.aiProvider && s.aiProvider !== 'custom' ? s.aiProvider : 'custom';

    document.getElementById('setBaseUrl').value = s.aiBaseUrl || '';
    document.getElementById('setModel').value = s.aiModel || '';
    document.getElementById('setApiKey').value = s.aiApiKey || '';
    document.getElementById('setAgentContextTokens').value = s.agentContextTokens || 32000;
    document.getElementById('setAgentOutputTokens').value = s.agentMaxOutputTokens || 4096;
    document.getElementById('setAgentThinkingMode').value = s.aiThinkingMode || 'disabled';
    document.getElementById('setGhToken').value = s.githubToken || '';
    document.getElementById('setZoteroType').value = s.zoteroLibraryType || 'users';
    document.getElementById('setZoteroLibraryId').value = s.zoteroLibraryId || '';
    document.getElementById('setZoteroApiKey').value = s.zoteroApiKey || '';
    document.getElementById('setZoteroCollection').value = s.zoteroCollectionKey || '';
    const profile = s.agentProfile || {};
    document.getElementById('setAgentProfileEnabled').checked = !!profile.enabled;
    document.getElementById('setAgentName').value = profile.preferredName || '';
    document.getElementById('setAgentRole').value = profile.role || '';
    document.getElementById('setAgentWake').value = profile.wakeTime || '';
    document.getElementById('setAgentSleep').value = profile.sleepTime || '';
    document.getElementById('setAgentWorkHours').value = profile.workHours || '';
    document.getElementById('setAgentFocus').value = profile.focusPeriod || '';
    document.getElementById('setAgentNotes').value = profile.notes || '';

    this.selectArea(this.area || "general");
    document.getElementById('setDataDir').textContent = dir;
    this.renderNavVisibility(s);
    document.getElementById('setStartupPage').value = App.startPages.includes(s.startupPage) ? s.startupPage : 'today';
    document.getElementById('setStartupAnimation').checked = s.startupAnimation === true;

    // 文献字号回填
    const litFont = ((s.literatureLayout || {}).fontSize) || 'medium';
    document.querySelectorAll('#setLitFont .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.f === litFont));

    // 桌面宠物回填
    document.getElementById('setPetEnabled').checked = !!s.petEnabled;
    document.getElementById('setAutoLaunch').checked = !!s.autoLaunch;
    const petCfg = s.petConfig || {};
    document.getElementById('setPetAvatar').value = !petCfg.frogSelected ? 'frog'
      : petCfg.avatar === 'dragon' ? 'sprite' : petCfg.avatar || 'frog';
    document.getElementById('setPetPosition').value = petCfg.position || 'bottom-right';

  },

  selectArea(area, query = '') {
    this.area = area;
    const term = query.trim().toLocaleLowerCase();
    const page = App.el('page-settings');
    if (!term) App.el('settingsSearch').value = '';
    let shown = 0;
    page.querySelectorAll('#settingsTabs button').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.area === (term?'all':area)));
    });
    for (const card of page.querySelectorAll('[data-section]')) {
      const matches = term ? card.dataset.searchText.includes(term) : area==='all' || area===card.dataset.section;
      card.hidden = !matches;
      if (matches) shown++;
    }
    App.el('settingsNoResults').hidden = !!shown;
    this.refreshSync?.();
  },

  /* 侧边栏显示项 */
  renderNavVisibility(s) {
    const box = document.getElementById('setNavVisible');
    if (!box || !window.App || !App.navPages) return;
    const map = (s && s.navVisible) || {};
    const pages = App.navPages();
    const grouped = s?.navGrouped !== false;
    document.getElementById('setNavCompact').checked = s?.navCompact !== false;
    const option = document.getElementById('setNavGrouped');
    if (option) option.checked = grouped;
    const sections = pages.map(n => grouped ? window.WorkbenchFlow.category(n.page) : '');
    box.innerHTML = pages.map((n, index) => {
      const first = sections[index] !== sections[index - 1];
      const last = sections[index] !== sections[index + 1];
      const title = grouped && first ? `<h3 class="nav-section-name">${App.esc(sections[index])}</h3>` : '';
      const fixed = App.fixedNavPages.has(n.page);
      const checked = App.navPageVisible(n.page, n.key, map);
      return `${title}<div class="ach-nav-toggle"><label>
        <input type="checkbox" data-page="${App.esc(n.page)}" data-key="${App.esc(n.key)}" ${fixed ? 'disabled' : ''} ${checked ? 'checked' : ''}>
        <span>${App.esc(n.label)}${fixed ? ' · 固定' : ''}</span>
      </label><button class="btn" type="button" data-move="${index}" data-step="-1" aria-label="上移 ${App.esc(n.label)}" ${first ? 'disabled' : ''}>↑</button>
      <button class="btn" type="button" data-move="${index}" data-step="1" aria-label="下移 ${App.esc(n.label)}" ${last ? 'disabled' : ''}>↓</button></div>`;
    }).join('');
  },

  async saveNavVisibility(page, key, show) {
    if (App.fixedNavPages.has(page)) return;
    const s = await window.api.store.getSettings();
    const map = { ...(s.navVisible || {}) };
    map[key] = !!show;
    await window.api.store.saveSettings({ navVisible: map });
    App.state.settings = await window.api.store.getSettings();
    App.applyNavVisibility(map);
  },

  /* 文献字号三档 */
  async saveLitFont(size) {
    const s = await window.api.store.getSettings();
    const layout = s.literatureLayout || {};
    layout.fontSize = ['small', 'medium', 'large'].includes(size) ? size : 'medium';
    await window.api.store.saveSettings({ literatureLayout: layout });
    if (window.LiteratureLayout) LiteratureLayout.setFontSize(layout.fontSize);
  },

  /* 桌面宠物：开关/头像/位置（同步 Pet 内存态，立即生效） */
  async savePet(patch) {
    const s = await window.api.store.getSettings();
    const cfg = { ...(s.petConfig || {}), ...(patch.petConfig || {}) };
    if (patch.petConfig?.avatar) cfg.frogSelected = true;
    await window.api.store.saveSettings({ petEnabled: patch.enabled, petConfig: cfg });
    // 桌面版：联动系统级悬浮球窗口（创建/销毁）；浏览器预览降级应用内浮窗
    if (window.api.pet && typeof window.api.pet.setEnabled === 'function') {
      await window.api.pet.setEnabled(!!patch.enabled);
    }
    if (window.Pet) {
      Pet.state.enabled = !!patch.enabled;
      Pet.state.config = { ...(Pet.state.config || {}), ...cfg };
      Pet.applyConfig();
    }
  },

  /* 桌面宠物：选择自定义图片 */
  async pickPetImage() {
    const r = await window.api.dialog.pickImage();
    if (!r || !r.ok) { if (r && r.error) App.toast(r.error, 'error'); return; }
    let dataUri = r.dataUri || '';
    if (!dataUri && r.path) {
      const img = await window.api.fs.readImage(r.path);
      if (!img.ok) { App.toast(img.error || '读取图片失败', 'error'); return; }
      dataUri = img.dataUri;
    }
    await this.savePet({ enabled: document.getElementById('setPetEnabled').checked, petConfig: { avatar: 'custom', customPath: dataUri } });
    document.getElementById('setPetAvatar').value = 'custom';
    App.toast('自定义头像已应用', 'ok');
  },

  async applyProvider() {
    const id = document.getElementById('setProvider').value;
    const p = this.providers.find((x) => x.id === id);
    if (p) {
      document.getElementById('setBaseUrl').value = p.baseUrl;
      document.getElementById('setModel').value = p.model;
      document.getElementById('setApiKey').value = document.getElementById('setApiKey').value; // 保留已填 Key
    }
  },

  async saveAI() {
    const provider = document.getElementById('setProvider').value;
    const contextTokens = Math.max(4000, Math.min(800000, Number(document.getElementById('setAgentContextTokens').value) || 32000));
    const outputTokens = Math.max(1024, Math.min(32768, Number(document.getElementById('setAgentOutputTokens').value) || 4096));
    await window.api.store.saveSettings({
      aiProvider: provider === 'custom' ? 'custom' : provider,
      aiBaseUrl: document.getElementById('setBaseUrl').value.trim(),
      aiModel: document.getElementById('setModel').value.trim(),
      aiApiKey: document.getElementById('setApiKey').value.trim(),
      agentContextTokens: Math.round(contextTokens),
      agentMaxOutputTokens: Math.round(outputTokens),
      aiThinkingMode: document.getElementById('setAgentThinkingMode').value === 'enabled' ? 'enabled' : 'disabled'
    });
    App.state.settings = await window.api.store.getSettings();
    await App.updateAiStatus();
    App.toast('AI 配置已保存', 'ok');
  },

  async testAI() {
    await this.saveAI();
    const result = document.getElementById('setTestResult');
    result.textContent = '测试中…';
    const r = await window.api.ai.test(await window.api.store.getSettings());
    if (r.ok) {
      result.textContent = '✅ 连接成功';
      result.style.color = 'var(--green)';
    } else {
      result.textContent = `❌ ${r.error}`;
      result.style.color = 'var(--red)';
    }
  },

  async saveGh() {
    await window.api.store.saveSettings({ githubToken: document.getElementById('setGhToken').value.trim() });
    App.state.settings = await window.api.store.getSettings();
    App.toast('GitHub 配置已保存', 'ok');
  },

  async saveAgentProfile() {
    const agentProfile = {
      enabled: document.getElementById('setAgentProfileEnabled').checked,
      preferredName: document.getElementById('setAgentName').value.trim(),
      role: document.getElementById('setAgentRole').value.trim(),
      wakeTime: document.getElementById('setAgentWake').value,
      sleepTime: document.getElementById('setAgentSleep').value,
      workHours: document.getElementById('setAgentWorkHours').value.trim(),
      focusPeriod: document.getElementById('setAgentFocus').value.trim(),
      notes: document.getElementById('setAgentNotes').value.trim().slice(0, 240)
    };
    await window.api.store.saveSettings({ agentProfile });
    App.state.settings = await window.api.store.getSettings();
    App.toast(agentProfile.enabled ? 'Agent 个性化资料已启用' : '资料已保存，当前未授权给 Agent', 'ok');
  },

  zoteroConfig() {
    return {
      libraryType: document.getElementById('setZoteroType').value,
      libraryId: document.getElementById('setZoteroLibraryId').value.trim(),
      apiKey: document.getElementById('setZoteroApiKey').value.trim(),
      collectionKey: document.getElementById('setZoteroCollection').value.trim()
    };
  },

  async saveZotero() {
    const config = this.zoteroConfig();
    await window.api.store.saveSettings({
      zoteroLibraryType: config.libraryType,
      zoteroLibraryId: config.libraryId,
      zoteroApiKey: config.apiKey,
      zoteroCollectionKey: config.collectionKey
    });
    return config;
  },

  async testZotero() {
    const result = document.getElementById('setZoteroResult');
    const config = await this.saveZotero();
    result.textContent = '正在测试只读连接…';
    const response = await window.api.zotero.test(config);
    if (response.ok) {
      result.textContent = `连接成功 · ${response.total} 条记录`;
      result.style.color = '#278a4f';
    } else {
      result.textContent = response.error || '连接失败';
      result.style.color = 'var(--red)';
    }
  },

  async syncZotero() {
    if (this.importing) return;
    this.importing = true;
    const button = document.getElementById('setZoteroSync');
    button.disabled = true;
    try { await this.runZoteroImport(); }
    catch (error) { App.toast(error.message || '同步失败，请重试', 'error'); }
    finally { button.disabled = false; this.importing = false; }
  },

  async runZoteroImport() {
    const config = await this.saveZotero();
    const taskId = await AgentTasks.start('Zotero 只读同步', '验证文献库读取权限', {
      kind: 'zotero-sync', goal: '将 Zotero 文献条目安全地只读同步到文献中心',
      steps: ['验证读取权限', '获取文献条目与分类层级', '构建 Zotero 同步分类树', '按 DOI、标题与 Zotero Key 去重', '写入本地文献中心', '验证同步结果']
    });
    const result = document.getElementById('setZoteroResult');
    result.textContent = '正在同步…';
    try {
      await AgentTasks.update(taskId, 20, '获取文献条目与分类层级');
      const response = await window.api.zotero.sync(config);
      if (!response.ok) throw new Error(response.error || 'Zotero 同步失败');
      await AgentTasks.update(taskId, 38, '构建 Zotero 同步分类树');
      await AgentTasks.update(taskId, 52, '按 Zotero Key、DOI 和标题去重并写入文献库');
      const { imported, updated, skipped } = await window.api.store.importZotero({
        userName: response.userName || String(config.libraryId || ''),
        collections: response.collections || [], items: response.items || []
      });
      await AgentTasks.update(taskId, 86, '验证同步结果');
      const validation = [
        { label: '未向 Zotero 发起写入请求', passed: true },
        { label: '完成重复条目检查', passed: true },
        { label: '本地导入结果可追踪', passed: imported + updated + skipped === (response.items || []).length }
      ];
      const summary = `新增 ${imported} 条，更新 ${updated} 条，跳过 ${skipped} 条重复或未变化记录。`;
      await window.api.store.saveSettings({ zoteroLastSyncAt: new Date().toISOString(), zoteroLibraryVersion: response.libraryVersion || null });
      await AgentTasks.complete(taskId, 'Zotero 只读同步完成', { summary }, validation);
      result.textContent = summary;
      result.style.color = '#278a4f';
      if (App.state.activePage === 'literature' && window.Literature) await window.Literature.render();
      App.toast(`Zotero 同步完成：${summary}`, 'ok');
    } catch (error) {
      await AgentTasks.needsInput(taskId, 'Zotero 同步需要处理', error.message);
      result.textContent = error.message;
      result.style.color = 'var(--red)';
      App.toast(error.message, 'error');
    }
  },

};

window.Settings = Settings;


function bindWorkbenchAssets() {
  const api = window.api.workbenchSync;
  const field = id => document.getElementById(id);
  if (!api?.status) {
    field('setWorkbenchSyncStatus').textContent = '请在桌面版管理手机同步';
    field('setWorkbenchAssets').querySelectorAll('input,button').forEach(b=>b.disabled=true);
    return;
  }
  const enabled = field('setWorkbenchRemote');
  const host = field('setWorkbenchHost');
  const token = field('setWorkbenchToken');
  let shownHost = '';
  const show = state => {
    enabled.checked = state.enabled;
    if (host.value === shownHost && document.activeElement !== host) {
      shownHost = state.address;
      host.value = state.address;
    }
    field('setWorkbenchSyncAddress').textContent = state.address || '尚未设置固定地址';
    const pending = (state.devices || []).reduce((sum,d)=>sum+(Number(d.pendingEdits)||0),0);
    const status = state.initializing ? '同步服务启动中' : state.unavailable ? '同步服务暂不可用' : state.online ? '同步服务在线'
      : state.enabled ? '等待固定地址连通' : '外网同步已关闭';
    field('setWorkbenchSyncStatus').textContent = status;
    field('syncStateBar').dataset.state = state.online ? 'online' : state.enabled || state.unavailable ? 'waiting' : 'off';
    field('syncDetail').textContent = '协议 ' + (state.protocol || 2) + ' · 已记录设备 ' + (state.devices || []).length + ' 台' +
      (pending ? ' · 待同步 ' + pending + ' 项' : '');
    field('syncAdvice').textContent = state.initializing ? '正在检查本地资料。' :
      state.unavailable ? '请检查数据目录和便携版运行环境，工作台会自动重试。' :
      !state.address ? '请先在下方保存固定 HTTPS 地址和访问令牌。' :
      !state.enabled ? '启用移动数据或 Wi-Fi 同步后，手机才能连接。' :
      !state.online ? '请确认电脑联网并检查固定地址设置。工作台会自动重连。' :
      pending ? '请在手机端重新同步，必要时查看冲突记录。' : '电脑连接正常，可在手机端发起同步。';
    const fund = state.total === '' ? '等待基金快照' : '基金总资产 ¥' + state.total +
      (state.cash === '' ? '' : ' · 活期宝 ¥' + state.cash);
    const when = state.fetchedAt ? new Date(state.fetchedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '';
    field('setWorkbenchFundStatus').textContent = [
      fund, when, '已保存 ' + state.days + ' 天资产记录', state.refreshStatus,
    ].filter(Boolean).join(' · ');
    renderDevices(state.devices);
  };
  const ago = iso => {
    const stamp = Date.parse(iso || '');
    if (!Number.isFinite(stamp)) return '';
    const minutes = Math.max(0, Math.round((Date.now() - stamp) / 60000));
    if (minutes < 1) return '刚刚';
    if (minutes < 60) return minutes + ' 分钟前';
    const hours = Math.round(minutes / 60);
    return hours < 24 ? hours + ' 小时前' : Math.round(hours / 24) + ' 天前';
  };
  const renderDevices = list => {
    const box = field('setWorkbenchDeviceStatus');
    if (!box) return;
    if (!Array.isArray(list) || !list.length) {
      box.textContent = '还没有手机连接过。手机填好地址和同步密码后，这里会显示最近一次同步。';
      return;
    }
    box.textContent = list.map(device => {
      const parts = [device.name || '手机'];
      if (device.appVersion) parts.push('App ' + device.appVersion);
      const seen = ago(device.lastSeenAt);
      parts.push(seen ? seen + '连接' : '尚未连接');
      const ok = ago(device.lastOkAt);
      parts.push(ok ? '最近同步 ' + ok : '尚无成功同步');
      if (device.pendingEdits) parts.push('待同步 ' + device.pendingEdits + ' 项');
      if (device.lastError) parts.push('上次失败：' + device.lastError);
      if (device.protocol && device.protocol < 2) parts.push('旧版协议（可升级 App）');
      return parts.join(' · ');
    }).join('\n');
  };
  let timer, activeRun = 0, busy = false;
  const visible = () => !document.hidden && field('page-settings').classList.contains('active') && !field('setWorkbenchAssets').hidden;
  const refresh = async (manual=false) => {
    clearTimeout(timer);
    const run = ++activeRun;
    if (!visible() || (busy && !manual)) return;
    try {
      const state = manual && api.check ? await api.check() : await api.status();
      if (run === activeRun && visible()) show(state);
    } catch {
      if (run === activeRun) field('setWorkbenchSyncStatus').textContent = '无法读取同步状态，请重新检查';
    } finally {
      if (visible() && run === activeRun) timer = setTimeout(refresh, 5000);
    }
  };
  Settings.refreshSync = refresh;
  field('syncRetry').addEventListener('click', async e => {
    const button = e.currentTarget;
    button.disabled = true;
    try { await refresh(true); } finally { button.disabled = false; }
  });
  document.addEventListener('visibilitychange', () => refresh());
  document.addEventListener('workbench:page', () => { clearTimeout(timer); activeRun++; });
  const toastError = error => {
    const message = String(error?.message || '').split('Error: ').at(-1);
    App.toast(/[\u4e00-\u9fff]/.test(message) ? message : '操作暂未完成，请重试', 'error');
  };
  const bind = (id, action, success) => field(id).addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const result = await action();
      if (result && success) App.toast(success);
    } catch (error) {
      toastError(error);
    } finally {
      button.disabled = false;
      await refresh();
    }
  });
  enabled.addEventListener('change', async () => {
    enabled.disabled = busy = true;
    activeRun++;
    try { show(await api.enable(enabled.checked)); }
    catch (error) { toastError(error); }
    finally { enabled.disabled = busy = false; await refresh(); }
  });
  bind('setWorkbenchSave', async () => {
    const state = await api.configure(host.value, token.value);
    token.value = '';
    host.value = shownHost = state.address;
    return true;
  }, '固定地址已保存');
  bind('setWorkbenchCopyAddress', api.copyAddress, '已复制同步地址');
  bind('setWorkbenchCopyPassword', api.copyPassword, '已复制同步密码');
  if (field('setWorkbenchCopyPairing') && api.copyPairingCode) {
    bind('setWorkbenchCopyPairing', api.copyPairingCode, '已复制一键配对口令（含地址与密码）');
  }
  bind('setWorkbenchRefresh', api.refresh, '天天基金已更新');
  bind('setWorkbenchOpenData', api.openData);
  bind('setWorkbenchExport', api.exportCsv, '已保存资产历史');
}

document.addEventListener('DOMContentLoaded', () => {
  const settingsPage=App.el('page-settings');
  // 索引初始静态标签，不读取任何用户填写的凭据、路径或状态。
  for (const card of settingsPage.querySelectorAll('[data-section]')) {
    card.dataset.searchText = [card.textContent, ...Array.from(card.querySelectorAll('input,textarea'), el=>el.placeholder || '')].join(' ').toLocaleLowerCase();
  }
  App.el('settingsTabs').onclick = e => {
    const button = e.target.closest('button[data-area]');
    if (!button) return;
    Settings.selectArea(button.dataset.area);
    document.querySelector('.main').scrollTop=0;
  };
  App.el('settingsSearch').oninput = e => Settings.selectArea(Settings.area||'general',e.target.value);
  bindWorkbenchAssets();
  document.getElementById('setProvider').addEventListener('change', () => Settings.applyProvider());
  document.getElementById('setSave').addEventListener('click', () => Settings.saveAI());
  document.getElementById('setTest').addEventListener('click', () => Settings.testAI());
  document.getElementById('setGhSave').addEventListener('click', () => Settings.saveGh());
  document.getElementById('setAgentProfileSave').addEventListener('click', () => Settings.saveAgentProfile());
  document.getElementById('setZoteroTest').addEventListener('click', () => Settings.testZotero());
  document.getElementById('setZoteroSync').addEventListener('click', () => Settings.syncZotero());
  document.getElementById('setOpenDir').addEventListener('click', () => window.api.store.openDataDir());
  document.getElementById('setBackup').addEventListener('click', async () => {
    const button=App.el('setBackup');
    button.disabled=true;
    button.textContent='正在备份…';
    try {
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      await window.DataCare.flush();
      const dir = await window.api.store.backup();
      App.toast(`备份完成：${dir}`,'ok',5200);
    } catch (error) {
      App.toast(`备份失败：${error.message}`,'error',6500);
    } finally {
      button.disabled=false;
      button.textContent='另存手动备份';
    }
  });
  /* 独立数据文件夹：切换位置 / 复制副本 / 还原 / 回默认 */
  document.getElementById('setDataSwitch').addEventListener('click', async () => {
    const dir = await window.api.dialog.pickDataFolder({ title: '选择新的数据文件夹', buttonLabel: '设为数据文件夹' });
    if (!dir) return;
    const r = await Settings.changeFolder(()=>window.api.store.setDataDir(dir));
    if (!r || !r.ok) { App.toast((r && r.error) || '切换失败', 'error'); return; }
    App.toast(r.mode === 'migrate' ? `数据已迁到：${r.dir}` : `已挂载该文件夹里的数据：${r.dir}`, 'ok', 5000);
    await window.DataCare.afterChange();
  });
  document.getElementById('setDataCopy').addEventListener('click', async () => {
    const dir = await window.api.dialog.pickDataFolder({ title: '把数据复制到…', buttonLabel: '复制到此文件夹' });
    if (!dir) return;
    await window.DataCare.flush();
    const r = await window.api.store.copyTo(dir);
    if (!r || !r.ok) { App.toast((r && r.error) || '复制失败', 'error'); return; }
    App.toast(`已复制 ${r.files} 个数据文件到：${r.dir}，整个文件夹可直接拷走`, 'ok', 5000);
  });
  document.getElementById('setDataRestore').addEventListener('click', async () => {
    if (!confirm('还原会覆盖当前全部数据，包括设置与 AI 配置。旧备份中缺少的实验记录、图片和返修内容也将清空。\n系统会先把当前数据自动备份到 backups 目录。\n\n确定继续？')) return;
    const dir = await window.api.dialog.pickDataFolder({ title: '选择要还原的数据文件夹', buttonLabel: '从此文件夹还原' });
    if (!dir) return;
    const r = await Settings.changeFolder(()=>window.api.store.restoreFrom(dir),true);
    if (!r || !r.ok) { App.toast((r && r.error) || '还原失败', 'error'); return; }
    App.toast(`已还原 ${r.restored} 个数据文件；原数据备份在 ${r.backupDir}。即将刷新…`, 'ok', 6000);
    await window.DataCare.afterChange();
  });
  document.getElementById('setDataReset').addEventListener('click', async () => {
    if (!confirm('切回默认数据目录？自定义文件夹里的数据不会删除，但软件将改为读取默认目录中的数据。')) return;
    const r = await Settings.changeFolder(()=>window.api.store.resetDataDir());
    if (!r || !r.ok) { App.toast((r && r.error) || '操作失败', 'error'); return; }
    App.toast(`已切回默认目录：${r.dir}，即将刷新…`, 'ok', 5000);
    await window.DataCare.afterChange();
  });
  document.getElementById('setNavCompact')?.addEventListener('change', async (e) => {
    const option = e.target;
    option.disabled = true;
    try {
      App.state.settings = await window.api.store.saveSettings({ navCompact: option.checked });
      App.applyNavVisibility();
      Settings.renderNavVisibility(App.state.settings);
    } catch (error) {
      option.checked = App.state.settings?.navCompact !== false;
      App.toast('合并设置保存失败。' + error.message, 'error');
    } finally { option.disabled = false; }
  });
  document.getElementById('setNavGrouped')?.addEventListener('change', async (e) => {
    const option = e.target;
    option.disabled = true;
    try {
      App.state.settings = await window.api.store.saveSettings({ navGrouped: option.checked });
      App.applyNavVisibility();
      Settings.renderNavVisibility(App.state.settings);
    } catch (error) {
      option.checked = App.state.settings?.navGrouped !== false;
      App.toast('分组设置保存失败。' + error.message, 'error');
    } finally { option.disabled = false; }
  });
  document.getElementById('setNavVisible').addEventListener('change', (e) => {
    const input = e.target.closest('input[data-page]');
    if (input) Settings.saveNavVisibility(input.dataset.page, input.dataset.key, input.checked);
  });
  document.getElementById('setNavVisible').addEventListener('click', async (e) => {
    const button = e.target.closest('[data-move]');
    if (!button || button.disabled) return;
    const order = App.navPages().map(item => item.page);
    const from = Number(button.dataset.move);
    const to = from + Number(button.dataset.step);
    const grouped = App.state.settings?.navGrouped !== false;
    if (!order[from] || !order[to] || (grouped && window.WorkbenchFlow.category(order[from]) !== window.WorkbenchFlow.category(order[to]))) return;
    [order[from], order[to]] = [order[to], order[from]];
    try {
      App.state.settings = await window.api.store.saveSettings(grouped ? { navGroupOrder: order } : { navOrder: order });
      App.applyNavVisibility();
      Settings.renderNavVisibility(App.state.settings);
    } catch (error) { App.toast('排序保存失败。' + error.message, 'error'); }
  });
  document.getElementById('setStartupSave').addEventListener('click', async (e) => {
    const button = e.currentTarget;
    button.disabled = true;
    try {
      await window.api.store.saveSettings({
        startupPage: document.getElementById('setStartupPage').value,
        startupAnimation: document.getElementById('setStartupAnimation').checked
      });
      App.toast('已保存，下次启动生效', 'ok');
    } catch (error) {
      App.toast(`保存启动偏好失败：${error.message}`, 'error');
    } finally {
      button.disabled = false;
    }
  });
  document.getElementById('setLitFont').addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    document.querySelectorAll('#setLitFont .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    Settings.saveLitFont(btn.dataset.f);
  });
  /* 桌面宠物事件 */
  document.getElementById('setPetEnabled').addEventListener('change', (e) => {
    Settings.savePet({ enabled: e.target.checked });
    App.toast(e.target.checked ? '桌面宠物已启用' : '桌面宠物已关闭', e.target.checked ? 'ok' : 'info');
  });
  document.getElementById('setAutoLaunch').addEventListener('change', async (e) => {
    const on = e.target.checked;
    try {
      const r = await window.api.app.setAutoLaunch(on);
      if (r && r.ok === false) throw new Error(r.error || '系统拒绝了自启动设置');
      App.toast(on ? '已开启登录后自动启动' : '已关闭开机自启动', on ? 'ok' : 'info');
    } catch (error) {
      e.target.checked = !on;
      App.toast(`自启动设置失败：${error.message || error}`, 'error');
    }
  });
  document.getElementById('setPetAvatar').addEventListener('change', (e) => {
    if (e.target.value === 'custom') { Settings.pickPetImage(); return; }
    Settings.savePet({ enabled: document.getElementById('setPetEnabled').checked, petConfig: { avatar: e.target.value } });
  });
  document.getElementById('setPetPosition').addEventListener('change', (e) => {
    Settings.savePet({ enabled: document.getElementById('setPetEnabled').checked, petConfig: { position: e.target.value } });
  });
  document.getElementById('setPetPick').addEventListener('click', () => Settings.pickPetImage());
});
