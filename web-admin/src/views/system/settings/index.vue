<script setup lang="ts">
import { computed, h, onMounted, reactive, ref, watch } from 'vue';
import { useDialog, useMessage } from 'naive-ui';
import { useMediaQuery } from '@vueuse/core';
import { useAuth } from '@/hooks/business/auth';
import { $t } from '@/locales';
import ImageUpload from '@/components/common/image-upload/index.vue';
import {
  fetchSystemConfigGroups,
  fetchSaveSystemConfigBatch,
  fetchSensitiveVerifyConfig,
  fetchVerifyPassword,
  fetchSystemLogList,
  fetchSystemLogStats,
  fetchSystemLogDetail,
  fetchSystemLogExport,
  fetchSystemLogClean,
  fetchDeleteSystemLog,
  fetchCloudStorageConfig,
  fetchSaveCloudStorageConfig,
  fetchPayConfig,
  fetchSavePayConfig,
  fetchTestPayConnection,
  fetchTtsConfig,
  fetchSaveTtsConfig,
  fetchReloadTts,
  type TtsFullConfig,
  type TtsProvider,
  type TtsProviderDetail,
  type SystemConfigGroups,
  type SystemLogItem,
  type CloudStorageFullConfig,
  type CloudStorageProvider,
  type PayFullConfig,
  type PayProvider,
  type SystemConfigItem
} from '@/service/api';

defineOptions({ name: 'SystemSettings' });

const message = useMessage();
const dialog = useDialog();
const { hasAuth } = useAuth();

/** 窄屏（<768px 移动端）下缩小 label 宽度，避免输入框被过度压缩 */
const isNarrow = useMediaQuery('(max-width: 767px)');
const basicLabelWidth = computed(() => (isNarrow.value ? '96px' : '140px'));
const securityLabelWidth = computed(() => (isNarrow.value ? '116px' : '240px'));

/** 配置键 -> i18n 完整 key */
function fieldKeyOf(key: string): App.I18n.I18nKey {
  const map: Record<string, App.I18n.I18nKey> = {
    system_name: 'page.systemSettings.systemName',
    system_logo: 'page.systemSettings.systemLogo',
    default_language: 'page.systemSettings.defaultLanguage',
    timezone: 'page.systemSettings.timezone',
    copyright: 'page.systemSettings.copyright',
    password_min_length: 'page.systemSettings.passwordMinLength',
    password_require_upper: 'page.systemSettings.passwordRequireUpper',
    password_require_lower: 'page.systemSettings.passwordRequireLower',
    password_require_number: 'page.systemSettings.passwordRequireNumber',
    password_require_special: 'page.systemSettings.passwordRequireSpecial',
    password_expire_days: 'page.systemSettings.passwordExpireDays',
    login_max_attempts: 'page.systemSettings.loginMaxAttempts',
    login_lockout_minutes: 'page.systemSettings.loginLockoutMinutes',
    login_captcha_enabled: 'page.systemSettings.loginCaptchaEnabled',
    login_token_expire_days: 'page.systemSettings.loginTokenExpireDays',
    ip_restriction_enabled: 'page.systemSettings.ipRestrictionEnabled',
    ip_restriction_mode: 'page.systemSettings.ipRestrictionMode',
    ip_blacklist: 'page.systemSettings.ipBlacklist',
    ip_whitelist: 'page.systemSettings.ipWhitelist',
    sensitive_op_verify_enabled: 'page.systemSettings.sensitiveVerifyEnabled',
    sensitive_op_verify_timeout: 'page.systemSettings.sensitiveVerifyTimeout',
    log_access_enabled: 'page.systemSettings.logAccessEnabled',
    log_retention_days: 'page.systemSettings.logRetentionDays',
    banner_interval: 'page.systemSettings.bannerInterval'
  };
  return map[key] ?? (`page.systemSettings.${key}` as App.I18n.I18nKey);
}

// ==================== 权限 ====================
const canUpdate = computed(() => hasAuth('system:settings:update'));
const canViewSecurity = computed(() => hasAuth('system:settings:security:list'));
const canViewLog = computed(() => hasAuth('system:settings:log:list'));
const canDeleteLog = computed(() => hasAuth('system:settings:log:delete'));
const canExportLog = computed(() => hasAuth('system:settings:log:export'));
const canVerify = computed(() => hasAuth('system:settings:verify'));
const canViewCloudStorage = computed(() => hasAuth('system:settings:cloud:list'));
const canUpdateCloudStorage = computed(() => hasAuth('system:settings:cloud:update'));
const canViewPay = computed(() => hasAuth('system:settings:pay:list'));
const canUpdatePay = computed(() => hasAuth('system:settings:pay:update'));
const canViewAi = computed(() => canViewPay.value); // 复用 pay 权限级别（AI 是支付之后的同等敏感配置）
const canUpdateAi = computed(() => canUpdatePay.value);

// ==================== 配置数据 ====================
const activeTab = ref('basic');
const loading = ref(false);
const groups = ref<SystemConfigGroups>({ basic: [], security: [], log: [] });
// 表单模型：不同配置项值类型不同（字符串/数字/布尔/json文本）
const basicModel = reactive<Record<string, string>>({});

const securityModel = reactive<Record<string, any>>({});

// ==================== 云存储配置 ====================
const cloudLoading = ref(false);
const cloudConfig = ref<CloudStorageFullConfig>({
  provider: 'tencent',
  tencent: { enabled: false, secretId: '', secretKey: '', bucket: '', region: '', appId: '', domain: '' },
  aliyun: { enabled: false, accessKeyId: '', accessKeySecret: '', bucket: '', region: '', endpoint: '', domain: '' },
  qiniu: { enabled: false, accessKey: '', secretKey: '', bucket: '', region: '', domain: '' }
});

const cloudModel = reactive<CloudStorageFullConfig & { touched: Record<string, boolean> }>({
  provider: 'tencent',
  tencent: { enabled: false, secretId: '', secretKey: '', bucket: '', region: '', appId: '', domain: '' },
  aliyun: { enabled: false, accessKeyId: '', accessKeySecret: '', bucket: '', region: '', endpoint: '', domain: '' },
  qiniu: { enabled: false, accessKey: '', secretKey: '', bucket: '', region: '', domain: '' },
  touched: {}
});

const cloudProviderOptions = computed(() => [
  { label: $t('page.systemSettings.cloudStorageProviderTencent'), value: 'tencent' },
  { label: $t('page.systemSettings.cloudStorageProviderAliyun'), value: 'aliyun' },
  { label: $t('page.systemSettings.cloudStorageProviderQiniu'), value: 'qiniu' }
]);

const cloudProviderNames: Record<CloudStorageProvider, string> = {
  tencent: $t('page.systemSettings.cloudStorageProviderTencent'),
  aliyun: $t('page.systemSettings.cloudStorageProviderAliyun'),
  qiniu: $t('page.systemSettings.cloudStorageProviderQiniu')
};

const cloudFields: Record<
  CloudStorageProvider,
  { key: string; label: App.I18n.I18nKey; required?: boolean; type?: 'password' }[]
> = {
  tencent: [
    { key: 'secretId', label: 'page.systemSettings.cloudStorageSecretId', required: true },
    { key: 'secretKey', label: 'page.systemSettings.cloudStorageSecretKey', required: true, type: 'password' },
    { key: 'bucket', label: 'page.systemSettings.cloudStorageBucket', required: true },
    { key: 'region', label: 'page.systemSettings.cloudStorageRegion', required: true },
    { key: 'appId', label: 'page.systemSettings.cloudStorageAppId' },
    { key: 'domain', label: 'page.systemSettings.cloudStorageDomain' }
  ],
  aliyun: [
    { key: 'accessKeyId', label: 'page.systemSettings.cloudStorageSecretId', required: true },
    { key: 'accessKeySecret', label: 'page.systemSettings.cloudStorageAccessKeySecret', required: true, type: 'password' },
    { key: 'bucket', label: 'page.systemSettings.cloudStorageBucket', required: true },
    { key: 'region', label: 'page.systemSettings.cloudStorageRegion', required: true },
    { key: 'endpoint', label: 'page.systemSettings.cloudStorageEndpoint' },
    { key: 'domain', label: 'page.systemSettings.cloudStorageDomain' }
  ],
  qiniu: [
    { key: 'accessKey', label: 'page.systemSettings.cloudStorageAccessKey', required: true },
    { key: 'secretKey', label: 'page.systemSettings.cloudStorageSecretKey', required: true, type: 'password' },
    { key: 'bucket', label: 'page.systemSettings.cloudStorageBucket', required: true },
    { key: 'region', label: 'page.systemSettings.cloudStorageRegion' },
    { key: 'domain', label: 'page.systemSettings.cloudStorageDomain' }
  ]
};

function isMasked(value: string): boolean {
  return typeof value === 'string' && value.includes('*');
}

function cloudFieldValue(provider: CloudStorageProvider, key: string): string {
  return String((cloudModel[provider] as unknown as Record<string, string>)[key] ?? '');
}

