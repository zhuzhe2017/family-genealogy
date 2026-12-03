/**
 * 命理运势 - 排盘结果页
 */
const bazi = require('../../utils/bazi.js');

const WUXING_COLOR = {
  '木': '#2d6a4f',
  '火': '#c0392b',
  '土': '#a0522d',
  '金': '#b8860b',
  '水': '#2980b9'
};

const CHANG_SHENG_LABEL = {
  '旺': '旺', '相': '相', '休': '休', '囚': '囚', '死': '死'
};

Page({
  data: {
    input: null,
    result: null,
    fortune: [],
    wuxingColor: WUXING_COLOR,
    formattedDate: ''
  },

  onLoad: function (query) {
    try {
      const input = JSON.parse(decodeURIComponent(query.input || '{}'));
      let result = null;
      if (query.result) {
        result = JSON.parse(decodeURIComponent(query.result));
      } else {
        result = bazi.baziPaiPan({
          year: input.year, month: input.month, day: input.day,
          hour: input.hour, minute: input.minute,
          gender: input.gender, longitude: input.longitude || 120
        });
      }

      const fortune = bazi.generateFortune(result);

      // 日期格式化 + 生肖（用年支映射，天然和立春分界对齐）
      // 地支 → 生肖：子鼠 丑牛 寅虎 卯兔 辰龙 巳蛇 午马 未羊 申猴 酉鸡 戌狗 亥猪
      const ZHI_TO_ZODIAC = {
        '子':'鼠','丑':'牛','寅':'虎','卯':'兔',
        '辰':'龙','巳':'蛇','午':'马','未':'羊',
        '申':'猴','酉':'鸡','戌':'狗','亥':'猪'
      };
      const yearZhi = result.columns[0].zhi;   // 年支（已按立春校正，baziPaiPan 返回 columns[0] 是年柱）
      const zodiac = ZHI_TO_ZODIAC[yearZhi] || '';

      this.setData({
        input,
        result,
        fortune,
        formattedDate: `${input.year}年${input.month}月${input.day}日 · ${zodiac}`
      });

      wx.setNavigationBarTitle({ title: '命理排盘' });
    } catch (err) {
      console.error('[bazi-result] 解析失败', err);
      wx.showModal({
        title: '数据解析失败',
        content: (err && err.message) ? err.message : String(err),
        showCancel: false,
        success: () => wx.navigateBack()
      });
    }
  },

  onNewCalc: function () {
    wx.navigateBack();
  },

  onShare: function () {
    wx.showToast({ title: '长按截图保存', icon: 'none' });
  },

  onShareAppMessage: function () {
    const d = this.data.input;
    return {
      title: `${d.name || '我'}的八字命理排盘结果`,
      path: '/pages/bazi-input/bazi-input'
    };
  }
});