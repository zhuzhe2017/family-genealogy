/**
 * 八字命理推算核心模块
 * 基于《渊海子平》子平八字体系实现
 *
 * 功能：
 *   1. 阳历生辰 → 真太阳时校正
 *   2. 四柱干支排盘（年、月、日、时）
 *   3. 五行量化（旺相休囚死 + 藏干权重）
 *   4. 十神统计（比劫/食伤/财星/官杀/印星）
 *   5. 格局判定 + 喜忌用神
 *   6. 大运起运计算
 */

// ============ 静态常量 ============

const TIAN_GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const DI_ZHI  = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const S_TIAN  = ['甲', '丙', '戊', '庚', '壬']; // 阳干
const Y_TIAN  = ['乙', '丁', '己', '辛', '癸']; // 阴干

// 天干五行
const GAN_WU_XING = {
  '甲': '木', '乙': '木',
  '丙': '火', '丁': '火',
  '戊': '土', '己': '土',
  '庚': '金', '辛': '金',
  '壬': '水', '癸': '水'
};
// 地支五行
const ZHI_WU_XING = {
  '子': '水', '丑': '土', '寅': '木', '卯': '木',
  '辰': '土', '巳': '火', '午': '火', '未': '土',
  '申': '金', '酉': '金', '戌': '土', '亥': '水'
};

// 十二长生（用于旺相休囚死系数）
const CHANG_SHENG = {
  '甲': { '亥': '长生', '子': '沐浴', '丑': '冠带', '寅': '临官', '卯': '帝旺', '辰': '衰', '巳': '病', '午': '死', '未': '墓', '申': '绝', '酉': '胎', '戌': '养' },
  '乙': { '午': '长生', '巳': '沐浴', '辰': '冠带', '卯': '临官', '寅': '帝旺', '丑': '衰', '子': '病', '亥': '死', '戌': '墓', '酉': '绝', '申': '胎', '未': '养' },
  '丙': { '寅': '长生', '卯': '沐浴', '辰': '冠带', '巳': '临官', '午': '帝旺', '未': '衰', '申': '病', '酉': '死', '戌': '墓', '亥': '绝', '子': '胎', '丑': '养' },
  '丁': { '酉': '长生', '申': '沐浴', '未': '冠带', '午': '临官', '巳': '帝旺', '辰': '衰', '卯': '病', '寅': '死', '丑': '墓', '子': '绝', '亥': '胎', '戌': '养' },
  '戊': { '寅': '长生', '卯': '沐浴', '辰': '冠带', '巳': '临官', '午': '帝旺', '未': '衰', '申': '病', '酉': '死', '戌': '墓', '亥': '绝', '子': '胎', '丑': '养' },
  '己': { '酉': '长生', '申': '沐浴', '未': '冠带', '午': '临官', '巳': '帝旺', '辰': '衰', '卯': '病', '寅': '死', '丑': '墓', '子': '绝', '亥': '胎', '戌': '养' },
  '庚': { '巳': '长生', '午': '沐浴', '未': '冠带', '申': '临官', '酉': '帝旺', '戌': '衰', '亥': '病', '子': '死', '丑': '墓', '寅': '绝', '卯': '胎', '辰': '养' },
  '辛': { '子': '长生', '亥': '沐浴', '戌': '冠带', '酉': '临官', '申': '帝旺', '未': '衰', '午': '病', '巳': '死', '辰': '墓', '卯': '绝', '寅': '胎', '丑': '养' },
  '壬': { '申': '长生', '酉': '沐浴', '戌': '冠带', '亥': '临官', '子': '帝旺', '丑': '衰', '寅': '病', '卯': '死', '辰': '墓', '巳': '绝', '午': '胎', '未': '养' },
  '癸': { '卯': '长生', '寅': '沐浴', '丑': '冠带', '子': '临官', '亥': '帝旺', '戌': '衰', '酉': '病', '申': '死', '未': '墓', '午': '绝', '巳': '胎', '辰': '养' }
};

// 旺相休囚死系数
const WANG_XING_COEF = {
  '旺': 1.0, '相': 0.8, '休': 0.6, '囚': 0.4, '死': 0.2
};
// 旺相休囚死判定（基于月令）：我生=旺/相，生我=休，我克=囚，克我=死
function getWangXingCoef(ganWuXing, monthZhi) {
  const monthWuXing = ZHI_WU_XING[monthZhi];
  // 月令五行 → 当前天干五行的关系
  // 生我（月令生天干）→ 旺
  // 我生（天干生月令）→ 相
  // 同我 → 旺
  // 我克（天干克月令）→ 休
  // 克我（月令克天干）→ 囚
  // 注意：这里简化处理，更精确用十二长生
  const relations = {
    '木': { '木': '旺', '火': '相', '土': '休', '金': '囚', '水': '旺' }, // 水生木→旺，木生火→相
    '火': { '火': '旺', '土': '相', '金': '休', '水': '囚', '木': '旺' },
    '土': { '土': '旺', '金': '相', '水': '休', '木': '囚', '火': '旺' },
    '金': { '金': '旺', '水': '相', '木': '休', '火': '囚', '土': '旺' },
    '水': { '水': '旺', '木': '相', '火': '休', '土': '囚', '金': '旺' }
  };
  const state = relations[monthWuXing]?.[ganWuXing] || '休';
  return WANG_XING_COEF[state];
}

