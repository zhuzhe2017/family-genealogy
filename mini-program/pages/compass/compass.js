/**
 * 电子罗盘页面
 *
 * 核心架构：
 *   - Canvas 画地盘（静态）：二四山 / 天干 / 地支 固定方位，子山永远在正上方
 *   - DOM pointer 旋转：根据传感器 angle 旋转指针，始终指向当前磁北方向
 *   - 一阶低通滤波：平滑传感器抖动，同时正确处理 0°/360° 环绕
 *   - 校准持久化：_offset 存 Storage，重启不丢失
 */

// ============ 常量 ============

const SHAN_24 = [
  '子','癸','丑','艮','寅','甲','卯','乙',
  '辰','巽','巳','丙','午','丁','未','坤',
  '申','庚','酉','辛','戌','乾','亥','壬'
];

const BAGUA_DIR = [
  { name: '坎·北',     start: 337.5, end: 22.5 },
  { name: '艮·东北',   start: 22.5,  end: 67.5 },
  { name: '震·东',     start: 67.5,  end: 112.5 },
  { name: '巽·东南',   start: 112.5, end: 157.5 },
  { name: '离·南',     start: 157.5, end: 202.5 },
  { name: '坤·西南',   start: 202.5, end: 247.5 },
  { name: '兑·西',     start: 247.5, end: 292.5 },
  { name: '乾·西北',   start: 292.5, end: 337.5 }
];

const TIAN_GAN = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
const DI_ZHI   = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];

// 滤波系数：越小越平滑但越迟钝；越大越灵敏但抖动大。0.25 是风水罗盘手感最佳区间
const ALPHA = 0.22;

// ============ 工具函数 ============

