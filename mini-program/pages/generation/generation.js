/**
 * 字辈表查询页
 * 数据源：generation_table（按姓氏+始祖管理完整字辈序列）
 */
const api = require('../../utils/api.js');

Page({
  data: {
    list: [],
    loading: true,       // 初始为 true，避免首屏空白
    page: 1,
    pageSize: 50,
    hasMore: true,
    keyword: '',
    empty: false,
    stats: null
  },

  onLoad: function (query) {
    // 支持从外部传入姓氏
    if (query && query.surname) {
      this.setData({ keyword: query.surname });
    }
    this.loadStats();
    this.loadList(true);
  },

  onPullDownRefresh: function () {
    Promise.all([
      this.loadStats(),
      this.loadList(true)
    ]).then(() => wx.stopPullDownRefresh());
  },

  onReachBottom: function () {
    if (this.data.hasMore && !this.data.loading) {
      this.loadList(false);
    }
  },

  onSearchInput: function (e) {
    this.setData({ keyword: e.detail.value });
  },

  onSearchConfirm: function () {
    this.loadList(true);
  },

  onClearKeyword: function () {
    this.setData({ keyword: '' });
    this.loadList(true);
  },

  // ============ 加载统计 ============
  loadStats: function () {
    return api.generationTable.getCount().then(res => {
      const data = res.data || res;
      this.setData({ stats: data });
    }).catch(() => {});
  },

  // ============ 加载列表 ============
  loadList: function (reset) {
    // 防止并发：非 reset 调用在 loading 时忽略；reset（首屏/刷新）始终放行
    if (this.data.loading && !reset) return Promise.resolve();
    const page = reset ? 1 : this.data.page;

    this.setData({ loading: true });

    const params = { page, pageSize: this.data.pageSize };
    if (this.data.keyword) {
      const kw = this.data.keyword.trim();
      // 单字或2字 → 视为姓氏精确匹配
      if (/^[\u4e00-\u9fa5]{1,2}$/.test(kw)) {
        params.surname = kw;
      } else {
        params.keyword = kw;
      }
    }

    return api.generationTable.getList(params).then(res => {
      const data = res.data || res || { list: [], total: 0 };
      // 注入 expanded 字段：默认收起
      const decorated = (data.list || []).map(item => ({ ...item, expanded: false }));
      const newList = reset ? decorated : this.data.list.concat(decorated);
      const total = data.total || 0;

      this.setData({
        list: newList,
        page: page + 1,
        hasMore: newList.length < total,
        loading: false,
        empty: newList.length === 0
      });
    }).catch(() => {
      this.setData({ loading: false });
      if (reset) this.setData({ empty: true });
    });
  },

  // ============ 展开/收起 ============
  onToggleItem: function (e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const key = 'list[' + idx + '].expanded';
    this.setData({ [key]: !this.data.list[idx].expanded });
  },

  // ============ 复制字辈 ============
  onCopySeq: function (e) {
    const seq = e.currentTarget.dataset.seq || [];
    const text = seq.join(' · ');
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '字辈已复制', icon: 'none' })
    });
  },

  // ============ 点击字辈字跳古籍 ============
  onOpenCharCultural: function (e) {
    const ch = e.currentTarget.dataset.char;
    wx.navigateTo({
      url: '/pages/cultural-index/cultural-index?keyword=' + encodeURIComponent(ch)
    });
  },

  // ============ 点击姓氏快捷查询 ============
  onQuickSurname: function (e) {
    const surname = e.currentTarget.dataset.surname;
    this.setData({ keyword: surname });
    this.loadList(true);
  }
});