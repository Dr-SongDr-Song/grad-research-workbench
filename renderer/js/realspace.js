'use strict';

/**
 * RealSpace 实景重建（嵌入科研工作台）
 *
 * 本地 FastAPI 后端由主进程 realspace-service 按需启动（随机端口），
 * 本页用 iframe 加载 RealSpace 主界面；「进入漫游」由子页面 postMessage
 * 通知宿主，在独立 Electron 窗口打开第一人称漫游。
 */
const RealSpace = {
  bound: false,
  loaded: false,
  url: '',

  bind() {
    if (this.bound) return;
    this.bound = true;

    const refresh = document.getElementById('realspaceRefreshBtn');
    const openBtn = document.getElementById('realspaceOpenBtn');
    const frame = document.getElementById('realspaceFrame');

    if (refresh) {
      refresh.addEventListener('click', () => {
        this.setLoading('正在重新加载实景重建工作台…');
        this.load(true).catch(error => this.showError(error.message));
      });
    }

    if (openBtn) {
      openBtn.addEventListener('click', async () => {
        try {
          const res = await window.api.realspace.openExternal();
          if (res && res.ok === false) throw new Error(res.error || '无法打开浏览器');
        } catch (error) {
          if (window.App && App.toast) App.toast('打开失败：' + error.message, 'error');
        }
      });
    }

    if (frame) frame.addEventListener('load', () => this.setReady());

    window.addEventListener('message', async (event) => {
      const data = event.data || {};
      if (!data || data.type !== 'realspace:openRoam') return;
      if (!this.url || !frame || event.source !== frame.contentWindow) return;
      if (this.url) {
        try {
          const origin = new URL(this.url).origin;
          if (event.origin !== origin) return;
        } catch (e) { return; }
      }
      const pid = String(data.pid || '');
      if (!/^[A-Za-z0-9._-]{1,120}$/.test(pid)) return;
      try {
        const res = await window.api.realspace.openRoam(pid);
        if (res && res.ok === false) throw new Error(res.error || '无法打开漫游窗口');
        if (window.App && App.toast) App.toast('已在新窗口打开第一人称漫游', 'ok');
      } catch (error) {
        if (window.App && App.toast) App.toast('打开漫游失败：' + error.message, 'error', 5000);
      }
    });
  },

  setLoading(text) {
    const shell = document.getElementById('realspaceShell');
    const state = document.getElementById('realspaceState');
    if (shell) { shell.classList.add('is-loading'); shell.classList.remove('is-ready'); }
    if (state) {
      state.classList.remove('is-error');
      state.textContent = text || '正在启动 RealSpace 本地服务…';
      state.style.whiteSpace = 'pre-line';
    }
  },

  setReady() {
    const shell = document.getElementById('realspaceShell');
    if (shell) { shell.classList.remove('is-loading'); shell.classList.add('is-ready'); }
  },

  showError(message) {
    const shell = document.getElementById('realspaceShell');
    const state = document.getElementById('realspaceState');
    if (shell) { shell.classList.remove('is-ready'); shell.classList.add('is-loading'); }
    if (state) {
      state.classList.add('is-error');
      state.textContent = message + '\n可修正后点击右上角「重新加载」。RealSpace 路径配置：Workbench/resources/app/realspace-home.json';
      state.style.whiteSpace = 'pre-line';
    }
  },

  async load(refresh = false) {
    if (!window.api || !window.api.realspace || !window.api.realspace.url) {
      throw new Error('当前环境未连接 RealSpace 服务（请重启科研工作台以加载新版本主进程）');
    }
    const res = await window.api.realspace.url();
    if (!res || !res.ok || !res.url) throw new Error((res && res.error) || 'RealSpace 本地服务启动失败');
    this.url = res.url;
    const frame = document.getElementById('realspaceFrame');
    const currentSrc = frame ? (frame.getAttribute('src') || '') : '';
    if (frame && (refresh || !currentSrc.startsWith(this.url + '/'))) {
      this.setLoading('正在启动 RealSpace 本地服务并加载工作台（首次约 3–8 秒）…');
      frame.src = this.url + '/?embed=workbench&r=' + Date.now();
    }
    this.loaded = true;
  },

  render() {
    this.bind();
    if (!this.loaded) this.setLoading();
    return this.load().catch((error) => this.showError('RealSpace 加载失败：' + error.message));
  }
};

window.RealSpace = RealSpace;