function updateCloudField(provider: CloudStorageProvider, key: string, value: string) {
  (cloudModel[provider] as unknown as Record<string, string>)[key] = value;
}

function handleCloudFieldFocus(provider: CloudStorageProvider, key: string) {
  if (isMasked(cloudFieldValue(provider, key))) {
    updateCloudField(provider, key, '');
    cloudModel.touched[`${provider}.${key}`] = true;
  }
}

async function loadCloudStorageConfig() {
  if (!canViewCloudStorage.value) return;
  cloudLoading.value = true;
  try {
    const { data } = await fetchCloudStorageConfig();
    if (!data) return;
    cloudConfig.value = data;
    resetCloudModel();
  } finally {
    cloudLoading.value = false;
  }
}

function resetCloudModel() {
  const cfg = cloudConfig.value;
  cloudModel.provider = cfg.provider;
  for (const p of Object.keys(cloudFields) as CloudStorageProvider[]) {
    const target = cfg[p];
    const src = cloudModel[p];
    for (const field of cloudFields[p]) {
      const value = (target as unknown as Record<string, unknown>)[field.key];
      (src as unknown as Record<string, string>)[field.key] = String(value ?? '');
    }
    src.enabled = target.enabled;
  }
  cloudModel.touched = {};
}

function validateCloudStorage(): boolean {
  const providers: CloudStorageProvider[] = ['tencent', 'aliyun', 'qiniu'];
  for (const p of providers) {
    const model = cloudModel[p];
    if (!model.enabled) continue;
    for (const field of cloudFields[p]) {
      if (!field.required) continue;
      const value = String((model as unknown as Record<string, string>)[field.key] || '').trim();
      if (value === '' || isMasked(value)) {
        message.error(`${cloudProviderNames[p]} - ${$t(field.label)} ${$t('page.systemSettings.cloudStorageRequired')}`);
        return false;
      }
    }
  }
  return true;
}

async function handleSaveCloudStorage() {
  if (!canUpdateCloudStorage.value) return;
  if (!(await ensureVerified())) return;
  if (!validateCloudStorage()) return;

  const payload: CloudStorageFullConfig = {
    provider: cloudModel.provider,
    tencent: { ...cloudModel.tencent },
    aliyun: { ...cloudModel.aliyun },
    qiniu: { ...cloudModel.qiniu }
  };

  // 过滤掉仍被脱敏的敏感字段，避免用掩码覆盖真实密钥
  const sensitiveFields: Record<CloudStorageProvider, string[]> = {
    tencent: ['secretKey'],
    aliyun: ['accessKeySecret'],
    qiniu: ['secretKey']
  };
  for (const p of Object.keys(sensitiveFields) as CloudStorageProvider[]) {
    for (const key of sensitiveFields[p]) {
      const value = String((payload[p] as unknown as Record<string, string>)[key] || '');
      if (isMasked(value)) {
        (payload[p] as unknown as Record<string, string>)[key] = '';
      }
    }
  }

  const { error } = await fetchSaveCloudStorageConfig(payload);
  if (!error) {
    message.success($t('page.systemSettings.cloudStorageSaveSuccess'));
    await loadCloudStorageConfig();
  }
}

/** json 数组 <-> textarea 文本 */
function jsonToText(value: unknown): string {
  return Array.isArray(value) ? (value as string[]).join('\n') : String(value ?? '');
}
function textToJson(text: string): string {
  return JSON.stringify(text.split('\n').map(s => s.trim()).filter(Boolean));
}

// ==================== 支付配置 ====================
const payLoading = ref(false);
const paySaving = ref(false);
const payTesting = ref(false);
const payConfig = ref<PayFullConfig>({
  provider: 'wxpay',
  wxpay: { enabled: false, appId: '', mchId: '', mchSerialNo: '', privateKey: '', apiV3Key: '', notifyUrl: '', platformPublicKey: '', statusNotifyUrl: '' },
  alipay: { enabled: false, appId: '', privateKey: '', alipayPublicKey: '', notifyUrl: '', statusNotifyUrl: '' }
});

const payModel = reactive<PayFullConfig>({
  provider: 'wxpay',
  wxpay: { enabled: false, appId: '', mchId: '', mchSerialNo: '', privateKey: '', apiV3Key: '', notifyUrl: '', platformPublicKey: '', statusNotifyUrl: '' },
  alipay: { enabled: false, appId: '', privateKey: '', alipayPublicKey: '', notifyUrl: '', statusNotifyUrl: '' }
});

const payProviderOptions = computed(() => [
  { label: $t('page.systemSettings.payProviderWxpay'), value: 'wxpay' },
  { label: $t('page.systemSettings.payProviderAlipay'), value: 'alipay' }
]);

const payProviderNames: Record<PayProvider, string> = {
  wxpay: $t('page.systemSettings.payProviderWxpay'),
  alipay: $t('page.systemSettings.payProviderAlipay')
};

interface PayField {
  key: string;
  label: App.I18n.I18nKey;
  required?: boolean;
  type?: 'password' | 'textarea';
}

const payFields: Record<PayProvider, PayField[]> = {
  wxpay: [
    { key: 'appId', label: 'page.systemSettings.payAppId', required: true },
    { key: 'mchId', label: 'page.systemSettings.payMchId', required: true },
    { key: 'mchSerialNo', label: 'page.systemSettings.payMchSerialNo', required: true },
    { key: 'privateKey', label: 'page.systemSettings.payPrivateKey', required: true, type: 'textarea' },
    { key: 'apiV3Key', label: 'page.systemSettings.payApiV3Key', required: true, type: 'password' },
    { key: 'notifyUrl', label: 'page.systemSettings.payNotifyUrl', required: true },
    { key: 'platformPublicKey', label: 'page.systemSettings.payPlatformPublicKey', type: 'textarea' },
    { key: 'statusNotifyUrl', label: 'page.systemSettings.payStatusNotifyUrl' }
  ],
  alipay: [
    { key: 'appId', label: 'page.systemSettings.payAppId', required: true },
    { key: 'privateKey', label: 'page.systemSettings.payPrivateKey', required: true, type: 'textarea' },
    { key: 'alipayPublicKey', label: 'page.systemSettings.payAlipayPublicKey', required: true, type: 'textarea' },
    { key: 'notifyUrl', label: 'page.systemSettings.payNotifyUrl', required: true },
    { key: 'statusNotifyUrl', label: 'page.systemSettings.payStatusNotifyUrl' }
  ]
};

const paySensitiveFields: Record<PayProvider, string[]> = {
  wxpay: ['privateKey', 'apiV3Key', 'platformPublicKey'],
  alipay: ['privateKey', 'alipayPublicKey']
};

function payFieldValue(provider: PayProvider, key: string): string {
  return String((payModel[provider] as unknown as Record<string, string>)[key] ?? '');
}

function updatePayField(provider: PayProvider, key: string, value: string) {
  (payModel[provider] as unknown as Record<string, string>)[key] = value;
}

function handlePayFieldFocus(provider: PayProvider, key: string) {
  if (isMasked(payFieldValue(provider, key))) {
    updatePayField(provider, key, '');
  }
}

async function loadPayConfig() {
  if (!canViewPay.value) return;
  payLoading.value = true;
  try {
    const { data } = await fetchPayConfig();
    if (!data) return;
    payConfig.value = data;
    resetPayModel();
  } finally {
    payLoading.value = false;
  }
}

function resetPayModel() {
  const cfg = payConfig.value;
  payModel.provider = cfg.provider;
  for (const p of Object.keys(payFields) as PayProvider[]) {
    const target = cfg[p];
    const src = payModel[p];
    for (const field of payFields[p]) {
      const value = (target as unknown as Record<string, unknown>)[field.key];
      (src as unknown as Record<string, string>)[field.key] = String(value ?? '');
    }
    src.enabled = target.enabled;
  }
}

function isValidUrl(value: string): boolean {
  return /^https?:\/\/.+/.test(value);
}

function validatePayConfig(): boolean {
  const providers: PayProvider[] = ['wxpay', 'alipay'];
  for (const p of providers) {
    const model = payModel[p];
    for (const field of payFields[p]) {
      const value = String((model as unknown as Record<string, string>)[field.key] || '').trim();
      if (field.required && model.enabled && (value === '' || isMasked(value))) {
        message.error(`${payProviderNames[p]} - ${$t(field.label)} ${$t('page.systemSettings.payRequired')}`);
        return false;
      }
      if (value && (field.key === 'notifyUrl' || field.key === 'statusNotifyUrl') && !isValidUrl(value)) {
        message.error(`${payProviderNames[p]} - ${$t(field.label)} URL 格式不正确（需 http/https 开头）`);
        return false;
      }
    }
  }
  return true;
}