// 地支藏干（本气 + 中气 + 余气）及权重
const DI_ZHI_CANG = {
  '子': [{ gan: '癸', weight: 1.0 }],
  '丑': [{ gan: '己', weight: 0.6 }, { gan: '癸', weight: 0.3 }, { gan: '辛', weight: 0.1 }],
  '寅': [{ gan: '甲', weight: 0.6 }, { gan: '丙', weight: 0.3 }, { gan: '戊', weight: 0.1 }],
  '卯': [{ gan: '乙', weight: 1.0 }],
  '辰': [{ gan: '戊', weight: 0.6 }, { gan: '乙', weight: 0.3 }, { gan: '癸', weight: 0.1 }],
  '巳': [{ gan: '丙', weight: 0.6 }, { gan: '庚', weight: 0.3 }, { gan: '戊', weight: 0.1 }],
  '午': [{ gan: '丁', weight: 0.7 }, { gan: '己', weight: 0.3 }],
  '未': [{ gan: '己', weight: 0.6 }, { gan: '丁', weight: 0.3 }, { gan: '乙', weight: 0.1 }],
  '申': [{ gan: '庚', weight: 0.6 }, { gan: '壬', weight: 0.3 }, { gan: '戊', weight: 0.1 }],
  '酉': [{ gan: '辛', weight: 1.0 }],
  '戌': [{ gan: '戊', weight: 0.6 }, { gan: '辛', weight: 0.3 }, { gan: '丁', weight: 0.1 }],
  '亥': [{ gan: '壬', weight: 0.7 }, { gan: '甲', weight: 0.3 }]
};

// 五虎遁（年干 → 正月天干）
const WU_HU_DUN = {
  '甲': '丙', '己': '丙',
  '乙': '戊', '庚': '戊',
  '丙': '庚', '辛': '庚',
  '丁': '壬', '壬': '壬',
  '戊': '甲', '癸': '甲'
};
// 五鼠遁（日干 → 子时天干）
const WU_SHU_DUN = {
  '甲': '甲', '己': '甲',
  '乙': '丙', '庚': '丙',
  '丙': '戊', '辛': '戊',
  '丁': '庚', '壬': '庚',
  '戊': '壬', '癸': '壬'
};

// 节气月份索引（寅月=正月=index 0）
const JIE_QI_ZHI = ['寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥', '子', '丑'];

// ============ 工具函数 ============

function getGanIndex(gan) { return TIAN_GAN.indexOf(gan); }
function getZhiIndex(zhi) { return DI_ZHI.indexOf(zhi); }
function ganZhi(sgan, szhi) { return sgan + szhi; }

/** 计算距 1900-01-01 的天数（简化版，1900-2100 足够用） */
function daysFrom1900(year, month, day) {
  if (month <= 1) { year -= 1; month += 12; }
  // 蔡勒公式简化
  const a = Math.floor(year / 100);
  const b = 2 - a + Math.floor(a / 4);
  const days = Math.floor(365.25 * year) + Math.floor(30.6001 * (month + 1)) + day + b - 69;
  return Math.round(days);
}

/** 甲子序号（0-59） */
function getJiaZiIndex(year, month, day) {
  // 1900-01-01 是甲戌日，甲子序号 = 10
  const base = 10;
  const days = daysFrom1900(year, month, day);
  return ((base + days) % 60 + 60) % 60;
}

/** 60 甲子表：index → { gan, zhi } */
function jiaZi(n) {
  n = ((n % 60) + 60) % 60;
  return { gan: TIAN_GAN[n % 10], zhi: DI_ZHI[n % 12] };
}

// ============ 节气计算（寿星万年历简化版，覆盖 1900-2100） ============
// 正确公式：day = floor(y*0.2422 + C[n] - floor(y/4))
// y = 年份后两位，n = 节气索引 0-23
// 参考：寿星万年历算法

const JIEQI_NAMES = ['小寒','大寒','立春','雨水','惊蛰','春分','清明','谷雨','立夏','小满','芒种','夏至','小暑','大暑','立秋','处暑','白露','秋分','寒露','霜降','立冬','小雪','大雪','冬至'];

