'use strict';

/* ============ 个人成果 ============ */

const Achievements = {
  current: [],
  goals: [],
  focusId: null,
  editingId: null,
  editingRecord: null,
  fileBusy: false,
  uploaded: new Set(),
  detachedFiles: [],
  pendingFiles: [],
  projectId: null,
  filterType: '',
  filterYear: '',

  typeLabels: {
    journal: '期刊论文',
    conference: '会议论文',
    patent: '专利',
    software: '软件著作权',
    award: '奖项',
    scholarship: '奖学金',
    certificate: '证书',
    project: '科研项目',
    talk: '学术报告',
    thesis: '学位论文',
    other: '其他'
  },
  roleLabels: {
    first: '第一作者',
    cofirst: '共同一作',
    corresponding: '通讯作者',
    lead: '负责人',
    participant: '参与',
    other: '其他'
  },

  el(id) { return document.getElementById(id); },

  async render() {
    [this.current, App.state.projects, this.goals, App.state.settings] = await Promise.all([
      window.api.store.list('achievements'), window.api.store.list('projects'),window.api.store.list('honorGoals'),window.api.store.getSettings()
    ]);
    // Preserve draft text and new uploads if a material was restored while editing.
    const before=this.editingRecord;
    const live=before && this.current.find(row=>row.id===before.id);
    if (live && before.updatedAt!==live.updatedAt) {
      const fields=['title','type','date','authors','role','level','venue','link','note','projectId','projectKey','submissionId','wallName','pinned','goalId','wallCategory','wallTier'];
      if (fields.every(key=>before[key]===live[key])) {
        const saved=Array.isArray(live.files)?live.files:[];
        const known=new Set([...(before.files||[]),...saved].map(file=>file.stored));
        this.pendingFiles=[...saved,...this.pendingFiles.filter(file=>!known.has(file.stored))];
        this.editingRecord=live;
        this.renderPendingFiles();
      }
    }
    await window.HonorLinks?.reload();
    HonorWall.draw();
    if (this.el('honorDialog').open && !this.el('honorFeed').hidden) {
      this.fillFilters();
      this.renderList();
    }
  },

  /* 筛选改成平铺标签：不用展开下拉，点一下就生效，也不会盖住下面的成果列表。 */
  fillFilters() {
    const chip = (value, label, active) =>
      `<button type="button" class="ach-chip${active ? ' active' : ''}" data-value="${App.esc(value)}" aria-pressed="${active}">${App.esc(label)}</button>`;

    const types = [['', '全部'], ...Object.entries(this.typeLabels)];
    if (!types.some(([v]) => v === this.filterType)) this.filterType = '';
    this.el('achTypeChips').innerHTML = types
      .map(([v, label]) => chip(v, label, this.filterType === v)).join('');

    const years = [...new Set(this.current
      .map((a) => String(a.date || '').slice(0, 4))
      .filter((y) => /^\d{4}$/.test(y)))].sort().reverse();
    if (this.filterYear && !years.includes(this.filterYear)) this.filterYear = '';
    const yearItems = [['', '全部'], ...years.map((y) => [y, `${y} 年`])];
    this.el('achYearChips').innerHTML = yearItems
      .map(([v, label]) => chip(v, label, this.filterYear === v)).join('');
  },

  filtered() {
    const keyword = (this.el('achSearch').value || '').trim().toLowerCase();
    const type = this.filterType;
    const year = this.filterYear;
    return this.current.filter((a) => {
      if (type && HonorMap.type(a) !== type) return false;
      if (year && String(a.date || '').slice(0, 4) !== year) return false;
      if (keyword) {
        const haystack = `${a.wallName || ''} ${a.title || ''} ${a.authors || ''} ${a.venue || ''} ${a.level || ''} ${a.note || ''} ${this.typeLabels[HonorMap.type(a)] || ''} ${HonorMap.locate(a).label}`.toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      return true;
    }).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  },

  renderList() {
    const items = this.focusId ? this.current.filter(row=>row.id===this.focusId) : this.filtered();
    this.el('achCount').textContent = `${items.length} 条记录`;
    const list = this.el('achList');
    if (!items.length) {
      list.innerHTML = '<div class="empty-tip ach-empty">没有符合条件的成果</div>';
      return;
    }
    list.innerHTML = items.map((a) => {
      const typeLabel = this.typeLabels[HonorMap.type(a)] || this.typeLabels.other;
      const paper = HonorMap.category(a)==='paper';
      const roleLabel = paper && a.role==='other' ? '其他作者' : this.roleLabels[a.role] || '';
      const meta = [
        a.authors ? `<span>作者 / 完成人：${App.esc(a.authors)}</span>` : '',
        a.venue ? `<span>${App.esc(a.venue)}</span>` : '',
        a.level && a.level!==a.venue ? `<span>${App.esc(a.level)}</span>` : ''
      ].filter(Boolean).join('');
      const link = /^https?:\/\//i.test(String(a.link || ''))
        ? `<button class="ach-link" data-act="link" data-url="${App.esc(a.link)}">打开链接 ↗</button>` : '';
      const files = Array.isArray(a.files) ? a.files : [];
      const project = App.state.projects.find((item) => item.id === a.projectId);
      const delivery = (project?.assets || []).filter((asset) => asset.final);
      const filesHtml = files.length
        ? `<div class="ach-item-files"><span class="ach-files-label">证明材料</span>${files.map((f) => `<button class="ach-item-file" data-act="file" data-stored="${App.esc(f.stored)}" title="点击用系统默认程序打开">${App.esc(f.name)}</button>`).join('')}</div>`
        : '';
      return `
        <article class="ach-item" data-id="${App.esc(a.id)}">
          <div class="ach-item-head">
            <span class="ach-type" data-type="${App.esc(HonorMap.type(a))}">${App.esc(typeLabel)}</span>
            ${roleLabel ? `<span class="ach-role" data-role="${paper?HonorMap.paperRole(a):''}">${App.esc(roleLabel)}</span>` : ''}
            <time>${App.esc(a.date || '日期未填')}</time>
          </div>
          <h3>${App.esc(a.title || '未命名成果')}</h3>
          ${meta ? `<div class="ach-meta">${meta}</div>` : ''}
          ${this.focusId ? HonorWall.goalNote(a) : ''}
          ${a.note ? `<p class="ach-note-text">${App.esc(a.note)}</p>` : ''}
          ${filesHtml}
          ${project ? `<div class="ach-item-files"><button class="ach-item-file" type="button" data-act="project" data-project="${App.esc(project.id)}">来源项目 · ${App.esc(project.name)}</button>
            ${delivery.map((asset) => `<button class="ach-item-file" type="button" data-act="delivery" data-project="${App.esc(project.id)}" data-asset="${App.esc(asset.id)}">${App.esc(asset.name)}</button>`).join('')}</div>` : ''}
          <footer>
            ${a.link ? `<span class="ach-link-text">${link || App.esc(a.link)}</span>` : '<span></span>'}
            <span class="ach-actions">
              <button class="icon-btn" data-act="edit" title="编辑">编辑</button>
              <button class="icon-btn" data-act="delete" title="将成果及其材料移入回收站">移入回收站</button>
            </span>
          </footer>
        </article>`;
    }).join('');
  },

  formPayload() {
    return {
      title: this.el('achTitle').value.trim(),
      wallName: this.el('achAlias').value.trim(),
      pinned: this.el('achPin').checked,
      goalId: this.el('achGoal').value || null,
      ...HonorMap.placement(this.el('achType').value,this.el('achTier').value),
      date: this.el('achDate').value,
      authors: this.el('achAuthors').value.trim(),
      role: this.el('achRole').value,
      level: this.el('achLevel').value.trim(),
      venue: this.el('achVenue').value.trim(),
      link: this.el('achLink').value.trim(),
      note: this.el('achNote').value.trim(),
      files: this.pendingFiles.slice(),
      projectId: this.projectId,
      ...window.HonorLinks?.fields()
    };
  },

  resetForm() {
    this.editingId = null;
    this.editingRecord = null;
    this.detachedFiles = [];
    this.pendingFiles = [];
    this.projectId = null;
    ['achTitle', 'achAlias', 'achDate', 'achAuthors', 'achLevel', 'achVenue', 'achLink', 'achNote'].forEach((id) => { this.el(id).value = ''; });
    this.el('achType').value = 'journal';
    this.el('achRole').value = '';
    this.el('achOldDate').hidden=true;
    this.el('achPin').checked=false;
    this.el('achMore').open=false;
    this.el('achGoal').replaceChildren();
    this.el('achFormTitle').textContent = '记录成果';
    this.el('achSave').textContent = '保存成果';
    this.renderPendingFiles();
  },

  fromProject(project) {
    const existing = this.current.find((item) => item.projectId === project.id);
    if (existing) { this.startEdit(existing.id); return; }
    this.resetForm();
    this.projectId = project.id;
    this.el('achTitle').value = project.name;
    this.el('achDate').value = project.deliveredOn || '';
    this.el('achType').value = project.type === 'paper' || project.type === 'revision' ? 'journal' : project.type === 'slides' ? 'talk' : 'project';
    this.el('achNote').value = project.description || '';
    HonorWall.compose();
    this.el('achTitle').focus();
  },

  async save() {
    if (this.fileBusy) return;
    const payload = this.formPayload();
    if (!payload.title) {
      HonorWall.notice('请填写成果名称', 'error');
      this.el('achTitle').focus();
      return;
    }
    this.fileBusy=true;
    try {
      const after=HonorWall.afterSave();
      let result;
      if (this.editingId) {
        // Leave untouched legacy fields (including year-only dates) exactly as imported.
        const changed=Object.fromEntries(Object.entries(payload).filter(([k,v])=>
          k==='files'?JSON.stringify(v)!==JSON.stringify(this.editingRecord.files||[]):
          v!==this.initialFields[k]||(['wallTier','wallCategory'].includes(k)&&this.initialFields.type!==payload.type)));
        const updated=await window.api.store.update('achievements',this.editingId,changed,{updatedAt:this.editingRecord?.updatedAt || null});
        result=updated;
        if (!updated) throw new Error('成果已不在列表中，请先从回收站恢复。');
      } else {
        const created=await window.api.store.create('achievements', payload);
        result=created;
      }
      await this.cleanUploads(payload.files);
      this.resetForm();
      HonorWall.close();
      HonorWall.focusRow(result);
      await this.render();
      after();
    } catch (error) { HonorWall.notice(error.message,'error'); }
    finally { this.fileBusy=false; }
  },

  startEdit(id) {
    if (this.fileBusy) return;
    const a = this.current.find((x) => x.id === id);
    if (!a) return;
    this.editingId = id;
    this.editingRecord = a;
    this.detachedFiles = [];
    this.projectId = a.projectId || null;
    this.el('achTitle').value = a.title || '';
    this.el('achAlias').value=a.wallName||'';
    this.el('achPin').checked=!!a.pinned;
    this.el('achMore').open=false;
    this.el('achType').value = this.typeLabels[HonorMap.type(a)] ? HonorMap.type(a) : 'other';
    this.el('achDate').value = /^\d{4}-\d\d-\d\d$/.test(a.date)?a.date:'';
    this.el('achOldDate').hidden=!a.date||!!this.el('achDate').value;
    this.el('achOldDate').textContent=`留空保留原日期 ${a.date||''}`;
    this.el('achAuthors').value = a.authors || '';
    this.el('achRole').value = this.roleLabels[a.role] ? a.role : '';
    this.el('achLevel').value = a.level || '';
    this.el('achVenue').value = a.venue || '';
    this.el('achLink').value = a.link || '';
    this.el('achNote').value = a.note || '';
    this.pendingFiles = Array.isArray(a.files) ? a.files.slice() : [];
    this.renderPendingFiles();
    this.el('achFormTitle').textContent = '编辑成果';
    this.el('achSave').textContent = '保存修改';
    HonorWall.compose(a.goalId,a.wallTier);
    this.initialFields=this.formPayload();
    this.el('achTitle').focus();
  },

  async remove(id) {
    const row=this.current.find(a=>a.id===id);
    if (!row || this.fileBusy) return;
    const warning=this.editingId===id?'本次未保存的修改不会写入回收站。':'';
    if (!confirm(`将成果「${row.title}」移入回收站？证明材料会保留，恢复后可继续查看。${warning}`)) return;
    this.fileBusy=true;
    try {
      const removed=await window.api.store.remove('achievements',id,{updatedAt:row.updatedAt || null});
      if (!removed) throw new Error('成果已变更，请刷新列表。');
      if (this.editingId===id) this.resetForm();
      if(this.focusId) HonorWall.close();
      HonorWall.notice('成果已移入回收站。','ok');
      await this.render();
    } catch (error) { HonorWall.notice(error.message,'error'); }
    finally { this.fileBusy=false; }
  },

  /* ---------- 证明材料 ---------- */
  async cleanUploads(saved){
    // Only discard our unsaved copies. The store also protects live and recycled files.
    const unused=[...this.uploaded].filter(path=>!saved.some(f=>f.stored===path));
    this.uploaded.clear();
    const results=await Promise.allSettled(unused.map(path=>window.api.ach.removeFile(path)));
    if(results.some(r=>r.status==='rejected'||!r.value?.ok))App.toast('部分未使用的材料副本仍保留在数据文件夹中。','error');
  },

  async addFiles() {
    if (this.fileBusy) return;
    this.fileBusy=true;
    try {
      const paths = await window.api.dialog.pickAchievementFiles();
      if (!paths || !paths.length) return;
      const r = await window.api.ach.addFiles(paths);
      if (!r || !r.ok) { HonorWall.notice((r && r.error) || '上传失败', 'error'); return; }
      for(const file of r.files)this.uploaded.add(file.stored);
      this.pendingFiles.push(...r.files);
      this.renderPendingFiles();
      HonorWall.notice(`已添加 ${r.files.length} 个证明材料`, 'ok');
    } catch(error) { HonorWall.notice(error.message,'error'); }
    finally { this.fileBusy=false; }
  },

  fmtSize(n) {
    const v = Number(n) || 0;
    return v >= 1048576 ? `${(v / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(v / 1024))} KB`;
  },

  renderPendingFiles() {
    const box = this.el('achPendingFiles');
    this.el('achFilesCount').textContent = this.pendingFiles.length ? `${this.pendingFiles.length} 个文件` : '未添加';
    box.innerHTML = this.pendingFiles.map((f) => `
      <div class="ach-file-chip" data-stored="${App.esc(f.stored)}">
        <button class="ach-file-name" data-act="open" title="${App.esc(f.name)}">${App.esc(f.name)}</button>
        <span class="ach-file-size">${this.fmtSize(f.size)}</span>
        <button class="ach-file-del" data-act="del" title="移除材料" aria-label="移除 ${App.esc(f.name)}">×</button>
      </div>`).join('') + this.detachedFiles.map(f=>`
      <div class="ach-file-chip" data-stored="${App.esc(f.stored)}">
        <span class="ach-file-name">${App.esc(f.name)}</span>
        <button type="button" class="btn btn-xs" data-act="undo">撤销移除</button>
      </div>`).join('');
  },

  async removePendingFile(stored) {
    const file=this.pendingFiles.find(f=>f.stored===stored);
    if (!file || this.fileBusy) return;
    const row=this.editingRecord;
    const index=Array.isArray(row?.files)?row.files.findIndex(f=>f.stored===stored):-1;
    // New uploads are still part of the draft. Never remove their physical files.
    if (index<0) {
      this.detachedFiles.push(file);
      this.pendingFiles=this.pendingFiles.filter(f=>f!==file);
      this.renderPendingFiles();
      return;
    }
    if (!confirm(`现在将证明材料「${file.name}」移入回收站？文件会保留，本次操作立即生效。`)) return;
    this.fileBusy=true;
    try {
      const result=await window.api.bin.move({domain:'achievements',kind:'item',record:row,field:'files',index});
      if (!result?.ok || !result.record) throw new Error(result?.error || '材料未移入回收站。');
      this.current=this.current.map(a=>a.id===row.id?result.record:a);
      if (this.editingRecord===row) {
        this.editingRecord=result.record;
        this.pendingFiles=this.pendingFiles.filter(f=>f!==file);
        this.renderPendingFiles();
      }
      this.renderList();
      HonorWall.notice('证明材料已移入回收站。','ok');
    } catch (error) { HonorWall.notice(error.message,'error'); }
    finally { this.fileBusy=false; }
  },

  async openAttachment(stored) {
    const r = await window.api.ach.openFile(stored);
    if (typeof r === 'string' && r) HonorWall.notice(r, 'error');
  },

  openLink(url) {
    if (!/^https?:\/\//i.test(String(url || ''))) return;
    if (window.api.shell && window.api.shell.openExternal) window.api.shell.openExternal(url);
    else window.open(url, '_blank', 'noopener');
  },

  async exportMarkdown() {
    const items = this.filtered();
    if (!items.length) { HonorWall.notice('当前筛选下没有可导出的成果', 'error'); return; }
    const groups = {};
    items.forEach((a) => {
      const key = /^\d{4}/.test(String(a.date || '')) ? String(a.date).slice(0, 4) : '日期未填';
      (groups[key] = groups[key] || []).push(a);
    });
    let md = `# 个人成果清单\n\n导出时间：${new Date().toLocaleString('zh-CN')} · 共 ${items.length} 条\n\n`;
    Object.keys(groups).sort((a, b) => b.localeCompare(a)).forEach((year) => {
      md += `## ${year === '日期未填' ? year : `${year} 年`}\n\n`;
      groups[year].forEach((a, i) => {
        md += `### ${i + 1}. ${a.title || '未命名成果'}\n\n`;
        const lines = [
          `- 类型：${this.typeLabels[HonorMap.type(a)] || this.typeLabels.other}`,
          a.date ? `- 日期：${a.date}` : '',
          a.authors ? `- 作者 / 完成人：${a.authors}` : '',
          a.role ? `- 本人署名 / 角色：${this.roleLabels[a.role] || a.role}` : '',
          a.venue ? `- 期刊 / 会议 / 授予单位：${a.venue}` : '',
          a.level ? `- 级别 / 收录：${a.level}` : '',
          a.link ? `- 链接 / DOI：${a.link}` : '',
          a.note ? `- 备注：${a.note}` : '',
          (Array.isArray(a.files) && a.files.length) ? `- 证明材料：${a.files.map((f) => f.name).join('、')}` : ''
        ].filter(Boolean);
        md += `${lines.join('\n')}\n\n`;
      });
    });
    const res = await window.api.dialog.exportMarkdown({
      defaultName: `个人成果清单-${App.todayStr()}`,
      content: md
    });
    if (res && res.ok) HonorWall.notice(`已导出：${res.filePath}`, 'ok');
  }
};

window.Achievements = Achievements;

document.addEventListener('DOMContentLoaded', () => {
  Achievements.el('achExport').insertAdjacentHTML('beforebegin','<button class="btn btn-sm" type="button" id="achBin">回收站</button>');
  Achievements.el('achBin').onclick=()=>{ HonorWall.close(); window.RecycleBin.open('achievements'); };
  Achievements.el('achSave').addEventListener('click', () => Achievements.save());
  Achievements.el('achCancelEdit').addEventListener('click', () => HonorWall.requestClose());
  Achievements.el('achExport').addEventListener('click', () => Achievements.exportMarkdown());
  Achievements.el('achSearch').addEventListener('input', () => Achievements.renderList());
  // 标签点击用容器级委托：fillFilters() 每次会重建按钮，不能逐个绑定。
  const bindChips = (id, key) => {
    Achievements.el(id).addEventListener('click', (event) => {
      const chip = event.target.closest('.ach-chip');
      if (!chip) return;
      Achievements[key] = chip.dataset.value || '';
      Achievements.fillFilters();
      Achievements.renderList();
    });
  };
  bindChips('achTypeChips', 'filterType');
  bindChips('achYearChips', 'filterYear');
  Achievements.el('achAddFiles').addEventListener('click', () => Achievements.addFiles());
  Achievements.el('achPendingFiles').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-act]');
    const chip = event.target.closest('.ach-file-chip');
    if (!btn || !chip) return;
    if (btn.dataset.act === 'open') Achievements.openAttachment(chip.dataset.stored);
    else if (btn.dataset.act === 'del') Achievements.removePendingFile(chip.dataset.stored);
    else if (btn.dataset.act==='undo') {
      const i=Achievements.detachedFiles.findIndex(f=>f.stored===chip.dataset.stored);
      if (i<0) return;
      Achievements.pendingFiles.push(...Achievements.detachedFiles.splice(i,1));
      Achievements.renderPendingFiles();
    }
  });
  Achievements.el('achList').addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-act]');
    const card = event.target.closest('.ach-item');
    if (!btn || !card) return;
    const act = btn.dataset.act;
    if (act === 'edit') Achievements.startEdit(card.dataset.id);
    else if (act === 'delete') Achievements.remove(card.dataset.id);
    else if (act === 'link') Achievements.openLink(btn.dataset.url);
    else if (act === 'file') Achievements.openAttachment(btn.dataset.stored);
    else if (act === 'project') { HonorWall.close(); Projects.activeId = btn.dataset.project; App.navigate('projects'); }
    else if (act === 'delivery') {
      const error = await window.api.project.openResource(btn.dataset.project, btn.dataset.asset);
      if (error) HonorWall.notice(error, 'error');
    }
  });
});