async function handleSavePay() {
  if (!canUpdatePay.value) return;
  if (!(await ensureVerified())) return;
  if (!validatePayConfig()) return;

  const payload: PayFullConfig = {
    provider: payModel.provider,
    wxpay: { ...payModel.wxpay },
    alipay: { ...payModel.alipay }
  };

  // 掩码值置空表示不修改，由服务端保留原值；可选 URL 空串转 undefined，避免 IsUrl 拒绝空串
  for (const p of Object.keys(paySensitiveFields) as PayProvider[]) {
    const cfg = payload[p] as unknown as Record<string, string | undefined>;
    for (const key of paySensitiveFields[p]) {
      const value = String(cfg[key] || '');
      if (isMasked(value)) {
        cfg[key] = '';
      }
    }
    if (!cfg.statusNotifyUrl?.trim()) cfg.statusNotifyUrl = undefined;
  }

  paySaving.value = true;
  try {
    const { error } = await fetchSavePayConfig(payload);
    if (!error) {
      message.success($t('page.systemSettings.paySaveSuccess'));
      await loadPayConfig();
    }
  } finally {
    paySaving.value = false;
  }
}

async function handleTestPay(provider: PayProvider) {
  if (!canUpdatePay.value) return;
  payTesting.value = true;
  try {
    const { data, error } = await fetchTestPayConnection(provider);
    if (!error && data) {
      if (data.success) {
        message.success(`${payProviderNames[provider]}：${data.message || $t('page.systemSettings.payTestSuccess')}`);
      } else {
        message.error(`${payProviderNames[provider]}：${data.message || $t('page.systemSettings.payTestFailed')}`);
      }
    }
  } finally {
    payTesting.value = false;
  }
}

// ==================== AI / LLM 大模型配置（识典古籍对标 · 阶段 2 基础设施） ====================
const aiLoading = ref(false);
const aiSaving = ref(false);
const aiModel = reactive({
  provider: 'deepseek',
  apiKey: '',
  apiKeyMasked: false,
  model: 'deepseek-chat',
  providerOptions: [
    { label: 'DeepSeek（推荐，性价比最高）', value: 'deepseek' },
    { label: '豆包 Doubao（字节跳动）', value: 'doubao' },
    { label: '通义千问 Qwen（阿里云）', value: 'qwen' }
  ] as { label: string; value: string }[]
});
const aiConfigItems = ref<SystemConfigItem[]>([]); // sys_config 表里 llm_* 三条记录的 id

async function loadAiConfig() {
  aiLoading.value = true;
  try {
    // 直接查 sys_config 的 ai 分组
    const { data } = await fetchSystemConfigGroups();
    if (!data) return;

    // 从所有组里过滤出 llm_ 开头的配置项（兜底 basic/security/ai 三个常见位置）
    const sources = [data.basic, data.security, data.ai].filter(Boolean) as SystemConfigItem[][];
    const allAi = sources
      .flat()
      .filter(item => String(item.configKey).startsWith('llm_'));
    aiConfigItems.value = allAi as unknown as SystemConfigItem[];

    // 填值
    const map = new Map(allAi.map(item => [item.configKey, item]));
    const providerItem = map.get('llm_provider');
    const apiKeyItem = map.get('llm_api_key');
    const modelItem = map.get('llm_model');

    aiModel.provider = String(providerItem?.configValue || 'deepseek');
    aiModel.model = String(modelItem?.configValue || 'deepseek-chat');

    const rawKey = String(apiKeyItem?.configValue || '');
    if (rawKey && rawKey.length > 0) {
      aiModel.apiKey = rawKey; // 实际值（可能是加密的）
      aiModel.apiKeyMasked = true;
    } else {
      aiModel.apiKey = '';
      aiModel.apiKeyMasked = false;
    }
  } finally {
    aiLoading.value = false;
  }
}

async function handleSaveAi() {
  if (!canUpdateAi.value) return;
  if (!(await ensureVerified())) return;

  aiSaving.value = true;
  try {
    // 验证
    if (!aiModel.apiKey.trim()) {
      message.error('请填写 LLM API Key');
      return;
    }

    // 构建保存项（用 config id 更新）
    const keyMap = new Map(aiConfigItems.value.map(item => [item.configKey, item]));
    const saveItems = [] as { id: number; configValue: string }[];

    // provider
    const providerItem = keyMap.get('llm_provider');
    if (providerItem) saveItems.push({ id: providerItem.id, configValue: aiModel.provider });

    // model
    const modelItem = keyMap.get('llm_model');
    if (modelItem) saveItems.push({ id: modelItem.id, configValue: aiModel.model.trim() });

    // apiKey：如果用户清空了掩码（重新输入了），保存新值；如果还是掩码，跳过（服务端保留原值）
    const apiKeyItem = keyMap.get('llm_api_key');
    if (apiKeyItem) {
      const raw = aiModel.apiKey;
      if (!aiModel.apiKeyMasked || (aiModel.apiKey.trim() && aiModel.apiKey.trim() !== '********')) {
        // 用户输入了新值，保存（后端会自动加密）
        saveItems.push({ id: apiKeyItem.id, configValue: raw });
      }
      // 如果还是掩码，跳过 → 服务端保留原值
    }

    if (saveItems.length === 0) {
      message.info('没有需要保存的更改');
      return;
    }

    const { error } = await fetchSaveSystemConfigBatch(saveItems);
    if (!error) {
      message.success('AI 大模型配置已保存（API Key 已自动加密）');
      aiModel.apiKeyMasked = true;
    }
  } finally {
    aiSaving.value = false;
  }
}

function onAiKeyFocus() {
  // 聚焦时清空掩码，让用户可以重新输入
  if (aiModel.apiKeyMasked) {
    aiModel.apiKey = '';
    aiModel.apiKeyMasked = false;
  }
}

function aiProviderDesc(provider: string): string {
  return {
    deepseek: '性价比最高，中文能力强，OpenAI 兼容。推荐 deepseek-chat 模型。',
    doubao: '字节跳动豆包，和识典古籍同家。推荐 doubao-pro-32k 模型。',
    qwen: '阿里云通义千问，国内生态好。推荐 qwen-plus 模型。'
  }[provider] || '';
}

/** 提供商 → 默认模型映射 */
const PROVIDER_DEFAULT_MODEL: Record<string, string> = {
  deepseek: 'deepseek-chat',
  doubao: 'doubao-pro-32k',
  qwen: 'qwen-plus'
};

// 切换提供商时，自动填入推荐模型（仅在 model 还是当前 provider 的默认值时才联动，避免覆盖用户自定义输入）
watch(() => aiModel.provider, (newProvider, oldProvider) => {
  const oldDefault = PROVIDER_DEFAULT_MODEL[oldProvider];
  if (!aiModel.model.trim() || (oldDefault && aiModel.model.trim() === oldDefault)) {
    aiModel.model = PROVIDER_DEFAULT_MODEL[newProvider] ?? '';
  }
});

// ==================== TTS 语音合成配置 ====================
const ttsLoading = ref(false);
const ttsSaving = ref(false);
const ttsReloading = ref(false);
const ttsConfig = ref<TtsFullConfig>({
  provider: 'edge-tts',
  tencent: { secretId: '', secretKey: '' },
  volcengine: { accessKey: '', secretKey: '', appId: '', cluster: '' },
  providers: [],
  current: { provider: 'edge-tts', label: '', voices: [], configured: true }
});

const ttsModel = reactive({
  provider: 'edge-tts' as TtsProvider,
  tencent: { secretId: '', secretKey: '' },
  volcengine: { accessKey: '', secretKey: '', appId: '', cluster: '' },
  tencentMasked: { secretId: false, secretKey: false },
  volcengineMasked: { accessKey: false, secretKey: false, appId: false, cluster: false }
});

const ttsProviderOptions = computed(() => [
  { label: '微软 Edge Read Aloud（免费，需服务器可访问 edge.microsoft.com）', value: 'edge-tts' },
  { label: '腾讯云语音合成（商用付费，¥0.1/千字符）', value: 'tencent' },
  { label: '火山引擎/豆包 TTS（商用付费，情感控制最强，¥0.3-0.5/千字符）', value: 'volcengine' },
  { label: '开发 Mock（静音占位，仅调试用）', value: 'mock' }
]);

async function loadTtsConfig() {
  ttsLoading.value = true;
  try {
    const { data } = await fetchTtsConfig();
    if (!data) return;
    ttsConfig.value = data;
    ttsModel.provider = data.provider;

    // 腾讯云
    if (data.tencent) {
      ttsModel.tencent.secretId = data.tencent.secretId || '';
      ttsModel.tencent.secretKey = data.tencent.secretKey || '';
      ttsModel.tencentMasked.secretId = !!data.tencent.secretId;
      ttsModel.tencentMasked.secretKey = !!data.tencent.secretKey;
      if (ttsModel.tencentMasked.secretId) ttsModel.tencent.secretId = '********';
      if (ttsModel.tencentMasked.secretKey) ttsModel.tencent.secretKey = '********';
    }

    // 火山引擎
    if (data.volcengine) {
      ttsModel.volcengine.accessKey = data.volcengine.accessKey || '';
      ttsModel.volcengine.secretKey = data.volcengine.secretKey || '';
      ttsModel.volcengine.appId = data.volcengine.appId || '';
      ttsModel.volcengine.cluster = data.volcengine.cluster || '';
      ttsModel.volcengineMasked.accessKey = !!data.volcengine.accessKey;
      ttsModel.volcengineMasked.secretKey = !!data.volcengine.secretKey;
      ttsModel.volcengineMasked.appId = !!data.volcengine.appId;
      ttsModel.volcengineMasked.cluster = !!data.volcengine.cluster;
      if (ttsModel.volcengineMasked.accessKey) ttsModel.volcengine.accessKey = '********';
      if (ttsModel.volcengineMasked.secretKey) ttsModel.volcengine.secretKey = '********';
      if (ttsModel.volcengineMasked.appId) ttsModel.volcengine.appId = '********';
      if (ttsModel.volcengineMasked.cluster) ttsModel.volcengine.cluster = '********';
    }
  } finally {
    ttsLoading.value = false;
  }
}

