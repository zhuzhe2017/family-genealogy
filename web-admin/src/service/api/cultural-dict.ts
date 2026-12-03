import { request } from '../request';

export type DictCategory = 'zibei' | 'tanghao' | 'terminology' | 'suyuan';

/** 字典词条项（对应 cultural_dictionary 表行） */
export interface CulturalDictItem {
  id: number;
  category: DictCategory;
  dict_key: string;
  surname: string;
  content: string;
  source: string;
  tags: string | string[] | null;
  sort_order: number;
  status: number;
  create_by: string;
  create_time: string;
  update_time: string;
}

export interface CulturalDictListParams {
  page: number;
  pageSize: number;
  category?: DictCategory;
  keyword?: string;
  status?: number;
}

export interface CulturalDictListResult {
  list: CulturalDictItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CreateCulturalDictData {
  category: DictCategory;
  dict_key: string;
  surname?: string;
  content: string;
  source?: string;
  tags?: string | string[] | null;
  sort_order?: number;
  status?: number;
}

export interface UpdateCulturalDictData {
  category?: DictCategory;
  dict_key?: string;
  surname?: string;
  content?: string;
  source?: string;
  tags?: string | string[] | null;
  sort_order?: number;
  status?: number;
}

/** 分页列表 */
export function fetchCulturalDictList(params: CulturalDictListParams) {
  return request<CulturalDictListResult>({ url: '/cultural-dict/admin/list', params });
}

/** 创建 */
export function fetchCreateCulturalDict(data: CreateCulturalDictData) {
  return request<{ success: boolean }>({ url: '/cultural-dict/admin', method: 'post', data });
}

/** 更新 */
export function fetchUpdateCulturalDict(id: number, data: UpdateCulturalDictData) {
  return request<{ success: boolean }>({ url: `/cultural-dict/admin/${id}`, method: 'put', data });
}

/** 删除 */
export function fetchDeleteCulturalDict(id: number) {
  return request<{ success: boolean }>({ url: `/cultural-dict/admin/${id}`, method: 'delete' });
}