// 各节气的 C 系数（寿星万年历）
const JIEQI_C = [
  5.4055,  20.12,   3.87,    18.73,   // 小寒 大寒 立春 雨水
  5.63,    20.646,  4.81,    20.1,    // 惊蛰 春分 清明 谷雨
  5.52,    21.04,   5.678,   20.888,  // 立夏 小满 芒种 夏至
  7.108,   22.83,   7.5,     23.13,   // 小暑 大暑 立秋 处暑
  7.646,   23.042,  8.318,   23.438,  // 白露 秋分 寒露 霜降
  7.438,   22.36,   7.18,    21.94    // 立冬 小雪 大雪 冬至
];

// 部分特殊年份微调（寿星万年历校正表，覆盖关键年份）
const JIEQI_ADJUST = {
  // [year]: { [jqIndex]: delta }
  2024: { 2: -1 },   // 2024 立春早 1 天
  2026: { 10: 1, 11: 1 },  // 2026 芒种夏至晚 1 天
  2000: { 2: 1 },    // 2000 立春
  1900: { 22: 1 }    // 1900 大雪
};

/** 计算某节气在某年的公历日期（返回 month, day 整数） */
function getJieQiDate(year, jqIndex) {
  const y = year % 100;          // 后两位
  const C = JIEQI_C[jqIndex];
  // 寿星公式：T = y * 0.2422 + C - floor(y/4)
  let T = y * 0.2422 + C - Math.floor(y / 4);
  let day = Math.floor(T);

  // 特殊年份校正
  const adj = JIEQI_ADJUST[year];
  if (adj && adj[jqIndex]) {
    day += adj[jqIndex];
  }

  // 节气所属月：小寒 1月, 大寒 1月, 立春 2月, 雨水 2月, ... 冬至 12月
  const jqMonth = Math.floor(jqIndex / 2) + 1;

  return { month: jqMonth, day };
}

/** 获取指定月份在指定年的"节"（月首分界）节气信息 */
function getMonthJie(year, month) {
  // 子→丑→寅→卯→辰→巳→午→未→申→酉→戌→亥
  // 寅月从立春(2月)开始。节气是：立春=寅月首, 惊蛰=卯月首, 清明=辰月首...
  // 对应的节气索引：立春=2, 惊蛰=4, 清明=6, 立夏=8, 芒种=10, 小暑=12, 立秋=14, 白露=16, 寒露=18, 立冬=20, 大雪=22, 小寒=0
  const jieIndexMap = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
  // 月份 1→小寒, 2→立春, 3→惊蛰, ... 12→大雪
  const jieIdx = jieIndexMap[month - 1];
  const d = getJieQiDate(year, jieIdx);
  return { ...d, jieIdx, name: JIEQI_NAMES[jieIdx] };
}

/** 求两个公历日期之间的天数差（date2 - date1） */
function daysBetween(y1, m1, d1, y2, m2, d2) {
  const a = new Date(y1, m1 - 1, d1);
  const b = new Date(y2, m2 - 1, d2);
  return Math.round((b - a) / 86400000);
}

/** 年干支：用真实立春日期分界 */
function getYearGanZhi(year, month = 1, day = 1) {
  // 立春日期
  const lichun = getJieQiDate(year, 2); // 立春索引 = 2
  const beforeLichun =
    month < lichun.month ||
    (month === lichun.month && day < lichun.day);
  const actualYear = beforeLichun ? year - 1 : year;
  const idx = ((actualYear - 4) % 60 + 60) % 60;
  return jiaZi(idx);
}

/**
 * 月干支：节气分界（精确版，用寿星公式算每年实际节气日期）
 * 节气表：立春=寅月首, 惊蛰=卯月首, 清明=辰月首, 立夏=巳月首,
 *        芒种=午月首, 小暑=未月首, 立秋=申月首, 白露=酉月首,
 *        寒露=戌月首, 立冬=亥月首, 大雪=子月首, 小寒=丑月首
 */
