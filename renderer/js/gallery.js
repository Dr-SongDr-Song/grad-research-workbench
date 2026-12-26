'use strict';

/**
 * CNS 顶刊图库（内嵌本地静态站点）
 *
 * 画廊文件随应用放在 resources/app/cns-gallery/，由主进程 gallery-service
 * 在 127.0.0.1 随机端口托管；渲染层只拿地址，iframe 直接加载，离线可用。
 * 「在浏览器打开」走系统默认浏览器，本地服务不可用时回退到线上地址。
 */
const Gallery = {
  bound: false,
  loaded: false,
  url: '',

  bind() {
    if (this.bound) return;
    this.bound = true;

    const refresh = document.getElementById('galleryRefreshBtn');
    document.getElementById('galleryTreasuresBtn')?.addEventListener('click', () => {
      App.treasureArt = true;
      App.navigate('treasures');
    });
    const openBtn = document.getElementById('galleryOpenBtn');
    const frame = document.getElementById('galleryFrame');

    if (refresh) {
      refresh.addEventListener('click', () => {
        if (!this.url) {
          this.render();
          return;
        }
        this.setLoading('正在重新加载图库…');
        frame.src = `${this.url}?r=${Date.now()}`;
      });
    }

    if (openBtn) {
      openBtn.addEventListener('click', async () => {
        try {
          const res = await window.api.gallery.openExternal();
          if (res && res.ok === false) throw new Error(res.error || '无法打开浏览器');
        } catch (error) {
          if (window.App && App.toast) App.toast(`打开失败：${error.message}`, 'error');
        }
      });
    }

    if (frame) {
      frame.addEventListener('load', () => {
        this.setReady();
        this.send({type:'treasure-connect'});
      });
      window.addEventListener('message', event => {
        if (!this.url || event.source !== frame.contentWindow || event.origin !== new URL(this.url).origin) return;
        const data = event.data;
        if (data?.type === 'treasure-ready') {
          this.send({type:'treasure-connect'});
          return;
        }
        if (data?.type !== 'treasure-stars') return;
        if (data.init) {
          const ids = Array.isArray(data.ids) ? data.ids.filter(x=>typeof x==='string').slice(0,14000) : [];
          this.syncStars({init:true,ids});
        } else if (data.clear) this.syncStars({remove:'*'});
        else if (typeof data.id==='string' && data.id!=='*') this.syncStars(data.add ? {ids:[data.id]} : {remove:data.id});
      });
    }
  },

  send(message) {
    if (this.url) document.getElementById('galleryFrame').contentWindow?.postMessage(message, new URL(this.url).origin);
  },

  syncStars(change={}) {
    if (!this.url || !window.api.treasures) return;
    this.pending = (this.pending || Promise.resolve()).then(async () => {
      try {
        const ids = await window.api.treasures.stars(change);
        this.send({type:'treasure-state',ids,openId:this.openId || ''});
        this.openId = '';
        if (!change.init && change.ids?.length) {
          App.toast('已存入宝藏库，保留已有分类和批注。','ok',1900);
        } else if (change.remove) App.toast('已取消星标，宝藏库中的收藏仍保留。');
        if (App.state.activePage==='treasures') await window.Treasures?.refresh();
      } catch (err) {
        App.toast('图库星标同步失败：'+err.message,'error');
        try { if (!change.init) this.send({type:'treasure-state',ids:await window.api.treasures.stars({})}); } catch {}
      }
    });
    return this.pending;
  },

  setLoading(text) {
    const shell = document.getElementById('galleryShell');
    const state = document.getElementById('galleryState');
    if (shell) {
      shell.classList.add('is-loading');
      shell.classList.remove('is-ready');
    }
    if (state) {
      state.classList.remove('is-error');
      state.textContent = text || '正在启动本地图库…';
    }
  },

  setReady() {
    const shell = document.getElementById('galleryShell');
    if (shell) {
      shell.classList.remove('is-loading');
      shell.classList.add('is-ready');
    }
  },

  showError(message) {
    const shell = document.getElementById('galleryShell');
    const state = document.getElementById('galleryState');
    if (shell) {
      shell.classList.remove('is-ready');
      shell.classList.add('is-loading');
    }
    if (state) {
      state.classList.add('is-error');
      state.textContent = `${message}\n可点击右上角「在浏览器打开」使用在线版。`;
      state.style.whiteSpace = 'pre-line';
    }
  },

  async load() {
    if (!window.api || !window.api.gallery || !window.api.gallery.url) {
      throw new Error('当前环境未连接图库服务');
    }
    const res = await window.api.gallery.url();
    if (!res || !res.ok || !res.url) throw new Error((res && res.error) || '本地图库服务启动失败');
    this.url = res.url;
    const frame = document.getElementById('galleryFrame');
    const currentSrc = frame ? (frame.getAttribute('src') || '') : '';
    if (frame && !currentSrc.startsWith(this.url)) {
      this.setLoading('正在加载图库（约 8,270 张主图 / 4,778 张结果图）…');
      frame.src = this.url;
    }
    this.loaded = true;
    if (App.treasureFigure) {
      this.openId = App.treasureFigure;
      delete App.treasureFigure;
      if (currentSrc && currentSrc.startsWith(this.url)) await this.syncStars();
    }
  },

  render() {
    this.bind();
    if (!this.loaded) this.setLoading();
    return this.load().catch((error) => this.showError(`图库加载失败：${error.message}`));
  }
};

window.Gallery = Gallery;
