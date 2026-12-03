/**
 * 命理运势 - 生辰信息输入页
 */
const bazi = require('../../utils/bazi.js');
const { CITIES: LOCATION_PRESETS } = require('../../utils/region.js');

Page({
  data: {
    form: {
      name: '',
      year: 1990,
      month: 6,
      day: 15,
      hour: 12,
      minute: 0,
      gender: 1,
      longitude: 120
    },
    today: '',
    locationPresets: LOCATION_PRESETS,
    // picker-view 弹层状态
    showCityPicker: false,
    cityValue: [0, 0],
    selectedCityName: '北京',
    loading: false
  },

  onLoad: function () {
    const now = new Date();
    this.setData({
      today: `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`
    });

    // 读取上次输入 → 自动匹配城市（如果有）
    try {
      const last = wx.getStorageSync('bazi_last_input');
      if (last && last.year) {
        let matched = this.findCityByLng(last.longitude);
        this.setData({
          form: Object.assign({}, this.data.form, last),
          selectedCityName: matched ? matched.name : '自定义经度',
          cityValue: matched ? [matched.groupIdx, matched.cityIdx] : [0, 0]
        });
      }
    } catch {}
  },

  // 通过经度反查预设城市（上次选择过后回显用）
  findCityByLng: function (lng) {
    if (lng == null) return null;
    for (let gi = 0; gi < LOCATION_PRESETS.length; gi++) {
      const cities = LOCATION_PRESETS[gi].cities;
      for (let ci = 0; ci < cities.length; ci++) {
        if (Math.abs(cities[ci].lng - lng) < 0.001) {
          return { name: cities[ci].name, groupIdx: gi, cityIdx: ci };
        }
      }
    }
    return null;
  },

  // ============ 输入绑定 ============
  // 原生日期 picker 回调：e.detail.value = "YYYY-MM-DD"
  onDateChange: function (e) {
    const parts = e.detail.value.split('-');
    this.setData({
      'form.year': Number(parts[0]),
      'form.month': Number(parts[1]),
      'form.day': Number(parts[2])
    });
  },
  // 原生 time picker 回调：e.detail.value = "HH:mm"
  onTimeChange: function (e) {
    const [h, m] = e.detail.value.split(':');
    this.setData({
      'form.hour': Number(h),
      'form.minute': Number(m)
    });
  },
  onNameInput: function (e) {
    this.setData({ 'form.name': e.detail.value });
  },
  onGenderChange: function (e) {
    this.setData({ 'form.gender': Number(e.currentTarget.dataset.val) });
  },
  onLongitudeInput: function (e) {
    const raw = e.detail.value;
    // 允许先为空（用户清空再输入）
    if (raw === '' || raw === '-') {
      this.setData({ 'form.longitude': raw });
      return;
    }
    const v = parseFloat(raw);
    if (isNaN(v)) {
      wx.showToast({ title: '请输入有效经度', icon: 'none' });
      return;
    }
    if (v < -180 || v > 180) {
      wx.showToast({ title: '经度范围 -180° ~ 180°', icon: 'none' });
      return;
    }
    this.setData({ 'form.longitude': v });
  },
  onLocationTap: function (e) {
    const lng = Number(e.currentTarget.dataset.lng);
    this.setData({ 'form.longitude': lng });
    wx.showToast({ title: '经度已设定', icon: 'none' });
  },

  // ============ picker-view 弹层 ============
  onOpenCityPicker: function () {
    this.setData({ showCityPicker: true });
  },
  onCloseCityPicker: function () {
    this.setData({ showCityPicker: false });
  },

  /**
   * picker-view bindchange —— 滚动停止后触发一次
   * value = [省份index, 城市index]
   */
  onCityChange: function (e) {
    const val = e.detail.value;
    const provIdx = Number(val[0]);
    let cityIdx = Number(val[1]);

    // 如果是选到新省份（和上次不同） → 重置城市 index 防止越界
    const curProvIdx = this.data.cityValue[0];
    if (provIdx !== curProvIdx) {
      const cityCount = LOCATION_PRESETS[provIdx].cities.length;
      cityIdx = Math.min(cityIdx, cityCount - 1);
    }

    this.setData({ cityValue: [provIdx, cityIdx] });
  },

  // 点确定 → commit 到 form
  onConfirmCity: function () {
    const [gi, ci] = this.data.cityValue;
    const city = LOCATION_PRESETS[gi].cities[ci];
    this.setData({
      'form.longitude': city.lng,
      selectedCityName: city.name,
      showCityPicker: false
    });
    wx.showToast({ title: `${city.name} · 经度 ${city.lng}`, icon: 'none' });
  },

  // ============ 校验 ============
  validate: function () {
    const f = this.data.form;
    if (!f.year || f.year < 1900 || f.year > 2100) {
      wx.showToast({ title: '请输入 1900-2100 年份', icon: 'none' });
      return false;
    }
    if (!f.month || f.month < 1 || f.month > 12) {
      wx.showToast({ title: '月份 1-12', icon: 'none' });
      return false;
    }
    if (!f.day || f.day < 1 || f.day > 31) {
      wx.showToast({ title: '日期 1-31', icon: 'none' });
      return false;
    }
    if (f.hour < 0 || f.hour > 23) {
      wx.showToast({ title: '时辰 0-23', icon: 'none' });
      return false;
    }
    if (f.minute < 0 || f.minute > 59) {
      wx.showToast({ title: '分钟 0-59', icon: 'none' });
      return false;
    }
    // 经度校验（手动输入为空或非法时兜底）
    const lng = typeof f.longitude === 'string' ? parseFloat(f.longitude) : f.longitude;
    if (isNaN(lng) || lng < -180 || lng > 180) {
      wx.showToast({ title: '请选择出生地或输入有效经度（-180~180）', icon: 'none' });
      return false;
    }
    // 归一化：避免字符串形式的数字传到算法层
    if (lng !== f.longitude) {
      this.setData({ 'form.longitude': lng });
    }
    if (this.isFuture(f)) {
      wx.showToast({ title: '出生日期不能在将来', icon: 'none' });
      return false;
    }
    return true;
  },

  isFuture: function (f) {
    const now = new Date();
    const input = new Date(f.year, f.month - 1, f.day, f.hour, f.minute);
    return input.getTime() > now.getTime();
  },

  // ============ 开始推算 ============
  startCalc: function () {
    if (!this.validate()) return;

    const f = this.data.form;
    this.setData({ loading: true });

    try {
      const result = bazi.baziPaiPan({
        year: f.year,
        month: f.month,
        day: f.day,
        hour: f.hour,
        minute: f.minute,
        gender: f.gender,
        longitude: f.longitude
      });

      // 保存输入记录
      try { wx.setStorageSync('bazi_last_input', f); } catch {}

      // 只传 input（短），result 由 result 页自己重新算 —— 避免 URL 长度超限
      const inputStr = encodeURIComponent(JSON.stringify({
        name: f.name,
        year: f.year, month: f.month, day: f.day,
        hour: f.hour, minute: f.minute,
        gender: f.gender, longitude: f.longitude
      }));

      this.setData({ loading: false });
      wx.navigateTo({
        url: `/pages/bazi-result/bazi-result?input=${inputStr}`
      });
    } catch (err) {
      console.error('排盘异常', err);
      this.setData({ loading: false });
      wx.showModal({
        title: '推算失败',
        content: err && err.message ? err.message : '排盘过程出现异常，请稍后重试',
        showCancel: false
      });
    }
  }
});