function getMonthGanZhi(year, month, day) {
  // 地支序：子=0, 丑=1, ... 亥=11
  // 丑月从小寒开始(1月), 寅月从立春开始(2月), ...
  // 地支对应节气：小寒=丑(1), 立春=寅(2), 惊蛰=卯(3), 清明=辰(4), 立夏=巳(5),
  //              芒种=午(6), 小暑=未(7), 立秋=申(8), 白露=酉(9), 寒露=戌(10),
  //              立冬=亥(11), 大雪=子(0)
  const jiezhiMap = [
    { jieIdx: 0,  zhiIdx: 1 },   // 小寒 → 丑
    { jieIdx: 22, zhiIdx: 0 },   // 大雪 → 子（12月）
    { jieIdx: 2,  zhiIdx: 2 },   // 立春 → 寅（2月）
    { jieIdx: 4,  zhiIdx: 3 },   // 惊蛰 → 卯
    { jieIdx: 6,  zhiIdx: 4 },   // 清明 → 辰
    { jieIdx: 8,  zhiIdx: 5 },   // 立夏 → 巳
    { jieIdx: 10, zhiIdx: 6 },   // 芒种 → 午
    { jieIdx: 12, zhiIdx: 7 },   // 小暑 → 未
    { jieIdx: 14, zhiIdx: 8 },   // 立秋 → 申
    { jieIdx: 16, zhiIdx: 9 },   // 白露 → 酉
    { jieIdx: 18, zhiIdx: 10 },  // 寒露 → 戌
    { jieIdx: 20, zhiIdx: 11 }   // 立冬 → 亥
  ];

  // 找出：出生日 >= 哪个节气日期，且下一个节气还没到
  let monthZhiIdx = -1;

  // 优先看当年的节气
  const checkYear = (yy) => {
    for (const entry of jiezhiMap) {
      const d = getJieQiDate(yy, entry.jieIdx);
      if (yy === year && month === d.month) {
        if (day >= d.day) {
          // 还需要确认下一个节气没到（处理同月有两个节气的边界）
          monthZhiIdx = entry.zhiIdx;
          break;
        }
      } else if ((yy === year && month > d.month) || yy < year) {
        // 这个节气在出生日之前
        monthZhiIdx = entry.zhiIdx;
      }
    }
  };

  checkYear(year);
  if (monthZhiIdx === -1) {
    // 1 月出生，可能还在大雪后（上一年 12 月的节气）
    checkYear(year - 1);
  }

  if (monthZhiIdx === -1) {
    monthZhiIdx = 0; // 兜底：子月
  }

  const monthZhi = DI_ZHI[monthZhiIdx];
  const yearGZ = getYearGanZhi(year, month, day);
  const firstGan = WU_HU_DUN[yearGZ.gan];
  const firstGanIdx = TIAN_GAN.indexOf(firstGan);
  // 五虎遁：五虎遁给出的是正月（寅月 index=2）的天干
  const monthGanIdx = (firstGanIdx + monthZhiIdx - 2 + 10) % 10;

  return {
    gan: TIAN_GAN[monthGanIdx],
    zhi: monthZhi
  };
}

/** 日干支 */
function getDayGanZhi(year, month, day) {
  return jiaZi(getJiaZiIndex(year, month, day));
}

/** 时干支：五鼠遁 */
function getShiGanZhi(dayGan, hour, minute) {
  // 时辰判定
  let zhiIdx;
  const t = hour * 60 + minute;
  if (t >= 0 && t < 60 * 2)      zhiIdx = 0;  // 子 23-01
  else if (t < 60 * 4)           zhiIdx = 1;  // 丑 01-03
  else if (t < 60 * 6)           zhiIdx = 2;  // 寅
  else if (t < 60 * 8)           zhiIdx = 3;  // 卯
  else if (t < 60 * 10)          zhiIdx = 4;  // 辰
  else if (t < 60 * 12)          zhiIdx = 5;  // 巳
  else if (t < 60 * 14)          zhiIdx = 6;  // 午
  else if (t < 60 * 16)          zhiIdx = 7;  // 未
  else if (t < 60 * 18)          zhiIdx = 8;  // 申
  else if (t < 60 * 20)          zhiIdx = 9;  // 酉
  else if (t < 60 * 22)          zhiIdx = 10; // 戌
  else                           zhiIdx = 11; // 亥 22-24

  const firstGan = WU_SHU_DUN[dayGan];
  const firstGanIdx = TIAN_GAN.indexOf(firstGan);
  const ganIdx = (firstGanIdx + zhiIdx) % 10;

  return { gan: TIAN_GAN[ganIdx], zhi: DI_ZHI[zhiIdx] };
}

// ============ 真太阳时校正 ============

/** 根据经度修正真太阳时（简化版） */
function getTrueSolarTime(hour, minute, longitude) {
  // 东经 120° 为北京时间标准
  // 经度每差 1° 时间差 4 分钟
  const diffMin = Math.round((longitude - 120) * 4);
  let totalMin = hour * 60 + minute + diffMin;
  // 归一化到 0-1439
  totalMin = ((totalMin % 1440) + 1440) % 1440;
  return {
    hour: Math.floor(totalMin / 60),
    minute: totalMin % 60,
    diffMin: diffMin
  };
}

// ============ 五行量化 ============

/**
 * 计算五行得分
 * 规则：天干 36 分 + 地支藏干权重 × 30 分 + 月令旺相休囚死系数
 * 输出：{ 木:{yang,yin,total,percent}, 火:{...}, 土, 金, 水, 旺, 弱 }
 */