function onTtsFieldFocus(provider: 'tencent' | 'volcengine', field: string) {
  const maskKey = `${provider}Masked` as 'tencentMasked' | 'volcengineMasked';
  if ((ttsModel[maskKey] as Record<string, boolean>)[field]) {
    (ttsModel[provider] as Record<string, string>)[field] = '';
    (ttsModel[maskKey] as Record<string, boolean>)[field] = false;
  }
}

async function handleSaveTts() {
  if (!(await ensureVerified())) return;
  ttsSaving.value = true;
  try {
    const payload: any = { provider: ttsModel.provider };

    if (ttsModel.provider === 'tencent') {
      payload.tencent = {};
      if (ttsModel.tencentMasked.secretId) {
        // 掩码 → 保留原值（不传）
      } else {
        payload.tencent.secretId = ttsModel.tencent.secretId;
      }
      if (ttsModel.tencentMasked.secretKey) { /* 不传 */ }
      else { payload.tencent.secretKey = ttsModel.tencent.secretKey; }
    }
    if (ttsModel.provider === 'volcengine') {
      payload.volcengine = {};
      const fields = ['accessKey', 'secretKey', 'appId', 'cluster'] as const;
      for (const f of fields) {
        if (ttsModel.volcengineMasked[f]) { /* 掩码 → 不传 */ }
        else { payload.volcengine[f] = ttsModel.volcengine[f]; }
      }
    }

    const { data, error } = await fetchSaveTtsConfig(payload);
    if (!error && data?.success) {
      message.success(data.message || 'TTS 配置已保存');
      await handleReloadTts();
    }
  } finally {
    ttsSaving.value = false;
  }
}

async function handleReloadTts() {
  ttsReloading.value = true;
  try {
    const { data, error } = await fetchReloadTts();
    if (!error && data?.success) {
      message.success(`已切换到 ${data.provider.label || data.provider.provider}`);
      await loadTtsConfig();
    } else if (error) {
      message.error('热重载失败，请重启服务');
    }
  } finally {
    ttsReloading.value = false;
  }
}

function ttsProviderDetail(key: TtsProvider): TtsProviderDetail | undefined {
  return ttsConfig.value.providers.find(p => p.key === key);
}

const canViewTts = computed(() => hasAuth('system:settings:cloud:list'));
const canUpdateTts = computed(() => hasAuth('system:settings:cloud:update'));

async function loadConfigs() {
  loading.value = true;
  try {
    const { data } = await fetchSystemConfigGroups();
    if (!data) return;
    groups.value = data;

    for (const item of data.basic) {
      basicModel[item.configKey] = String(item.configValue ?? '');
    }
    for (const item of data.security) {
      securityModel[item.configKey] = item.valueType === 'json' ? jsonToText(item.configValue) : item.configValue;
    }
  } finally {
    loading.value = false;
  }
}

/** 保存基础配置 */
async function handleSaveBasic() {
  if (!canUpdate.value) return;
  const items = groups.value.basic.map(item => ({ id: item.id, configValue: basicModel[item.configKey] }));
  const { error } = await fetchSaveSystemConfigBatch(items);
  if (!error) {
    message.success($t('page.systemSettings.saveSuccess'));
    loadConfigs();
  }
}

/** 保存安全设置 */
async function handleSaveSecurity() {
  if (!canUpdate.value) return;
  if (!(await ensureVerified())) return;
  const items = groups.value.security.map(item => ({
    id: item.id,
    configValue:
      item.valueType === 'json' ? textToJson(String(securityModel[item.configKey] ?? '')) : securityModel[item.configKey]
  }));
  const { error } = await fetchSaveSystemConfigBatch(items);
  if (!error) {
    message.success($t('page.systemSettings.saveSuccess'));
    loadConfigs();
  }
}

// ==================== 敏感操作二次验证 ====================
const sensitiveConfig = ref<{ enabled: boolean; timeout: number }>({ enabled: true, timeout: 120 });
const verifyModalVisible = ref(false);
const verifyLoading = ref(false);
const verifyPassword = ref('');
let pendingVerify: ((ok: boolean) => void) | null = null;
let verifiedUntil = 0;

async function loadSensitiveConfig() {
  if (!canVerify.value) return;
  try {
    const { data } = await fetchSensitiveVerifyConfig();
    if (data) sensitiveConfig.value = data;
  } catch {
    /* 忽略 */
  }
}

/** 确保通过二次验证（未启用或有效期内直接放行） */
function ensureVerified(): Promise<boolean> {
  if (!sensitiveConfig.value.enabled) return Promise.resolve(true);
  if (verifiedUntil > Date.now()) return Promise.resolve(true);
  if (!canVerify.value) {
    message.warning($t('page.systemSettings.noPermission'));
    return Promise.resolve(false);
  }

  return new Promise(resolve => {
    pendingVerify = resolve;
    verifyPassword.value = '';
    verifyModalVisible.value = true;
  });
}

async function handleVerifySubmit() {
  if (!verifyPassword.value) return;
  verifyLoading.value = true;
  try {
    const { error, data } = await fetchVerifyPassword(verifyPassword.value);
    if (!error && data?.verified) {
      verifiedUntil = Date.now() + data.expiresIn * 1000;
      message.success($t('page.systemSettings.verifySuccess'));
      verifyModalVisible.value = false;
      pendingVerify?.(true);
    } else {
      message.error($t('page.systemSettings.verifyFailed'));
      verifyPassword.value = '';
      pendingVerify?.(false);
      pendingVerify = null;
      return;
    }
  } finally {
    verifyLoading.value = false;
    pendingVerify = null;
  }
}

function handleVerifyCancel() {
  verifyModalVisible.value = false;
  pendingVerify?.(false);
  pendingVerify = null;
}

// ==================== 日志查看 ====================
const logLoading = ref(false);
const logList = ref<SystemLogItem[]>([]);
const logTotal = ref(0);
const logPage = ref(1);
const logPageSize = ref(10);
const logStats = ref<{ operation: number; error: number; access: number }>({ operation: 0, error: 0, access: 0 });

const logFilters = reactive<{
  logType: string | null;
  keyword: string;
  operator: string;
  timeRange: [string, string] | null;
}>({
  logType: null,
  keyword: '',
  operator: '',
  timeRange: null
});

const logTypeOptions = computed(() => [
  { label: $t('page.systemSettings.logTypeOperation'), value: 'operation' },
  { label: $t('page.systemSettings.logTypeError'), value: 'error' },
  { label: $t('page.systemSettings.logTypeAccess'), value: 'access' }
]);

const logTypeNames: Record<string, string> = {
  operation: $t('page.systemSettings.logTypeOperation'),
  error: $t('page.systemSettings.logTypeError'),
  access: $t('page.systemSettings.logTypeAccess')
};

async function loadLogs() {
  if (!canViewLog.value) return;
  logLoading.value = true;
  try {
    const { data } = await fetchSystemLogList({
      page: logPage.value,
      pageSize: logPageSize.value,
      logType: logFilters.logType || undefined,
      keyword: logFilters.keyword || undefined,
      operator: logFilters.operator || undefined,
      startTime: logFilters.timeRange?.[0] || undefined,
      endTime: logFilters.timeRange?.[1] || undefined
    });
    if (data) {
      logList.value = data.list;
      logTotal.value = data.total;
    }
  } finally {
    logLoading.value = false;
  }
}

async function loadLogStats() {
  if (!canViewLog.value) return;
  try {
    const { data } = await fetchSystemLogStats();
    if (data) logStats.value = data;
  } catch {
    /* 忽略 */
  }
}

function handleLogSearch() {
  logPage.value = 1;
  loadLogs();
}

function handleLogReset() {
  logFilters.logType = null;
  logFilters.keyword = '';
  logFilters.operator = '';
  logFilters.timeRange = null;
  logPage.value = 1;
  loadLogs();
}

