/**
 * 字典列表页（字辈/堂号/术语 通用）
 *
 * 跳转契约：
 *   category  必填   zibei | tanghao | terminology | suyuan
 *   title     可选   页面标题（不传则用 category 映射）
 *
 * zibei 数据源：generation_table（按姓氏+始祖管理完整字辈序列）
 * 其他数据源：cultural_dictionary（通用字典词条）
 */
const api = require('../../utils/api.js');

const CATEGORY_LABEL = {
  zibei:       '字辈查字',
  tanghao:     '堂号辞典',
  terminology: '家谱术语',
  suyuan:      '姓氏溯源'
};

Page({
  data: {
    category: 'zibei',
    title: '',
    list: [],
    loading: false,
    page: 1,
    pageSize: 50,
    hasMore: true,
    keyword: '',
    empty: false,
    isZibei: false
  },

  onLoad: function (query) {
    const category = query.category || 'zibei';
    const rawTitle = query.title || '';
    // 如果是 URL 编码过的（工具箱入口传来），需要解码
    let title = CATEGORY_LABEL[category] || '字典';
    if (rawTitle) {
      try { title = decodeURIComponent(rawTitle); } catch { title = rawTitle; }
    }
    const isZibei = category === 'zibei';

    this.setData({ category, title, isZibei });
    wx.setNavigationBarTitle({ title });

    this.loadList(true);
  },

  onPullDownRefresh: function () {
    this.loadList(true).then(() => wx.stopPullDownRefresh());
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

  // ============ 加载列表 ============
  loadList: function (reset) {
    if (this.data.loading) return Promise.resolve();
    const page = reset ? 1 : this.data.page;

    this.setData({ loading: true });

    if (this.data.isZibei) {
      return this._loadZibei(page, reset);
    }
    return this._loadDict(page, reset);
  },

  /** 字辈查字：走 generation_table */
  _loadZibei: function (page, reset) {
    const params = { page, pageSize: this.data.pageSize };
    // 字辈查字：keyword 优先当姓氏精确匹配，否则模糊匹配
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
      const newList = reset ? (data.list || []) : this.data.list.concat(data.list || []);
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

  /** 通用字典：走 cultural_dictionary */
  _loadDict: function (page, reset) {
    const params = {
      category: this.data.category,
      page,
      pageSize: this.data.pageSize
    };
    if (this.data.keyword) params.keyword = this.data.keyword;

    return api.culturalDict.getList(params).then(res => {
      const data = res.data || { list: [], total: 0 };
      const newList = reset ? data.list : this.data.list.concat(data.list);
      const hasMore = newList.length < data.total;

      this.setData({
        list: newList,
        page: page + 1,
        hasMore,
        loading: false,
        empty: newList.length === 0
      });
    }).catch(() => {
      this.setData({ loading: false });
      if (reset) this.setData({ empty: true });
    });
  },

  // ============ 字辈查字：展开/收起 ============
  onToggleZibeiItem: function (e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const key = 'list[' + idx + '].expanded';
    this.setData({ [key]: !this.data.list[idx].expanded });
  },

  // ============ 字辈查字：复制整个字辈序列 ============
  onCopyZibeiSeq: function (e) {
    const seq = e.currentTarget.dataset.seq || [];
    const text = seq.join(' · ');
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '字辈已复制', icon: 'none' })
    });
  },

  // ============ 字辈查字：点击单个字跳古籍快查 ============
  onOpenCharCultural: function (e) {
    const ch = e.currentTarget.dataset.char;
    wx.navigateTo({
      url: '/pages/cultural-index/cultural-index?keyword=' + encodeURIComponent(ch)
    });
  },

  // ============ 字典条目：展开/收起 ============
  onToggleItem: function (e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const key = 'list[' + idx + '].expanded';
    this.setData({ [key]: !this.data.list[idx].expanded });
  },

  // ============ 字典条目：复制 ============
  onCopyContent: function (e) {
    const content = e.currentTarget.dataset.content || '';
    wx.setClipboardData({ data: content, success: () => wx.showToast({ title: '已复制', icon: 'none' }) });
  },

  // ============ 字典条目：查看古籍 ============
  onOpenCultural: function (e) {
    const keyword = e.currentTarget.dataset.keyword || this.data.keyword;
    wx.navigateTo({
      url: '/pages/cultural-index/cultural-index?keyword=' + encodeURIComponent(keyword || '')
    });
  }
});