function calcWuXingScore(columns) {
  const wuXing = {
    '木': { yang: 0, yin: 0, total: 0, percent: 0 },
    '火': { yang: 0, yin: 0, total: 0, percent: 0 },
    '土': { yang: 0, yin: 0, total: 0, percent: 0 },
    '金': { yang: 0, yin: 0, total: 0, percent: 0 },
    '水': { yang: 0, yin: 0, total: 0, percent: 0 }
  };

  // columns: [年, 月, 日, 时]，月支决定旺相休囚死
  const monthZhi = columns[1].zhi;

  columns.forEach((col) => {
    // 天干：36 分基准
    const ganWuXing = GAN_WU_XING[col.gan];
    const coef = getWangXingCoef(ganWuXing, monthZhi);
    const isYang = S_TIAN.indexOf(col.gan) >= 0;
    const score = 36 * coef;
    if (isYang) wuXing[ganWuXing].yang += score;
    else wuXing[ganWuXing].yin += score;
    wuXing[ganWuXing].total += score;

    // 地支藏干：权重 × 30 分基准
    const cangGanList = DI_ZHI_CANG[col.zhi] || [];
    cangGanList.forEach(cg => {
      const cgWuXing = GAN_WU_XING[cg.gan];
      const cgCoef = getWangXingCoef(cgWuXing, monthZhi);
      const cgIsYang = S_TIAN.indexOf(cg.gan) >= 0;
      const cgScore = 30 * cg.weight * cgCoef;
      if (cgIsYang) wuXing[cgWuXing].yang += cgScore;
      else wuXing[cgWuXing].yin += cgScore;
      wuXing[cgWuXing].total += cgScore;
    });
  });

  // 归一化百分比
  const total = Object.values(wuXing).reduce((s, v) => s + v.total, 0);
  if (total > 0) {
    Object.keys(wuXing).forEach(k => {
      wuXing[k].percent = Math.round((wuXing[k].total / total) * 100);
      wuXing[k].yang = Math.round(wuXing[k].yang);
      wuXing[k].yin = Math.round(wuXing[k].yin);
    });
  }

  // 判定旺弱（以日主所在柱为 day）
  const dayCol = columns[2];
  const dayWuXing = GAN_WU_XING[dayCol.gan];
  const dayScore = wuXing[dayWuXing].total;
  const otherScore = total - dayScore;
  wuXing._dayWuXing = dayWuXing;
  wuXing._wang = dayScore > otherScore;

  return wuXing;
}

// ============ 十神 ============

/**
 * 十神规则：
 *  同我（比劫）：
 *    阳干遇阳干 / 阴干遇阴干 → 比肩
 *    阳干遇阴干 / 阴干遇阳干 → 劫财
 *  生我（印星）：
 *    生我者 + 同阴阳 → 正印
 *    生我者 + 异阴阳 → 偏印
 *  我生（食伤）：
 *    我生者 + 同阴阳 → 食神
 *    我生者 + 异阴阳 → 伤官
 *  我克（财星）：
 *    我克者 + 同阴阳 → 正财
 *    我克者 + 异阴阳 → 偏财
 *  克我（官杀）：
 *    克我者 + 同阴阳 → 正官
 *    克我者 + 异阴阳 → 七杀
 */
const SHI_SHEN_MAP = {
  // [日干五行][目标干五行][是否同阴阳]
  '木': {
    '木': { same: '比肩', diff: '劫财' },
    '水': { same: '正印', diff: '偏印' },
    '火': { same: '食神', diff: '伤官' },
    '土': { same: '正财', diff: '偏财' },
    '金': { same: '正官', diff: '七杀' }
  },
  '火': {
    '火': { same: '比肩', diff: '劫财' },
    '木': { same: '正印', diff: '偏印' },
    '土': { same: '食神', diff: '伤官' },
    '金': { same: '正财', diff: '偏财' },
    '水': { same: '正官', diff: '七杀' }
  },
  '土': {
    '土': { same: '比肩', diff: '劫财' },
    '火': { same: '正印', diff: '偏印' },
    '金': { same: '食神', diff: '伤官' },
    '水': { same: '正财', diff: '偏财' },
    '木': { same: '正官', diff: '七杀' }
  },
  '金': {
    '金': { same: '比肩', diff: '劫财' },
    '土': { same: '正印', diff: '偏印' },
    '水': { same: '食神', diff: '伤官' },
    '木': { same: '正财', diff: '偏财' },
    '火': { same: '正官', diff: '七杀' }
  },
  '水': {
    '水': { same: '比肩', diff: '劫财' },
    '金': { same: '正印', diff: '偏印' },
    '木': { same: '食神', diff: '伤官' },
    '火': { same: '正财', diff: '偏财' },
    '土': { same: '正官', diff: '七杀' }
  }
};

function getShiShen(dayGan, targetGan) {
  const dayWuXing = GAN_WU_XING[dayGan];
  const targetWuXing = GAN_WU_XING[targetGan];
  const sameYinYang = (S_TIAN.indexOf(dayGan) >= 0) === (S_TIAN.indexOf(targetGan) >= 0);
  const map = SHI_SHEN_MAP[dayWuXing]?.[targetWuXing];
  if (!map) return '未知';
  return sameYinYang ? map.same : map.diff;
}

/** 五大类占比 */
const WU_DA_LEI = {
  '比劫': ['比肩', '劫财'],
  '印星': ['正印', '偏印'],
  '食伤': ['食神', '伤官'],
  '财星': ['正财', '偏财'],
  '官杀': ['正官', '七杀']
};

