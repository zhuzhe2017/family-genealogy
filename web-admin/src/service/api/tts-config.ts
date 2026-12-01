import { request } from '../request';

/** TTS Provider */
export type TtsProvider = 'edge-tts' | 'tencent' | 'volcengine' | 'mock';

/** 腾讯云 TTS 配置 */
export interface TencentTtsConfig {
  secretId: string;
  secretKey: string;
}

/** 火山引擎 TTS 配置 */
export interface VolcengineTtsConfig {
  accessKey: string;
  secretKey: string;
  appId: string;
  cluster: string;
}

/** TTS Provider 详情 */
export interface TtsProviderDetail {
  key: TtsProvider;
  label: string;
  voices: string[];
  requiredKeys: string[];
  configured: boolean;
  current: boolean;
}

/** 当前 Provider 信息 */
export interface TtsCurrentInfo {
  provider: TtsProvider;
  label: string;
  voices: string[];
  configured: boolean;
}

/** 完整 TTS 配置 */
export interface TtsFullConfig {
  provider: TtsProvider;
  tencent: TencentTtsConfig;
  volcengine: VolcengineTtsConfig;
  providers: TtsProviderDetail[];
  current: TtsCurrentInfo;
}

/** 获取完整 TTS 配置 */
export function fetchTtsConfig() {
  return request<TtsFullConfig>({ url: '/tts/admin/config' });
}

/** 保存 TTS 配置 */
export function fetchSaveTtsConfig(data: Partial<TtsFullConfig>) {
  return request<{ success: boolean; message?: string }>({
    url: '/tts/admin/config',
    method: 'post',
    data
  });
}

/** 热重载 TTS provider */
export function fetchReloadTts() {
  return request<{ success: boolean; provider: TtsCurrentInfo }>({
    url: '/tts/admin/reload',
    method: 'post'
  });
}
