/**
 * 文化工具箱主页
 * 入口卡片网格：字辈 / 命理 / 罗盘 / 堂号 / 手写录入 / 时空地图 / 古籍快查
 */
const api = require('../../utils/api.js');

// 工具箱入口配置（图标 + 跳转 + 颜色）
const TOOLS = [
  { key: 'zibei',       label: '字辈查字',     emoji: '🔤', color: '#8B1A1A',    page: '/pages/generation/generation', statKey: 'zibei' },
  { key: 'bazi',        label: '命理运势',     emoji: '☯️', color: '#2c1810',    page: '/pages/bazi-input/bazi-input' },
  { key: 'compass',     label: '电子罗盘',     emoji: '🧭', color: '#3d4a3a',    page: '/pages/compass/compass' },
  { key: 'tanghao',     label: '堂号辞典',     emoji: '🏛️', color: '#2d6a4f',    category: 'tanghao' },
  { key: 'ocr-import',  label: '手写录入',     emoji: '✍️', color: '#7b2cbf',    page: '/pages/ocr-import/ocr-import' },
  { key: 'migration',   label: '时空地图',     emoji: '🗺️', color: '#457b9d',    page: '/pages/migration-map/migration-map' },
  { key: 'cultural',    label: '古籍快查',     emoji: '📖', color: '#457b9d',    page: '/pages/cultural-index/cultural-index' }
];

Page({
  data: {
    familyId: null,
    tools: TOOLS,
    stats: {},          // { zibei, tanghao } 等字典分类条数
    loading: true
  },

  onLoad: function () {
    const familyId = this.getCurrentFamilyId();
    this.setData({ familyId });
    this.loadStats();
  },

  loadStats: function () {
    this.setData({ loading: true });
    const dictPromise = api.culturalDict.getStats().then(res => {
      const list = res.data || res || [];
      const stats = {};
      list.forEach(s => { stats[s.category] = s.count; });
      return stats;
    }).catch(() => ({}));

    // 字辈查字：优先用 generation_table 条数（真正的字辈表数量）
    const zibeiPromise = api.generationTable.getCount().then(res => {
      return (res.data && res.data.count) || res.count || 0;
    }).catch(() => 0);

    Promise.all([dictPromise, zibeiPromise]).then(([stats, zibeiCount]) => {
      if (zibeiCount > 0) stats.zibei = zibeiCount;
      this.setData({ stats, loading: false });
    }).catch(() => {
      this.setData({ loading: false });
    });
  },

  onToolTap: function (e) {
    const key = e.currentTarget.dataset.key;
    const tool = TOOLS.find(t => t.key === key);
    if (!tool) return;

    // 需要登录态的入口先检查 familyId
    const needFamily = [];
    if (needFamily.includes(key) && !this.data.familyId) {
      wx.showToast({ title: '请先绑定家族', icon: 'none' });
      return;
    }

    if (tool.page) {
      let url = tool.page;
      if (this.data.familyId) url += (url.includes('?') ? '&' : '?') + 'familyId=' + this.data.familyId;
      wx.navigateTo({ url });
    } else if (tool.category) {
      // 字典类 → 跳 dict-list 页
      wx.navigateTo({
        url: '/pages/dict-list/dict-list?category=' + tool.category +
             '&title=' + encodeURIComponent(tool.label)
      });
    }
  },

  /** Level 2：点击悬浮按钮 → 跳 AI 助手 */
  onOpenAiChat: function () {
    wx.navigateTo({ url: '/pages/ai-chat/ai-chat' });
  },

  getCurrentFamilyId: function () {
    try { const info = wx.getStorageSync('current_family'); return info ? Number(info.id) : null; }
    catch { return null; }
  },

  // 用于 wxml 模板显示数字
  getStat: function (cat) {
    return this.data.stats[cat] || 0;
  }
});