function calcShiShen(columns, dayGan) {
  const stats = {
    '比肩': 0, '劫财': 0,
    '正印': 0, '偏印': 0,
    '食神': 0, '伤官': 0,
    '正财': 0, '偏财': 0,
    '正官': 0, '七杀': 0
  };

  columns.forEach(col => {
    // 天干
    const gs = getShiShen(dayGan, col.gan);
    if (stats[gs] !== undefined) stats[gs]++;
    // 地支藏干
    (DI_ZHI_CANG[col.zhi] || []).forEach(cg => {
      const s = getShiShen(dayGan, cg.gan);
      if (stats[s] !== undefined) stats[s] += cg.weight * 0.5; // 藏干权重减半
    });
  });

  // 五大类
  const wuDaLei = {};
  Object.keys(WU_DA_LEI).forEach(lei => {
    wuDaLei[lei] = WU_DA_LEI[lei].reduce((s, ss) => s + (stats[ss] || 0), 0);
  });
  const total = Object.values(wuDaLei).reduce((s, v) => s + v, 0) || 1;
  Object.keys(wuDaLei).forEach(k => { wuDaLei[k] = Math.round((wuDaLei[k] / total) * 100); });

  return { stats, wuDaLei };
}

// ============ 喜忌用神（简化版） ============

/**
 * 五行生克关系：
 *   生我 → 我之印
 *   我生 → 我之食伤
 *   同我 → 比劫
 *   我克 → 我之财
 *   克我 → 官杀
 * 喜忌：
 *   身旺 → 喜 克（官杀）/ 泄（食伤）/ 耗（财），忌 生/同（比劫、印）
 *   身弱 → 喜 生（印）/ 同（比劫），忌 克（官杀）
 */
const FIVE_GEN = {
  '木': { born: '水', bornBy: '火', same: '木', kill: '金', killBy: '土' },
  '火': { born: '木', bornBy: '土', same: '火', kill: '水', killBy: '金' },
  '土': { born: '火', bornBy: '金', same: '土', kill: '木', killBy: '水' },
  '金': { born: '土', bornBy: '水', same: '金', kill: '火', killBy: '木' },
  '水': { born: '金', bornBy: '木', same: '水', kill: '土', killBy: '火' }
};

function calcXiJi(dayWuXing, wuXing, isWang) {
  const rel = FIVE_GEN[dayWuXing];
  let useful, bad;

  if (isWang) {
    // 身旺：喜 克/泄/耗，忌 生/同
    // 克我=kill, 我生=bornBy, 我克=killBy
    useful = [rel.kill, rel.bornBy, rel.killBy];
    bad = [rel.born, rel.same];
  } else {
    // 身弱：喜 生/同，忌 克
    useful = [rel.born, rel.same];
    bad = [rel.kill];
  }

  // 通用描述
  const mappings = {
    '木': {
      strong: '木气旺盛，喜金裁制（官杀）、火泄秀（食伤）、土耗身（财星）；忌水木再添',
      weak: '木气偏弱，喜水来生（印星）、木来助（比劫）；忌金克土耗火泄'
    },
    '火': {
      strong: '火气旺盛，喜水来克（官杀）、土泄秀（食伤）、金耗身（财星）；忌木火再添',
      weak: '火气偏弱，喜木来生（印星）、火来助（比劫）；忌水克金耗土泄'
    },
    '土': {
      strong: '土气旺盛，喜木来克（官杀）、金泄秀（食伤）、水耗身（财星）；忌火土再添',
      weak: '土气偏弱，喜火来生（印星）、土来助（比劫）；忌木克水耗金泄'
    },
    '金': {
      strong: '金气旺盛，喜火来克（官杀）、水泄秀（食伤）、木耗身（财星）；忌土金再添',
      weak: '金气偏弱，喜土来生（印星）、金来助（比劫）；忌火克木耗水泄'
    },
    '水': {
      strong: '水气旺盛，喜土来克（官杀）、木泄秀（食伤）、火耗身（财星）；忌金水再添',
      weak: '水气偏弱，喜金来生（印星）、水来助（比劫）；忌土克火耗木泄'
    }
  };

  const desc = mappings[dayWuXing][isWang ? 'strong' : 'weak'];

  return {
    desc,
    useful: useful.join('、'),
    bad: bad.join('、'),
    isWang
  };
}

// ============ 大运计算 ============

/**
 * 大运排盘：以月干支为基准，阳男阴女顺排，阴男阳女逆排
 * @param {string} yearGan 年干（判断阴阳）
 * @param {number} gender 性别 1男 2女
 * @param {Object} monthGZ 月干支 {gan, zhi}
 * @param {number} year 出生年
 * @param {number} month 出生月
 * @param {number} day 出生日
 */
