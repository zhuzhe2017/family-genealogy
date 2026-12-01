/**
 * 听书播放器（识典古籍对标 · 阶段 4）
 *
 * 跳转契约（冻结，与 reader 页面呼应）：
 *   familyId   必填
 *   chapterId  可选  若有则调用 synthesizeChapter 自动取章节正文合成
 *   text       可选  直接合成传入的文本（优先 chapterId）
 *   title      可选  展示标题
 *   voice      可选  音色
 *   都不传    → 进入选书界面（mode='select'）
 *
 * 播放能力：
 *   - 微信 backgroundAudioManager（后台播放）
 *   - 倍速：0.5x / 1.0x / 1.25x / 1.5x / 2.0x
 *   - 定时关闭：15 / 30 / 60 分钟
 *   - 自动记录最后播放位置（storage 持久化）
 */
const api = require('../../utils/api.js');

const POS_KEY = 'audio_pos_'; // + chapterId or md5(text)

Page({
  data: {
    // ===== 通用 =====
    familyId: null,
    chapterId: null,
    docId: '',
    docTitle: '',
    title: '',
    voice: '',
    voices: [],

    // ===== 模式 =====
    mode: 'select',  // 'select' = 选书选章节, 'play' = 播放

    // ===== 选书界面 =====
    docsPublic: [],        // 公共古籍
    docsFamily: [],        // 家族私有文档
    loadingDocs: false,
    selectedDocId: '',     // 选中的文档 id
    selectedDocTitle: '',
    selectedChapters: [],  // 文档的章节列表
    loadingChapters: false,
    selectedChapterId: null,
    selectedChapterTitle: '',

    // ===== 播放界面 =====
    synthesizing: false,
    loading: false,
    playing: false,
    preview: false,        // 是否试听模式
    currentTime: 0,
    duration: 0,
    currentTimeText: '00:00',
    durationText: '00:00',
    rate: 1.0,
    rates: [0.5, 1.0, 1.25, 1.5, 2.0],
    rateIndex: 1,
    timerMinutes: 0,
    timerPresets: [0, 15, 30, 60],
    timerDisplay: '',
    audioUrl: ''
  },

  // ============ backgroundAudioManager ============
  bam: null,
  timerHandle: null,
  _lastPosition: 0,

  onLoad: function (query) {
    const familyId = query.familyId ? Number(query.familyId) : this.getCurrentFamilyId();
    const chapterId = query.chapterId ? Number(query.chapterId) : null;
    const text = query.text || '';
    const title = query.title || (chapterId ? '章节 ' + chapterId : '听书');
    const voice = query.voice || '';

    if (!familyId) {
      wx.showToast({ title: '请先绑定家族', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 500);
      return;
    }

    this.setData({ familyId, chapterId, title, voice });

    // 初始化 backgroundAudioManager
    this.bam = wx.getBackgroundAudioManager();
    this.bindBamEvents();
    this.loadVoices();

    if (chapterId || text) {
      // 直接播放模式
      this.setData({ mode: 'play' });
      wx.setNavigationBarTitle({ title: '听书 · ' + title.slice(0, 14) });
      if (chapterId) {
        this.loadOrSynthesizeChapter();
      } else {
        this.synthesizeText(text);
      }
      this.restorePosition();
    } else {
      // 选书模式
      this.setData({ mode: 'select' });
      wx.setNavigationBarTitle({ title: '听书 · 选书' });
      this.loadDocs();
    }
  },

  onUnload: function () {
    this.savePosition();
    if (this.timerHandle) { clearTimeout(this.timerHandle); this.timerHandle = null; }
    if (this.bam) { try { this.bam.stop(); } catch {} }
  },

  // ============ 选书：加载文档列表 ============
  loadDocs: function () {
    this.setData({ loadingDocs: true });
    const publicPromise = api.culturalDoc.getPublicList({ page: 1, pageSize: 20 })
      .then(r => r?.list || [])
      .catch(() => []);
    const familyPromise = api.culturalDoc.getFamilyList(this.data.familyId, { page: 1, pageSize: 20 })
      .then(r => r?.list || [])
      .catch(() => []);

    Promise.all([publicPromise, familyPromise]).then(([pub, fam]) => {
      this.setData({
        docsPublic: this._normalizeDocs(pub),
        docsFamily: this._normalizeDocs(fam),
        loadingDocs: false
      });
    });
  },

  _normalizeDocs: function (list) {
    if (!Array.isArray(list)) return [];
    return list.map(d => ({
      id: d.id || d.doc_id || '',
      title: d.title || '未命名',
      subtitle: d.subtitle || (d.dynasty ? d.dynasty + (d.author ? ' · ' + d.author : '') : (d.author || '')),
      chapterCount: d.chapter_count || d.chapterCount || 0
    }));
  },

  // ============ 选书：选文档 → 加载章节 ============
  onSelectDoc: function (e) {
    const id = e.currentTarget.dataset.id;
    const title = e.currentTarget.dataset.title;
    if (!id || id === this.data.selectedDocId) return;

    this.setData({
      selectedDocId: id,
      selectedDocTitle: title,
      selectedChapterId: null,
      selectedChapterTitle: '',
      selectedChapters: [],
      loadingChapters: true
    });

    api.culturalDoc.getPublicChapters(id).then(res => {
      const chapters = this._normalizeChapters(res || []);
      this.setData({ selectedChapters: chapters, loadingChapters: false });
    }).catch(() => {
      this.setData({ loadingChapters: false });
      wx.showToast({ title: '章节加载失败', icon: 'none' });
    });
  },

  _normalizeChapters: function (raw) {
    // 章节可能是树（含 children）或扁平数组
    const flat = [];
    const walk = function (arr, depth) {
      if (!Array.isArray(arr)) return;
      arr.forEach(c => {
        flat.push({
          id: c.id,
          title: c.title || c.name || ('章节 ' + c.id),
          depth: depth || 0,
          hasChildren: Array.isArray(c.children) && c.children.length > 0
        });
        if (c.children) walk(c.children, (depth || 0) + 1);
      });
    };
    walk(raw);
    return flat;
  },

  // ============ 选书：选章节 → 开始合成 ============
  onSelectChapter: function (e) {
    const id = Number(e.currentTarget.dataset.id);
    const title = e.currentTarget.dataset.title;
    if (!id) return;

    this.setData({
      selectedChapterId: id,
      selectedChapterTitle: title
    });

    // 切换到播放模式，开始合成
    const displayTitle = this.data.selectedDocTitle + ' · ' + title;
    this.setData({
      mode: 'play',
      chapterId: id,
      title: displayTitle
    });
    wx.setNavigationBarTitle({ title: '听书 · ' + displayTitle.slice(0, 14) });
    this.loadOrSynthesizeChapter();
  },

  // ============ 选书：从章节列表返回文档列表 ============
  onBackDoc: function () {
    this.setData({
      selectedDocId: '',
      selectedDocTitle: '',
      selectedChapters: [],
      selectedChapterId: null,
      selectedChapterTitle: ''
    });
  },

  // ============ 选书：从播放返回选书界面 ============
  backToSelect: function () {
    if (this.bam) { try { this.bam.stop(); } catch {} }
    this.setData({
      mode: 'select',
      audioUrl: '',
      playing: false,
      selectedChapterId: null,
      selectedChapterTitle: ''
    });
    wx.setNavigationBarTitle({ title: '听书 · 选书' });
  },

  // ============ BAM 事件绑定 ============
  bindBamEvents: function () {
    this.bam.onPlay(() => this.setData({ playing: true }));
    this.bam.onPause(() => this.setData({ playing: false }));
    this.bam.onStop(() => this.setData({ playing: false }));
    this.bam.onEnded(() => {
      this.setData({ playing: false, currentTime: this.data.duration });
      wx.showToast({ title: '播放结束', icon: 'none' });
    });
    this.bam.onError((err) => {
      this.setData({ playing: false, loading: false });
      wx.showToast({ title: '播放错误: ' + (err.errMsg || ''), icon: 'none' });
    });
    this.bam.onCanplay(() => {
      this.setData({ loading: false });
      setTimeout(() => {
        try {
          const d = this.bam.duration;
          if (d && !isNaN(d)) this.setData({
            duration: Math.round(d),
            durationText: this.formatTime(Math.round(d))
          });
        } catch {}
      }, 500);
    });
    this.bam.onTimeUpdate(() => {
      try {
        const t = this.bam.currentTime;
        if (!isNaN(t)) this.setData({
          currentTime: Math.round(t),
          currentTimeText: this.formatTime(Math.round(t))
        });
      } catch {}
    });
  },

  // ============ 合成 ============
  loadVoices: function () {
    api.tts.getVoices().then(res => {
      this.setData({ voices: res.data || [] });
      if (!this.data.voice && res.data && res.data.length > 0) {
        this.setData({ voice: res.data[0].name });
      }
    }).catch(() => {});
  },

  loadOrSynthesizeChapter: function () {
    const fid = this.data.familyId;
    const cid = this.data.chapterId;
    this.setData({ loading: true });
    api.tts.getChapterAudio(fid, cid).then(res => {
      if (res.data && res.data.hit && res.data.audioUrl) {
        const dur = res.data.duration_sec || 0;
        this.setData({ audioUrl: res.data.audioUrl, duration: dur, durationText: this.formatTime(dur) });
        this.play();
      } else {
        this.synthesizeChapter();
      }
    }).catch(() => {
      this.synthesizeChapter();
    });
  },

  synthesizeChapter: function () {
    const fid = this.data.familyId;
    const cid = this.data.chapterId;
    this.setData({ synthesizing: true, loading: true });
    api.tts.synthesizeChapter(fid, cid, { voice: this.data.voice || undefined })
      .then(res => {
        const r = res.data || res;
        this.setData({
          synthesizing: false,
          audioUrl: r.audioUrl,
          duration: r.durationSec || 0,
          durationText: this.formatTime(r.durationSec || 0)
        });
        this.play();
      })
      .catch(err => {
        // 权益受限 → 自动 fallback 免费试听
        if (err && err.entitlement) {
          this.synthesizePreviewChapter(cid);
        } else {
          this.setData({ synthesizing: false, loading: false });
          this.handleTtsError(err);
        }
      });
  },

  synthesizeText: function (text) {
    this.setData({ synthesizing: true, loading: true });
    api.tts.synthesize(this.data.familyId, { text, voice: this.data.voice || undefined })
      .then(res => {
        const r = res.data || res;
        this.setData({
          synthesizing: false,
          audioUrl: r.audioUrl,
          duration: r.durationSec || 0,
          durationText: this.formatTime(r.durationSec || 0)
        });
        this.play();
      })
      .catch(err => {
        if (err && err.entitlement) {
          this.synthesizePreviewText(text);
        } else {
          this.setData({ synthesizing: false, loading: false });
          this.handleTtsError(err);
        }
      });
  },

  // ============ 免费试听（兜底） ============
  synthesizePreviewChapter: function (chapterId) {
    this.setData({ synthesizing: true, loading: true });
    wx.showToast({ title: '免费试听前 5 分钟', icon: 'none', duration: 2000 });
    api.tts.previewChapter(chapterId, { voice: this.data.voice || undefined })
      .then(res => {
        const r = res.data || res;
        this.setData({
          synthesizing: false,
          preview: true,
          audioUrl: r.audioUrl,
          duration: r.durationSec || 0,
          durationText: this.formatTime(r.durationSec || 0)
        });
        this.play();
      })
      .catch(err => {
        this.setData({ synthesizing: false, loading: false });
        this.handleTtsError(err);
      });
  },

  synthesizePreviewText: function (text) {
    this.setData({ synthesizing: true, loading: true });
    wx.showToast({ title: '免费试听前 5 分钟', icon: 'none', duration: 2000 });
    api.tts.previewText(text, this.data.voice || undefined)
      .then(res => {
        const r = res.data || res;
        this.setData({
          synthesizing: false,
          preview: true,
          audioUrl: r.audioUrl,
          duration: r.durationSec || 0,
          durationText: this.formatTime(r.durationSec || 0)
        });
        this.play();
      })
      .catch(err => {
        this.setData({ synthesizing: false, loading: false });
        this.handleTtsError(err);
      });
  },

  handleTtsError: function (err) {
    const msg = err && err.msg ? err.msg : '合成失败';
    wx.showModal({
      title: '听书不可用',
      content: msg + '\n\nTTS 听书为会员专属权益，家族版及以上套餐可享。',
      showCancel: false
    });
  },

  // ============ 播放控制 ============
  play: function () {
    if (!this.data.audioUrl) return;
    this.bam.src = this.data.audioUrl;
    this.bam.title = this.data.title;
    this.bam.epname = this.data.title;
    this.bam.singer = 'AI 听书';
    this.bam.playbackRate = this.data.rate;
    this.bam.play();
  },

  pause: function () { this.bam.pause(); },

  togglePlay: function () {
    if (this.data.playing) this.pause(); else this.play();
  },

  // ============ 倍速切换 ============
  onRateTap: function (e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const r = this.data.rates[idx];
    this.setData({ rateIndex: idx, rate: r });
    if (this.bam) this.bam.playbackRate = r;
  },

  // ============ 进度条 ============
  onSeek: function (e) {
    const pct = Number(e.detail.value);
    const t = Math.round((pct / 100) * this.data.duration);
    try { this.bam.seek(t); } catch {}
    this.setData({ currentTime: t });
  },

  // ============ 定时关闭 ============
  onTimerTap: function (e) {
    const min = Number(e.currentTarget.dataset.min);
    if (this.timerHandle) { clearTimeout(this.timerHandle); this.timerHandle = null; }
    this.setData({ timerMinutes: min, timerDisplay: min === 0 ? '' : min + ' 分钟后关闭' });
    if (min > 0) {
      const ms = min * 60 * 1000;
      this.timerHandle = setTimeout(() => {
        try { this.bam.stop(); } catch {}
        wx.showToast({ title: '定时关闭', icon: 'none' });
      }, ms);
    }
  },

  // ============ 位置持久化 ============
  restorePosition: function () {
    try {
      const key = POS_KEY + (this.data.chapterId || this.data.title);
      const pos = wx.getStorageSync(key);
      if (pos && pos > 0) this._lastPosition = pos;
    } catch {}
  },
  savePosition: function () {
    try {
      const pos = this.bam ? Math.round(this.bam.currentTime || 0) : this.data.currentTime;
      const key = POS_KEY + (this.data.chapterId || this.data.title);
      wx.setStorageSync(key, pos);
    } catch {}
  },

  // ============ 工具 ============
  getCurrentFamilyId: function () {
    try { const info = wx.getStorageSync('current_family'); return info ? Number(info.id) : null; }
    catch { return null; }
  },
  formatTime: function (sec) {
    if (!sec || isNaN(sec)) return '00:00';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return (m < 10 ? '0' + m : '' + m) + ':' + (s < 10 ? '0' + s : '' + s);
  }
});