/** 角度差（取最小环绕路径，正确跨越 0°/360°） */
function angleDiff(a, b) {
  let d = a - b;
  while (d >  180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/** 一阶低通滤波：平滑原始传感器角度 */
function lowpass(raw, prev, alpha) {
  const diff = angleDiff(raw, prev);
  let out = prev + diff * alpha;
  return ((out % 360) + 360) % 360;
}

function isZheng(i) { return i === 0 || i === 6 || i === 12 || i === 18; }

// ============ Page ============

Page({
  data: {
    running: false,
    smoothAngle: 0,      // 滤波后的角度（驱动 pointer 旋转）
    directionText: '0',  // 整数化显示
    currentMountain: '子',
    baguaDir: '坎·北',
    lat: null,
    lng: null,
    mockMode: false,
    isDevtools: false
  },

  // ============ 生命周期 ============

  onLoad: function () {
    // 恢复校准偏移
    try { this._offset = wx.getStorageSync('compass_offset') || 0; } catch (e) { this._offset = 0; }

    // 检测环境
    try {
      const sys = wx.getSystemInfoSync();
      const isDev = /devtools|windows|mac|linux/i.test(sys.platform || '') ||
                    (sys.system && /Windows|Mac|Linux/i.test(sys.system));
      this.setData({ isDevtools: !!isDev });
    } catch (e) {}

    this._smoothAngle = 0;  // 滤波器状态
    this._initCanvas();
    this._updateDirectionInfo(0);
    this.setData({ smoothAngle: 0 });
  },

  onUnload: function () {
    if (this.data.running) this._stopSensor();
  },

  // ============ Canvas（静态地盘，只画一次） ============

  _initCanvas: function () {
    const query = wx.createSelectorQuery();
    query.select('#compassCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res[0]) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getSystemInfoSync().pixelRatio;
        const w = res[0].width, h = res[0].height;
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        ctx.scale(dpr, dpr);
        this._ctx = ctx;
        this._cw = w; this._ch = h;
        this._canvasReady = true;
        this._drawCompass();  // 只画一次静态地盘
      });
  },

  /**
   * 绘制静态罗盘地盘 —— 方位永远固定
   *   子山在上（北）、午山在下（南）、卯山在右（东）、酉山在左（西）
   */
  _drawCompass: function () {
    if (!this._canvasReady) return;
    const ctx = this._ctx;
    const cx = this._cw / 2, cy = this._ch / 2;
    const r = Math.min(cx, cy) - 12;

    ctx.clearRect(0, 0, this._cw, this._ch);

    // 外圈底
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#3d4a3a';
    ctx.fill();

    // 二四山环 —— 固定方位，不旋转
    const ring24 = r * 0.92;
    for (let i = 0; i < 24; i++) {
      // 子山(i=0) → 顶部(-90°)，每 15° 一格顺时针
      const start = (-90 + i * 15) * Math.PI / 180;
      const end   = (-90 + (i + 1) * 15) * Math.PI / 180;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, ring24, start, end);
      ctx.closePath();
      // 四正位（子/卯/午/酉）更深
      const zheng = isZheng(i);
      ctx.fillStyle = zheng ? '#5c1a12' : ((i % 2 === 0) ? '#4a5a46' : '#2d3a2e');
      ctx.fill();
      ctx.strokeStyle = 'rgba(200,180,140,0.3)';
      ctx.lineWidth = 0.5;
      ctx.stroke();
    }

    // 二四山文字 —— 每个扇区中心，固定方向
    for (let i = 0; i < 24; i++) {
      const theta = (-90 + i * 15 + 7.5) * Math.PI / 180;  // 扇区中心角
      const tr = ring24 * 0.82;
      const tx = cx + Math.cos(theta) * tr;
      const ty = cy + Math.sin(theta) * tr;
      ctx.save();
      ctx.translate(tx, ty);
      // 文字径向排列：越靠近中心越靠上，所以 + PI/2 让文字"头朝中心"
      ctx.rotate(theta + Math.PI / 2);
      ctx.fillStyle = '#e8d5a8';
      ctx.font = isZheng(i) ? 'bold 14px serif' : '12px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(SHAN_24[i], 0, 0);
      ctx.restore();
    }

    // 天干环
    const ringTG = r * 0.72;
    for (let i = 0; i < 10; i++) {
      const theta = (-90 + i * 36 + 18) * Math.PI / 180;
      const tr = ringTG * 0.88;
      const tx = cx + Math.cos(theta) * tr;
      const ty = cy + Math.sin(theta) * tr;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(theta + Math.PI / 2);
      ctx.fillStyle = '#d4a853';
      ctx.font = '10px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(TIAN_GAN[i], 0, 0);
      ctx.restore();
    }

    // 地支环
    const ringDZ = r * 0.58;
    for (let i = 0; i < 12; i++) {
      const theta = (-90 + i * 30 + 15) * Math.PI / 180;
      const tr = ringDZ * 0.88;
      const tx = cx + Math.cos(theta) * tr;
      const ty = cy + Math.sin(theta) * tr;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(theta + Math.PI / 2);
      ctx.fillStyle = '#c0392b';
      ctx.font = 'bold 11px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(DI_ZHI[i], 0, 0);
      ctx.restore();
    }

    // 内圈装饰
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = '#1a1f1a';
    ctx.fill();
    ctx.strokeStyle = '#d4a853';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 中心点（天池）
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#c0392b';
    ctx.fill();

    // 外框金线
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.strokeStyle = '#d4a853';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  },

  // ============ 方向信息更新 ============

  _updateDirectionInfo: function (angle) {
    angle = ((angle % 360) + 360) % 360;
    const rounded = Math.round(angle);
    const mountainIdx = Math.floor(((angle + 7.5) % 360) / 15);
    const mountain = SHAN_24[mountainIdx];
    const bd = BAGUA_DIR.find(d => {
      if (d.start < d.end) return angle >= d.start && angle < d.end;
      else return angle >= d.start || angle < d.end;
    });
    this.setData({
      smoothAngle: angle,
      directionText: rounded,
      currentMountain: mountain,
      baguaDir: bd ? bd.name : this.data.baguaDir
    });
  },

  // ============ 启动 / 停止 ============

  toggleCompass: function () {
    if (this.data.running) { this._stopSensor(); return; }
    this._startSensor();
  },

  _stopSensor: function () {
    try { wx.stopCompass(); } catch (e) {}
    try { wx.offCompassChange(); } catch (e) {}
    this._smoothAngle = this.data.smoothAngle || 0;  // 保留滤波状态
    this.setData({ running: false, mockMode: false });
  },

  _startSensor: function () {
    if (this.data.isDevtools) {
      this._enterMockMode('开发者工具模拟器不支持方向传感器，已切换为手动模拟模式');
      return;
    }
    if (wx.getPrivacySetting) {
      wx.getPrivacySetting({
        success: (res) => {
          if (res.needAuthorization) this._promptPrivacyAndStart();
          else this._doStartCompass();
        },
        fail: () => { this._doStartCompass(); }
      });
    } else {
      this._doStartCompass();
    }
  },

  _promptPrivacyAndStart: function () {
    wx.showModal({
      title: '需要同意隐私协议',
      content: '使用电子罗盘需要调用手机方向传感器，请先同意隐私协议。',
      confirmText: '查看隐私协议',
      cancelText: '手动模拟',
      success: (r) => {
        if (r.confirm) {
          if (wx.openPrivacyContract) {
            wx.openPrivacyContract({ fail: () => { wx.navigateTo({ url: '/pages/privacy/privacy?tab=privacy' }); } });
          } else {
            wx.navigateTo({ url: '/pages/privacy/privacy?tab=privacy' });
          }
        } else {
          this._enterMockMode('');
        }
      }
    });
  },

  _doStartCompass: function () {
    wx.showLoading({ title: '启动传感器...', mask: true });
    wx.startCompass({
      success: () => {
        wx.hideLoading();
        this.setData({ running: true, mockMode: false });
        this._smoothAngle = this.data.smoothAngle || 0;
        wx.onCompassChange((res) => {
          const raw = res.direction;
          if (typeof raw !== 'number' || isNaN(raw)) return;
          // 校准偏移
          const cal = ((raw - this._offset + 360) % 360);
          // 低通滤波
          this._smoothAngle = lowpass(cal, this._smoothAngle, ALPHA);
          this._updateDirectionInfo(this._smoothAngle);
        });
      },
      fail: (err) => {
        wx.hideLoading();
        const msg = (err && err.errMsg) || '未知错误';
        if (/privacy|scope|agreement|not declared/i.test(msg)) {
          wx.showModal({
            title: '后台未配置传感器',
            content: '方向传感器 scope 未在小程序后台声明。请登录微信公众平台 → 设置 → 用户隐私保护指引，勾选"磁场传感器"。',
            confirmText: '手动模拟',
            cancelText: '查看隐私协议',
            success: (r) => {
              if (r.confirm) this._enterMockMode('');
              else wx.navigateTo({ url: '/pages/privacy/privacy?tab=privacy' });
            }
          });
          return;
        }
        wx.showModal({
          title: '传感器不可用',
          content: '手机方向传感器启动失败。可能原因：\n· 设备不支持电子罗盘\n· 系统未授权传感器权限\n\n详细错误：' + msg,
          confirmText: '手动模拟',
          success: (r) => { if (r.confirm) this._enterMockMode(''); }
        });
      }
    });
  },

  _enterMockMode: function (tip) {
    this._smoothAngle = this.data.smoothAngle || 0;
    this.setData({ running: true, mockMode: true });
    if (tip) wx.showToast({ title: tip, icon: 'none', duration: 2500 });
  },

  stopMock: function () { this._stopSensor(); },

  // ============ 手动模拟（拖动） ============

  onTouchStart: function (e) {
    if (!this.data.mockMode) return;
    this._mockTouch = { x: e.touches[0].clientX };
  },

  onTouchMove: function (e) {
    if (!this.data.mockMode || !this._mockTouch) return;
    const t = e.touches[0];
    const dx = t.clientX - this._mockTouch.x;
    let cur = this.data.smoothAngle + dx / 2;
    cur = ((cur % 360) + 360) % 360;
    this._mockTouch = { x: t.clientX };
    this._updateDirectionInfo(cur);
  },

  onTouchEnd: function () { this._mockTouch = null; },

  // ============ 定位 ============

  getLocation: function () {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        this.setData({
          lat: res.latitude.toFixed(4),
          lng: res.longitude.toFixed(4)
        });
        wx.showToast({ title: '定位成功', icon: 'success' });
      },
      fail: () => {
        wx.showModal({
          title: '需要定位权限',
          content: '电子罗盘获取地理位置需要授权定位权限',
          confirmText: '去设置',
          success: (r) => { if (r.confirm) wx.openSetting(); }
        });
      }
    });
  },

  // ============ 校准（持久化） ============

  calibrate: function () {
    wx.showModal({
      title: '罗盘校准',
      content: '请将手机平持并对准正北方后点击"确认"，当前方向将被校准为 0°（北）',
      confirmText: '确认校准',
      success: (res) => {
        if (res.confirm) {
          // angle = (raw - _offset + 360) % 360，想让当前 smoothAngle 归 0
          // → _offset = raw_current，但 raw = smoothAngle + _offset (mod 360)
          // 所以 _offset 应该设为当前 smoothAngle，这样 raw - smoothAngle ≡ 0
          const cur = this.data.smoothAngle;
          this._offset = ((this._offset + cur) % 360 + 360) % 360;
          try { wx.setStorageSync('compass_offset', this._offset); } catch (e) {}
          // 立即应用校准 → 当前值归零
          this._smoothAngle = 0;
          this._updateDirectionInfo(0);
          wx.showToast({ title: '校准完成', icon: 'success' });
        }
      }
    });
  }
});