function calcDaYun(yearGan, gender, monthGZ, year, month, day) {
  // 阳男阴女顺排，阴男阳女逆排
  const isYangGan = S_TIAN.indexOf(yearGan) >= 0;
  const shun = (isYangGan && gender === 1) || (!isYangGan && gender === 2);

  // ============ 精确起运岁数计算 ============
  // 顺排：出生日到"下一个"节（月首节气）的天数 ÷ 3
  // 逆排：出生日到"上一个"节（月首节气）的天数 ÷ 3
  // 每个月有一个"节"作为月首分界，见 getMonthGanZhi 的 jiezhiMap

  const jiezhiMap = [
    { jieIdx: 0,  zhiIdx: 1 },   // 小寒 → 丑
    { jieIdx: 22, zhiIdx: 0 },   // 大雪 → 子
    { jieIdx: 2,  zhiIdx: 2 },   // 立春 → 寅
    { jieIdx: 4,  zhiIdx: 3 },   // 惊蛰 → 卯
    { jieIdx: 6,  zhiIdx: 4 },   // 清明 → 辰
    { jieIdx: 8,  zhiIdx: 5 },   // 立夏 → 巳
    { jieIdx: 10, zhiIdx: 6 },   // 芒种 → 午
    { jieIdx: 12, zhiIdx: 7 },   // 小暑 → 未
    { jieIdx: 14, zhiIdx: 8 },   // 立秋 → 申
    { jieIdx: 16, zhiIdx: 9 },   // 白露 → 酉
    { jieIdx: 18, zhiIdx: 10 },  // 寒露 → 戌
    { jieIdx: 20, zhiIdx: 11 }   // 立冬 → 亥
  ];

  // 收集所有月首节气（前一年后一年的都看一下）
  const allJieqi = [];
  for (let yy = year - 1; yy <= year + 1; yy++) {
    for (const entry of jiezhiMap) {
      const d = getJieQiDate(yy, entry.jieIdx);
      allJieqi.push({ year: yy, month: d.month, day: d.day, jieIdx: entry.jieIdx });
    }
  }
  // 按日期排序
  allJieqi.sort((a, b) => {
    const da = a.year * 10000 + a.month * 100 + a.day;
    const db = b.year * 10000 + b.month * 100 + b.day;
    return da - db;
  });

  // 找到出生日前后的节气
  let prevJie = null, nextJie = null;
  for (let i = 0; i < allJieqi.length; i++) {
    const j = allJieqi[i];
    const jd = j.year * 10000 + j.month * 100 + j.day;
    const bd = year * 10000 + month * 100 + day;
    if (jd <= bd) prevJie = j;
    if (jd >= bd && !nextJie) nextJie = j;
  }

  let daysToJieqi = 0;
  if (shun) {
    // 顺排：到下一个节气
    if (nextJie) {
      daysToJieqi = daysBetween(year, month, day, nextJie.year, nextJie.month, nextJie.day);
    }
  } else {
    // 逆排：从上一个节气到出生
    if (prevJie) {
      daysToJieqi = daysBetween(prevJie.year, prevJie.month, prevJie.day, year, month, day);
    }
  }

  // 精确起运岁数 = days / 3（传统命理：三天 = 一年）
  const qiYunExact = daysToJieqi / 3;
  // 向下取整为虚岁（传统做法），至少 1 岁
  const qiYun = Math.max(1, Math.floor(qiYunExact));

  // ============ 大运排盘 ============
  // 8 步，每步十年，以月干支为基准顺/逆排
  const ganIdx = TIAN_GAN.indexOf(monthGZ.gan);
  const zhiIdx = DI_ZHI.indexOf(monthGZ.zhi);

  const daYunList = [];
  let curGan = ganIdx;
  let curZhi = zhiIdx;

  for (let i = 1; i <= 8; i++) {
    if (shun) {
      curGan = (curGan + 1) % 10;
      curZhi = (curZhi + 1) % 12;
    } else {
      curGan = (curGan + 9) % 10;
      curZhi = (curZhi + 11) % 12;
    }
    daYunList.push({
      index: i,
      ageStart: qiYun + (i - 1) * 10,
      ageEnd: qiYun + i * 10 - 1,
      gan: TIAN_GAN[curGan],
      zhi: DI_ZHI[curZhi]
    });
  }

  return { shun, qiYun, list: daYunList };
}

// ============ 主入口 ============

/**
 * 八字排盘主函数
 * @param {Object} input
 *   year, month, day, hour, minute, gender(1男2女), longitude(默认120)
 * @returns {Object} 完整排盘结果
 */