async function handleExport() {
  if (!canExportLog.value) return;
  try {
    const blob = await fetchSystemLogExport({
      logType: logFilters.logType || undefined,
      keyword: logFilters.keyword || undefined,
      operator: logFilters.operator || undefined,
      startTime: logFilters.timeRange?.[0] || undefined,
      endTime: logFilters.timeRange?.[1] || undefined
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `system-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    message.success($t('page.systemSettings.exportSuccess'));
  } catch {
    message.error($t('page.systemSettings.exportFailed'));
  }
}

async function handleClean() {
  if (!canDeleteLog.value) return;
  if (!(await ensureVerified())) return;
  dialog.warning({
    title: $t('page.systemSettings.clean'),
    content: $t('page.systemSettings.cleanConfirm'),
    positiveText: $t('common.confirm'),
    negativeText: $t('common.cancel'),
    onPositiveClick: async () => {
      const { error } = await fetchSystemLogClean({
        logType: logFilters.logType || undefined,
        startTime: logFilters.timeRange?.[0] || undefined,
        endTime: logFilters.timeRange?.[1] || undefined
      });
      if (!error) {
        message.success($t('page.systemSettings.cleanSuccess'));
        loadLogs();
        loadLogStats();
      }
    }
  });
}

async function handleDeleteLog(row: SystemLogItem) {
  if (!canDeleteLog.value) return;
  if (!(await ensureVerified())) return;
  dialog.warning({
    title: $t('page.systemSettings.delete'),
    content: $t('page.systemSettings.deleteConfirm'),
    positiveText: $t('common.confirm'),
    negativeText: $t('common.cancel'),
    onPositiveClick: async () => {
      const { error } = await fetchDeleteSystemLog(row.id);
      if (!error) {
        message.success($t('page.systemSettings.deleteSuccess'));
        loadLogs();
        loadLogStats();
      }
    }
  });
}

const detailModalVisible = ref(false);
const detailLoading = ref(false);
const detailRow = ref<SystemLogItem | null>(null);

async function handleViewDetail(row: SystemLogItem) {
  detailLoading.value = true;
  detailModalVisible.value = true;
  try {
    const { data } = await fetchSystemLogDetail(row.id);
    detailRow.value = data || row;
  } finally {
    detailLoading.value = false;
  }
}

const columns = computed(() => {
  return [
    {
      title: 'ID',
      key: 'id',
      width: 70,
      render: (row: SystemLogItem) => h('span', row.id)
    },
    {
      title: $t('page.systemSettings.logType'),
      key: 'logType',
      width: 100,
      render: (row: SystemLogItem) =>
        h(
          'span',
          {
            class:
              row.logType === 'error' ? 'text-red-500' : row.logType === 'access' ? 'text-blue-500' : 'text-green-500'
          },
          logTypeNames[row.logType] || row.logType
        )
    },
    { title: $t('page.systemSettings.action'), key: 'action', width: 100, ellipsis: { tooltip: true } },
    { title: $t('page.systemSettings.module'), key: 'module', width: 110 },
    { title: $t('page.systemSettings.operator'), key: 'operator', width: 110 },
    { title: $t('page.systemSettings.method'), key: 'method', width: 70 },
    { title: $t('page.systemSettings.ip'), key: 'ip', width: 120, ellipsis: { tooltip: true } },
    { title: $t('page.systemSettings.status'), key: 'status', width: 75 },
    {
      title: $t('page.systemSettings.success'),
      key: 'success',
      width: 70,
      render: (row: SystemLogItem) =>
        h(
          'span',
          { class: row.success === 1 ? 'text-green-500' : 'text-red-500' },
          row.success === 1 ? $t('page.systemSettings.successYes') : $t('page.systemSettings.successNo')
        )
    },
    { title: $t('page.systemSettings.costTime'), key: 'costTime', width: 90 },
    { title: $t('page.systemSettings.createTime'), key: 'createTime', width: 165, ellipsis: { tooltip: true } },
    {
      title: $t('common.operate'),
      key: 'actions',
      width: 140,
      render: (row: SystemLogItem) =>
        h('div', { class: 'flex gap-12px' }, [
          h(
            'a',
            { class: 'text-blue-600 cursor-pointer', onClick: () => handleViewDetail(row) },
            { default: () => $t('page.systemSettings.viewDetail') }
          ),
          canDeleteLog.value &&
            h(
              'a',
              { class: 'text-red-600 cursor-pointer', onClick: () => handleDeleteLog(row) },
              { default: () => $t('common.delete') }
            )
        ])
    }
  ];
});

/** 切换到日志 Tab 时加载日志数据 */
watch(activeTab, tab => {
  if (tab === 'log' && canViewLog.value) {
    loadLogs();
    loadLogStats();
  }
  if (tab === 'cloud' && canViewCloudStorage.value) {
    loadCloudStorageConfig();
  }
  if (tab === 'pay' && canViewPay.value) {
    loadPayConfig();
  }
  if (tab === 'ai' && canViewAi.value) {
    loadAiConfig();
  }
  if (tab === 'tts' && canViewTts.value) {
    loadTtsConfig();
  }
});

onMounted(() => {
  loadConfigs();
  loadSensitiveConfig();
  loadCloudStorageConfig();
  loadPayConfig();
  if (canViewAi.value) loadAiConfig();
  if (canViewTts.value) loadTtsConfig();
});
</script>

<template>
  <div class="page-container">
    <div class="mb-16px">
      <h2 class="text-20px font-600 mb-4px">{{ $t('page.systemSettings.title') }}</h2>
      <p class="text-14px text-#999">{{ $t('page.systemSettings.description') }}</p>
    </div>

    <NTabs v-model:value="activeTab" type="line" animated>
      <NTabPane name="basic" :tab="$t('page.systemSettings.basic')" />
      <NTabPane
        name="log"
        :tab="`${$t('page.systemSettings.log')} (${logStats.operation + logStats.error + logStats.access})`"
      />
      <NTabPane name="security" :tab="$t('page.systemSettings.security')" />
      <NTabPane name="cloud" :tab="$t('page.systemSettings.cloudStorage')" />
      <NTabPane name="pay" :tab="$t('page.systemSettings.payConfig')" />
      <NTabPane v-if="canViewAi" name="ai" tab="AI 大模型" />
      <NTabPane v-if="canViewTts" name="tts" tab="听书朗读 TTS" />
    </NTabs>

    <div v-if="loading && activeTab !== 'log'" class="mt-24px">
      <NSkeleton v-for="i in 5" :key="i" text style="margin-bottom: 12px" />
    </div>

    <!-- 基础配置面板 -->
    <div v-else-if="activeTab === 'basic'" class="mt-16px max-w-720px mx-auto">
      <NCard :bordered="false" class="shadow-sm">
        <template #header>{{ $t('page.systemSettings.basic') }}</template>
        <NForm label-placement="left" :label-width="basicLabelWidth" :show-feedback="false">
          <NFormItem
            v-for="item in groups.basic"
            :key="item.id"
            :label="$t(fieldKeyOf(item.configKey))"
          >
            <ImageUpload
              v-if="item.configKey === 'system_logo'"
              v-model:value="basicModel[item.configKey]"
              :disabled="!canUpdate"
              :max-size="2"
            />
            <NInput
              v-else
              v-model:value="basicModel[item.configKey]"
              :placeholder="item.remark"
              :disabled="!canUpdate"
              clearable
            />
          </NFormItem>
        </NForm>
        <template #footer>
          <div class="flex justify-end gap-12px">
            <NButton v-if="canUpdate" type="primary" :loading="loading" @click="handleSaveBasic">
              {{ $t('page.systemSettings.save') }}
            </NButton>
          </div>
        </template>
      </NCard>
    </div>

    <!-- 日志查看面板 -->
    <div v-else-if="activeTab === 'log'" class="mt-16px">
      <NCard v-if="canViewLog" :bordered="false" class="shadow-sm">
        <div class="flex items-center gap-12px mb-16px">
          <NSelect
            v-model:value="logFilters.logType"
            class="w-100px shrink-0"
            clearable
            :options="logTypeOptions"
            :placeholder="$t('page.systemSettings.logType')"
          />
          <NInput
            v-model:value="logFilters.keyword"
            class="flex-1 min-w-0"
            clearable
            :placeholder="$t('page.systemSettings.keywordPlaceholder')"
          />
          <NInput
            v-model:value="logFilters.operator"
            class="w-90px max-w-90px shrink-0"
            clearable
            :placeholder="$t('page.systemSettings.operator')"
          />
          <NDatePicker
            v-model:formatted-value="logFilters.timeRange"
            type="daterange"
            value-format="yyyy-MM-dd HH:mm:ss"
            class="w-190px shrink-0"
            clearable
          />
          <NButton class="shrink-0" type="primary" @click="handleLogSearch">{{ $t('page.systemSettings.search') }}</NButton>
          <NButton class="shrink-0" @click="handleLogReset">{{ $t('page.systemSettings.refresh') }}</NButton>
          <NButton v-if="canExportLog" class="shrink-0" :loading="logLoading" @click="handleExport">
            {{ $t('page.systemSettings.export') }}
          </NButton>
          <NButton v-if="canDeleteLog" class="shrink-0" type="warning" :loading="logLoading" @click="handleClean">
            {{ $t('page.systemSettings.clean') }}
          </NButton>
        </div>

        <NDataTable
          remote
          :columns="columns"
          :data="logList"
          :loading="logLoading"
          :row-key="(row: SystemLogItem) => row.id"
          :scroll-x="1100"
        />
        <div class="flex justify-end mt-16px">
          <NPagination
            v-model:page="logPage"
            :page-size="logPageSize"
            :item-count="logTotal"
            show-size-picker
            :page-sizes="[10, 20, 50, 100]"
            @update:page="loadLogs"
            @update:page-size="logPageSize = $event; loadLogs()"
          />
        </div>
      </NCard>

      <NCard v-else :bordered="false" class="shadow-sm">
        <NResult
          status="403"
          :title="$t('page.systemSettings.noPermission')"
          :description="$t('page.systemSettings.noPermissionTip')"
        />
      </NCard>
    </div>

    <!-- 安全设置面板 -->
    <div v-else-if="activeTab === 'security'" class="mt-16px max-w-720px mx-auto">
      <template v-if="canViewSecurity">
        <NCard :bordered="false" class="shadow-sm mb-16px">
          <template #header>{{ $t('page.systemSettings.passwordPolicy') }}</template>
          <NForm label-placement="left" :label-width="securityLabelWidth" :show-feedback="false">
            <NFormItem :label="$t('page.systemSettings.passwordMinLength')">
              <NInputNumber
                v-model:value="securityModel.password_min_length"
                :min="1"
                :max="32"
                :disabled="!canUpdate"
                class="w-full"
              />
            </NFormItem>
            <NFormItem
              v-for="key in ['password_require_upper', 'password_require_lower', 'password_require_number', 'password_require_special']"
              :key="key"
              :label="$t(fieldKeyOf(key))"
            >
              <NSwitch v-model:value="securityModel[key]" :disabled="!canUpdate" />
            </NFormItem>
            <NFormItem :label="$t('page.systemSettings.passwordExpireDays')">
              <NInputNumber
                v-model:value="securityModel.password_expire_days"
                :min="0"
                :disabled="!canUpdate"
                class="w-full"
              >
                <template #suffix>{{ $t('page.systemSettings.passwordExpireDaysTip') }}</template>
              </NInputNumber>
            </NFormItem>
          </NForm>
        </NCard>

        <NCard :bordered="false" class="shadow-sm mb-16px">
          <template #header>{{ $t('page.systemSettings.loginSecurity') }}</template>
          <NForm label-placement="left" :label-width="securityLabelWidth" :show-feedback="false">
            <NFormItem :label="$t('page.systemSettings.loginMaxAttempts')">
              <NInputNumber
                v-model:value="securityModel.login_max_attempts"
                :min="1"
                :max="20"
                :disabled="!canUpdate"
                class="w-full"
              />
            </NFormItem>
            <NFormItem :label="$t('page.systemSettings.loginLockoutMinutes')">
              <NInputNumber
                v-model:value="securityModel.login_lockout_minutes"
                :min="1"
                :max="1440"
                :disabled="!canUpdate"
                class="w-full"
              />
            </NFormItem>
            <NFormItem :label="$t('page.systemSettings.loginCaptchaEnabled')">
              <NSwitch v-model:value="securityModel.login_captcha_enabled" :disabled="!canUpdate" />
            </NFormItem>
            <NFormItem :label="$t('page.systemSettings.loginTokenExpireDays')">
              <NInputNumber
                v-model:value="securityModel.login_token_expire_days"
                :min="1"
                :max="365"
                :disabled="!canUpdate"
                class="w-full"
              />
            </NFormItem>
          </NForm>
        </NCard>

        <NCard :bordered="false" class="shadow-sm mb-16px">
          <template #header>{{ $t('page.systemSettings.ipRestriction') }}</template>
          <NForm label-placement="left" :label-width="securityLabelWidth" :show-feedback="false">
            <NFormItem :label="$t('page.systemSettings.ipRestrictionEnabled')">
              <NSwitch v-model:value="securityModel.ip_restriction_enabled" :disabled="!canUpdate" />
            </NFormItem>
            <NFormItem :label="$t('page.systemSettings.ipRestrictionMode')">
              <NSelect
                v-model:value="securityModel.ip_restriction_mode"
                class="w-full"
                :disabled="!canUpdate"
                :options="[
                  { label: $t('page.systemSettings.ipModeBlacklist'), value: 'blacklist' },
                  { label: $t('page.systemSettings.ipModeWhitelist'), value: 'whitelist' }
                ]"
              />
            </NFormItem>
            <NFormItem :label="$t('page.systemSettings.ipBlacklist')">
              <NInput
                v-model:value="securityModel.ip_blacklist"
                type="textarea"
                :rows="4"
                :placeholder="$t('page.systemSettings.ipListTip')"
                :disabled="!canUpdate"
              />
            </NFormItem>
            <NFormItem :label="$t('page.systemSettings.ipWhitelist')">
              <NInput
                v-model:value="securityModel.ip_whitelist"
                type="textarea"
                :rows="4"
                :placeholder="$t('page.systemSettings.ipListTip')"
                :disabled="!canUpdate"
              />
            </NFormItem>
          </NForm>
        </NCard>

        <NCard :bordered="false" class="shadow-sm mb-16px">
          <template #header>{{ $t('page.systemSettings.sensitiveVerify') }}</template>
          <NForm label-placement="left" :label-width="securityLabelWidth" :show-feedback="false">
            <NFormItem :label="$t('page.systemSettings.sensitiveVerifyEnabled')">
              <NSwitch v-model:value="securityModel.sensitive_op_verify_enabled" :disabled="!canUpdate" />
            </NFormItem>
            <NFormItem :label="$t('page.systemSettings.sensitiveVerifyTimeout')">
              <NInputNumber
                v-model:value="securityModel.sensitive_op_verify_timeout"
                :min="30"
                :max="86400"
                :disabled="!canUpdate"
                class="w-full"
              >
                <template #suffix>{{ $t('page.systemSettings.sensitiveVerifyTimeoutTip') }}</template>
              </NInputNumber>
            </NFormItem>
          </NForm>
        </NCard>

        <div class="flex justify-end mb-16px">
          <NButton v-if="canUpdate" type="primary" :loading="loading" @click="handleSaveSecurity">
            {{ $t('page.systemSettings.save') }}
          </NButton>
        </div>
      </template>

      <NCard v-else :bordered="false" class="shadow-sm">
        <NResult
          status="403"
          :title="$t('page.systemSettings.noPermission')"
          :description="$t('page.systemSettings.noPermissionTip')"
        />
      </NCard>
    </div>

    <!-- 云存储配置面板 -->
    <div v-else-if="activeTab === 'cloud'" class="mt-16px">
      <NSpin :show="cloudLoading">
        <NCard v-if="canViewCloudStorage" :bordered="false" class="shadow-sm mb-16px">
          <template #header>{{ $t('page.systemSettings.cloudStorage') }}</template>
          <template #header-extra>
            <NTag type="info" size="small">{{ $t('page.systemSettings.cloudStorageTip') }}</NTag>
          </template>

          <div class="mb-24px">
            <NForm label-placement="left" label-width="140px" :show-feedback="false">
              <NFormItem :label="$t('page.systemSettings.cloudStorageProvider')">
                <NSelect
                  v-model:value="cloudModel.provider"
                  class="w-240px"
                  :disabled="!canUpdateCloudStorage"
                  :options="cloudProviderOptions"
                />
              </NFormItem>
            </NForm>
            <NAlert type="warning" :show-icon="true">{{ $t('page.systemSettings.cloudStorageMaskTip') }}</NAlert>
          </div>

          <div class="grid grid-cols-1 xl:grid-cols-3 gap-16px">
            <NCard
              v-for="provider in (['tencent', 'aliyun', 'qiniu'] as CloudStorageProvider[])"
              :key="provider"
              :bordered="true"
              class="shadow-sm"
            >
              <template #header>
                <div class="flex items-center justify-between">
                  <span>{{ cloudProviderNames[provider] }}</span>
                  <NSwitch
                    v-model:value="cloudModel[provider].enabled"
                    :disabled="!canUpdateCloudStorage"
                  >
                    <template #checked>{{ $t('page.systemSettings.cloudStorageEnabled') }}</template>
                    <template #unchecked>{{ $t('page.systemSettings.cloudStorageDisabled') }}</template>
                  </NSwitch>
                </div>
              </template>

              <NForm label-placement="left" label-width="120px" :show-feedback="false">
                <NFormItem
                  v-for="field in cloudFields[provider]"
                  :key="field.key"
                  :label="$t(field.label)"
                >
                  <NInput
                    v-model:value="(cloudModel[provider] as unknown as Record<string, string>)[field.key]"
                    :type="field.type === 'password' ? 'password' : 'text'"
                    :placeholder="field.required ? $t('page.systemSettings.cloudStorageRequired') : ''"
                    :disabled="!canUpdateCloudStorage || !cloudModel[provider].enabled"
                    :show-password-on="field.type === 'password' ? 'click' : undefined"
                    clearable
                    @focus="handleCloudFieldFocus(provider, field.key)"
                  />
                </NFormItem>
              </NForm>
            </NCard>
          </div>

          <template #footer>
            <div class="flex justify-end gap-12px">
              <NButton
                v-if="canUpdateCloudStorage"
                type="primary"
                :loading="cloudLoading"
                @click="handleSaveCloudStorage"
              >
                {{ $t('page.systemSettings.cloudStorageSave') }}
              </NButton>
            </div>
          </template>
        </NCard>

        <NCard v-else :bordered="false" class="shadow-sm">
          <NResult
            status="403"
            :title="$t('page.systemSettings.noPermission')"
            :description="$t('page.systemSettings.noPermissionTip')"
          />
        </NCard>
      </NSpin>
    </div>

    <!-- 支付配置面板 -->
    <div v-else-if="activeTab === 'pay'" class="mt-16px">
      <NSpin :show="payLoading">
        <NCard v-if="canViewPay" :bordered="false" class="shadow-sm mb-16px">
          <template #header>{{ $t('page.systemSettings.payConfig') }}</template>
          <template #header-extra>
            <NTag type="info" size="small">{{ $t('page.systemSettings.payConfigTip') }}</NTag>
          </template>

          <div class="mb-24px">
            <NForm label-placement="left" label-width="140px" :show-feedback="false">
              <NFormItem :label="$t('page.systemSettings.payProvider')">
                <NSelect
                  v-model:value="payModel.provider"
                  class="w-240px"
                  :disabled="!canUpdatePay"
                  :options="payProviderOptions"
                />
              </NFormItem>
            </NForm>
            <NAlert type="warning" :show-icon="true">{{ $t('page.systemSettings.payMaskTip') }}</NAlert>
          </div>

          <div class="grid grid-cols-1 xl:grid-cols-2 gap-16px">
            <NCard
              v-for="provider in (['wxpay', 'alipay'] as PayProvider[])"
              :key="provider"
              :bordered="true"
              class="shadow-sm"
            >
              <template #header>
                <div class="flex items-center justify-between">
                  <span>{{ payProviderNames[provider] }}</span>
                  <NSwitch
                    v-model:value="payModel[provider].enabled"
                    :disabled="!canUpdatePay"
                  >
                    <template #checked>
                      {{ provider === 'wxpay' ? $t('page.systemSettings.payWxEnabled') : $t('page.systemSettings.payAlipayEnabled') }}
                    </template>
                    <template #unchecked>
                      {{ provider === 'wxpay' ? $t('page.systemSettings.payWxEnabled') : $t('page.systemSettings.payAlipayEnabled') }}
                    </template>
                  </NSwitch>
                </div>
              </template>

              <NForm label-placement="left" label-width="130px" :show-feedback="false">
                <NFormItem
                  v-for="field in payFields[provider]"
                  :key="field.key"
                  :label="$t(field.label)"
                >
                  <NInput
                    v-model:value="(payModel[provider] as unknown as Record<string, string>)[field.key]"
                    :type="field.type === 'password' ? 'password' : field.type === 'textarea' ? 'textarea' : 'text'"
                    :placeholder="field.required ? $t('page.systemSettings.payRequired') : ''"
                    :disabled="!canUpdatePay || !payModel[provider].enabled"
                    :show-password-on="field.type === 'password' ? 'click' : undefined"
                    clearable
                    @focus="handlePayFieldFocus(provider, field.key)"
                  />
                </NFormItem>
              </NForm>

              <template #footer>
                <div class="flex justify-end">
                  <NButton
                    v-if="canUpdatePay"
                    size="small"
                    :loading="payTesting"
                    @click="handleTestPay(provider)"
                  >
                    {{ $t('page.systemSettings.payTest') }}
                  </NButton>
                </div>
              </template>
            </NCard>
          </div>

          <template #footer>
            <div class="flex justify-end gap-12px">
              <NButton
                v-if="canUpdatePay"
                type="primary"
                :loading="paySaving"
                @click="handleSavePay"
              >
                {{ $t('page.systemSettings.paySave') }}
              </NButton>
            </div>
          </template>
        </NCard>

        <NCard v-else :bordered="false" class="shadow-sm">
          <NResult
            status="403"
            :title="$t('page.systemSettings.noPermission')"
            :description="$t('page.systemSettings.noPermissionTip')"
          />
        </NCard>
      </NSpin>
    </div>

    <!-- AI / LLM 大模型配置面板（识典古籍对标 · 阶段 2 基础设施） -->
    <div v-show="activeTab === 'ai'" class="space-y-16px">
      <NSpin :show="aiLoading">
        <NCard
          v-if="canViewAi"
          title="AI 大模型 / LLM 配置"
          :bordered="false"
          class="shadow-sm"
        >
          <template #header-extra>
            <NTag type="info" size="small">识典古籍 · AI 助手依赖</NTag>
          </template>

          <NAlert
            type="info"
            :show-icon="true"
            class="mb-16px"
          >
            AI 助手、古籍自动断句注释、AI 摘要、亲属关系推理等功能均依赖大语言模型。请先申请 API Key 后在此配置。
          </NAlert>

          <NForm
            label-placement="left"
            label-width="160px"
            :show-feedback="false"
            class="space-y-12px"
          >
            <NFormItem label="服务提供商">
              <NRadioGroup
                v-model:value="aiModel.provider"
                :disabled="!canUpdateAi"
              >
                <NRadio
                  v-for="opt in aiModel.providerOptions"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </NRadio>
              </NRadioGroup>
              <div class="mt-8px text-12px text-gray-500 leading-relaxed">
                {{ aiProviderDesc(aiModel.provider) }}
              </div>
            </NFormItem>

            <NFormItem label="默认模型">
              <NInput
                v-model:value="aiModel.model"
                :disabled="!canUpdateAi"
                placeholder="deepseek-chat / doubao-pro-32k / qwen-plus"
              />
              <div class="mt-8px text-12px text-gray-500">
                各 Provider 模型名不同，参考对应官方文档
              </div>
            </NFormItem>

            <NFormItem label="API Key">
              <NInput
                v-model:value="aiModel.apiKey"
                :disabled="!canUpdateAi"
                :type="aiModel.apiKeyMasked ? 'password' : 'text'"
                :placeholder="aiModel.apiKeyMasked ? '********（已加密存储，点击清空后可重新输入）' : 'sk-xxx 或相应格式的 API Key'"
                @focus="onAiKeyFocus"
                show-password-on="click"
              />
              <div class="mt-8px text-12px text-gray-500 leading-relaxed">
                API Key 保存时将自动加密，数据库中不存储明文。修改时先点击输入框清空旧值再粘贴新 Key。
              </div>
            </NFormItem>
          </NForm>

          <NDivider />

          <div class="flex items-center gap-12px">
            <NButton
              v-if="canUpdateAi"
              type="primary"
              :loading="aiSaving"
              @click="handleSaveAi"
            >
              保存 AI 大模型配置
            </NButton>
            <NButton
              :disabled="!canUpdateAi"
              @click="loadAiConfig"
            >
              重新加载
            </NButton>
            <NTag :bordered="false" :type="aiModel.apiKeyMasked ? 'success' : 'warning'">
              {{ aiModel.apiKeyMasked ? 'API Key 已配置' : 'API Key 未配置' }}
            </NTag>
          </div>
        </NCard>

        <NCard v-else :bordered="false" class="shadow-sm">
          <NResult
            status="403"
            title="无权限"
            description="当前账号无权配置 AI 大模型参数"
          />
        </NCard>
      </NSpin>
    </div>

    <!-- TTS 听书朗读配置面板 -->
    <div v-show="activeTab === 'tts'" class="mt-16px">
      <NSpin :show="ttsLoading">
        <div v-if="canViewTts" class="max-w-960px mx-auto">
          <!-- 当前状态卡片 -->
          <NCard :bordered="false" class="shadow-sm mb-16px">
            <template #header>
              <div class="flex items-center gap-12px">
                <span class="text-16px font-600">听书朗读 TTS 服务</span>
                <NTag :type="ttsConfig.current.configured ? 'success' : 'error'" size="small">
                  {{ ttsConfig.current.configured ? '✓ 已配置' : '✗ 缺少密钥' }}
                </NTag>
                <NTag v-if="ttsConfig.current.provider !== 'edge-tts'" type="warning" size="small">商用付费</NTag>
                <NTag v-else type="info" size="small">免费</NTag>
              </div>
            </template>

            <div class="mb-16px">
              <NForm label-placement="left" label-width="140px" :show-feedback="false">
                <NFormItem label="当前 Provider">
                  <NSelect
                    v-model:value="ttsModel.provider"
                    class="w-full"
                    :disabled="!canUpdateTts"
                    :options="ttsProviderOptions"
                  />
                </NFormItem>
              </NForm>
              <NAlert type="info" :show-icon="true">
                可用音色：{{ ttsConfig.current.voices?.join(' / ') || 'edge-tts 默认' }}
              </NAlert>
            </div>

            <!-- Provider 卡片 -->
            <NCard :bordered="true" class="shadow-sm mb-16px">
              <template #header>
                <div class="flex items-center justify-between">
                  <span>微软 Edge Read Aloud</span>
                  <NTag v-if="ttsModel.provider === 'edge-tts'" type="success" size="small">← 当前使用</NTag>
                </div>
              </template>
              <div class="text-13px text-#999 mb-12px">
                免费方案，通过 WebSocket 连接 Microsoft Edge 浏览器内置的 Read Aloud 服务。
                服务器需能访问 <code>edge.microsoft.com</code>。零密钥配置。
              </div>
            </NCard>

            <NCard :bordered="true" class="shadow-sm mb-16px">
              <template #header>
                <div class="flex items-center justify-between">
                  <span>腾讯云语音合成</span>
                  <NTag v-if="ttsModel.provider === 'tencent'" type="success" size="small">← 当前使用</NTag>
                </div>
              </template>

              <div class="text-13px text-#999 mb-12px">
                商用方案，¥0.1/千字符。需在 <a href="https://console.cloud.tencent.com/tts" target="_blank" class="text-blue-600">腾讯云控制台</a> 申请 SecretId/SecretKey。
              </div>

              <NForm label-placement="left" label-width="120px" :show-feedback="false">
                <NFormItem label="SecretId">
                  <NInput
                    v-model:value="ttsModel.tencent.secretId"
                    :disabled="!canUpdateTts || ttsModel.provider !== 'tencent'"
                    @focus="onTtsFieldFocus('tencent', 'secretId')"
                    clearable
                  />
                </NFormItem>
                <NFormItem label="SecretKey">
                  <NInput
                    v-model:value="ttsModel.tencent.secretKey"
                    type="password"
                    show-password-on="click"
                    :disabled="!canUpdateTts || ttsModel.provider !== 'tencent'"
                    @focus="onTtsFieldFocus('tencent', 'secretKey')"
                    clearable
                  />
                </NFormItem>
              </NForm>
            </NCard>

            <NCard :bordered="true" class="shadow-sm mb-16px">
              <template #header>
                <div class="flex items-center justify-between">
                  <span>火山引擎 / 豆包 TTS</span>
                  <NTag v-if="ttsModel.provider === 'volcengine'" type="success" size="small">← 当前使用</NTag>
                </div>
              </template>

              <div class="text-13px text-#999 mb-12px">
                商用方案，情感控制最强（接近喜马拉雅真人水平）。¥0.3-0.5/千字符。
                需在 <a href="https://console.volcengine.com/speech/service/tts" target="_blank" class="text-blue-600">火山引擎控制台</a> 创建应用。
              </div>

              <NForm label-placement="left" label-width="130px" :show-feedback="false">
                <NFormItem label="AccessKey">
                  <NInput
                    v-model:value="ttsModel.volcengine.accessKey"
                    :disabled="!canUpdateTts || ttsModel.provider !== 'volcengine'"
                    @focus="onTtsFieldFocus('volcengine', 'accessKey')"
                    clearable
                  />
                </NFormItem>
                <NFormItem label="SecretKey">
                  <NInput
                    v-model:value="ttsModel.volcengine.secretKey"
                    type="password"
                    show-password-on="click"
                    :disabled="!canUpdateTts || ttsModel.provider !== 'volcengine'"
                    @focus="onTtsFieldFocus('volcengine', 'secretKey')"
                    clearable
                  />
                </NFormItem>
                <NFormItem label="AppID">
                  <NInput
                    v-model:value="ttsModel.volcengine.appId"
                    :disabled="!canUpdateTts || ttsModel.provider !== 'volcengine'"
                    @focus="onTtsFieldFocus('volcengine', 'appId')"
                    clearable
                  />
                </NFormItem>
                <NFormItem label="Cluster">
                  <NInput
                    v-model:value="ttsModel.volcengine.cluster"
                    :disabled="!canUpdateTts || ttsModel.provider !== 'volcengine'"
                    @focus="onTtsFieldFocus('volcengine', 'cluster')"
                    placeholder="volcano_tts_xxx 或 default"
                    clearable
                  />
                </NFormItem>
              </NForm>
            </NCard>

            <NCard :bordered="true" class="shadow-sm mb-16px">
              <template #header>
                <div class="flex items-center justify-between">
                  <span>开发 Mock（静音占位）</span>
                  <NTag v-if="ttsModel.provider === 'mock'" type="warning" size="small">← 当前使用</NTag>
                </div>
              </template>
              <div class="text-13px text-#999">仅用于前端调试，合成返回占位静音。</div>
            </NCard>

            <div class="flex justify-end gap-12px mt-16px">
              <NButton
                v-if="canUpdateTts"
                type="primary"
                :loading="ttsSaving"
                @click="handleSaveTts"
              >
                保存配置并热重载
              </NButton>
              <NButton
                v-if="canUpdateTts"
                :loading="ttsReloading"
                @click="handleReloadTts"
              >
                仅热重载
              </NButton>
            </div>
          </NCard>

          <!-- Provider 矩阵：一目了然看所有 provider 状态 -->
          <NCard :bordered="false" class="shadow-sm">
            <template #header>Provider 状态一览</template>
            <NDataTable
              :columns="[
                { title: 'Provider', key: 'label' },
                { title: '可用音色', key: 'voices', render: (row: TtsProviderDetail) => row.voices.join(', ') },
                { title: '配置状态', key: 'configured', render: (row: TtsProviderDetail) => row.configured ? '✓' : '✗' },
                { title: '当前使用', key: 'current', render: (row: TtsProviderDetail) => row.current ? '← 正在使用' : '' }
              ]"
              :data="ttsConfig.providers"
              :row-key="(row: TtsProviderDetail) => row.key"
              :bordered="false"
              size="small"
            />
          </NCard>
        </div>

        <NCard v-else :bordered="false" class="shadow-sm">
          <NResult
            status="403"
            title="无权限"
            description="当前账号无权配置 TTS 服务参数"
          />
        </NCard>
      </NSpin>
    </div>

    <!-- 二次验证弹窗 -->
    <NModal
      v-model:show="verifyModalVisible"
      preset="dialog"
      type="warning"
      :title="$t('page.systemSettings.verifyModalTitle')"
      :show-icon="false"
    >
      <NForm class="mt-16px" @submit.prevent="handleVerifySubmit">
        <NFormItem :label="$t('page.systemSettings.operator')">
          <NInput
            v-model:value="verifyPassword"
            type="password"
            show-password-on="click"
            :placeholder="$t('page.systemSettings.verifyPlaceholder')"
            @keyup.enter="handleVerifySubmit"
          />
        </NFormItem>
        <div class="flex justify-end gap-12px">
          <NButton @click="handleVerifyCancel">{{ $t('common.cancel') }}</NButton>
          <NButton type="primary" :loading="verifyLoading" @click="handleVerifySubmit">
            {{ $t('common.confirm') }}
          </NButton>
        </div>
      </NForm>
    </NModal>

    <!-- 日志详情弹窗 -->
    <NModal
      v-model:show="detailModalVisible"
      preset="card"
      :title="$t('page.systemSettings.viewDetail')"
      class="max-w-720px"
    >
      <NSpin :show="detailLoading">
        <NDescriptions v-if="detailRow" :column="1" bordered size="small" label-placement="left">
          <NDescriptionsItem :label="$t('page.systemSettings.logType')">{{ detailRow.logType }}</NDescriptionsItem>
          <NDescriptionsItem :label="$t('page.systemSettings.action')">{{ detailRow.action }}</NDescriptionsItem>
          <NDescriptionsItem :label="$t('page.systemSettings.module')">{{ detailRow.module }}</NDescriptionsItem>
          <NDescriptionsItem :label="$t('page.systemSettings.method')">
            {{ detailRow.method }} {{ detailRow.path }}
          </NDescriptionsItem>
          <NDescriptionsItem :label="$t('page.systemSettings.operator')">{{ detailRow.operator }}</NDescriptionsItem>
          <NDescriptionsItem :label="$t('page.systemSettings.ip')">{{ detailRow.ip }}</NDescriptionsItem>
          <NDescriptionsItem :label="$t('page.systemSettings.status')">{{ detailRow.status }}</NDescriptionsItem>
          <NDescriptionsItem :label="$t('page.systemSettings.createTime')">{{ detailRow.createTime }}</NDescriptionsItem>
          <NDescriptionsItem :label="$t('page.systemSettings.costTime')">{{ detailRow.costTime }} ms</NDescriptionsItem>
          <NDescriptionsItem :label="$t('page.systemSettings.detail')">
            <pre class="whitespace-pre-wrap break-all text-12px max-h-300px overflow-auto">{{ detailRow.detail || '-' }}</pre>
          </NDescriptionsItem>
        </NDescriptions>
      </NSpin>
    </NModal>
  </div>
</template>

<style scoped>
/* 优化表单行间距：以 flex gap 替代 NFormItem 默认 18px 行距，整体更紧凑 */
:deep(.n-form) {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

:deep(.n-form .n-form-item) {
  margin-bottom: 0;
}
</style>