function baziPaiPan(input) {
  const { year, month, day, hour, minute, gender, longitude = 120 } = input;

  // 1. 真太阳时校正
  const trueSolar = getTrueSolarTime(hour, minute, longitude);
  const realHour = trueSolar.hour;
  const realMinute = trueSolar.minute;

  // 2. 四柱排盘
  const yearGZ = getYearGanZhi(year, month, day);
  const monthGZ = getMonthGanZhi(year, month, day);
  const dayGZ = getDayGanZhi(year, month, day);
  const shiGZ = getShiGanZhi(dayGZ.gan, realHour, realMinute);

  const columns = [
    { gan: yearGZ.gan, zhi: yearGZ.zhi, label: '年柱' },
    { gan: monthGZ.gan, zhi: monthGZ.zhi, label: '月柱' },
    { gan: dayGZ.gan,  zhi: dayGZ.zhi,  label: '日柱' },
    { gan: shiGZ.gan,  zhi: shiGZ.zhi,  label: '时柱' }
  ];

  // 3. 五行量化
  const wuXing = calcWuXingScore(columns);

  // 4. 十神
  const shiShen = calcShiShen(columns, dayGZ.gan);

  // 5. 喜忌用神
  const dayWuXing = GAN_WU_XING[dayGZ.gan];
  const xiJi = calcXiJi(dayWuXing, wuXing, wuXing._wang);

  // 6. 大运（以月干支为基准）
  const daYun = calcDaYun(yearGZ.gan, gender, monthGZ, year, month, day);

  return {
    input: { ...input, trueSolarHour: realHour, trueSolarMinute: realMinute },
    trueSolar,
    columns,
    dayMaster: {
      gan: dayGZ.gan,
      zhi: dayGZ.zhi,
      wuXing: dayWuXing,
      isYang: S_TIAN.indexOf(dayGZ.gan) >= 0
    },
    wuXing,
    shiShen,
    xiJi,
    daYun
  };
}

// ============ 运势解读文本生成 ============

function generateFortune(pan) {
  const texts = [];
  const dm = pan.dayMaster;
  const wx = pan.wuXing;
  const xs = pan.xiJi;
  const ss = pan.shiShen.wuDaLei;

  // 1. 日主强弱
  texts.push({
    title: '日主旺弱',
    content: `日主${dm.gan}（${dm.wuXing}${dm.isYang ? '阳' : '阴'}），五行占比 ${wx[dm.wuXing].percent}%。${xs.isWang ? '身旺有力' : '身弱需助'}。`,
    type: xs.isWang ? 'good' : 'warn'
  });

  // 2. 五行流通
  const sorted = Object.keys(wx).filter(k => ['木', '火', '土', '金', '水'].includes(k))
    .sort((a, b) => wx[b].percent - wx[a].percent);
  texts.push({
    title: '五行流通',
    content: `五行分布：${sorted.map(k => `${k}${wx[k].percent}%`).join('、')}。${
      sorted[0] && sorted[0] !== dm.wuXing ? `${sorted[0]}气偏重，宜${xs.useful}` : '整体较为均衡'
    }`,
    type: 'info'
  });

  // 3. 十神格局
  const dominantShiShen = Object.keys(ss).sort((a, b) => ss[b] - ss[a])[0];
  const shiShenDesc = {
    '比劫': '比劫有力，性格独立自主，竞争意识强，但需注意钱财挥霍和人际关系摩擦。',
    '印星': '印星得力，学习领悟力强，贵人运好，遇事有长辈庇护。',
    '食伤': '食伤旺相，才华横溢，表达能力强，适合创意、演艺、教育等行业。',
    '财星': '财星厚重，求财心切，善于把握商业机会，财运基础较好。',
    '官杀': '官杀有制，事业心强，有领导才能，适合管理、公职、军警等方向。'
  };
  texts.push({
    title: '十神格局',
    content: `主导十神为${dominantShiShen}（占比${ss[dominantShiShen]}%）。${shiShenDesc[dominantShiShen] || ''}`,
    type: 'good'
  });

  // 4. 喜忌用神
  texts.push({
    title: '喜忌用神',
    content: xs.desc + `。喜用五行：${xs.useful}；忌见五行：${xs.bad}`,
    type: xs.isWang ? 'warn' : 'good'
  });

  // 5. 性格特征（简易）
  const traits = {
    '木': '仁慈宽厚，有进取心，善于策划，但有时优柔寡断。',
    '火': '热情直率，富有创造力，人缘好，但易急躁冲动。',
    '土': '忠厚诚实，稳重踏实，值得信赖，但略显保守固执。',
    '金': '刚毅果断，追求完美，执行力强，但有时过于严苛。',
    '水': '聪明机敏，灵活多变，善于沟通，但情绪起伏较大。'
  };
  texts.push({
    title: '性格特征',
    content: `日主为${dm.wuXing}，${traits[dm.wuXing]}`,
    type: 'info'
  });

  return texts;
}

// ============ 导出 ============

module.exports = {
  // 常量
  TIAN_GAN, DI_ZHI,
  GAN_WU_XING, ZHI_WU_XING,
  DI_ZHI_CANG,
  // 核心函数
  baziPaiPan,
  getTrueSolarTime,
  jiaZi,
  // 解读
  generateFortune
};