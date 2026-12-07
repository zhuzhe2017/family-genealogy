<script setup lang="ts">
import { h, ref, reactive, onMounted } from 'vue';
import type { DataTableColumn, FormInst, FormRules } from 'naive-ui';
import { useMessage, useDialog, NTag, NSelect, NSwitch, NButton, NSpace } from 'naive-ui';
import { useAuth } from '@/hooks/business/auth';
import {
  fetchCulturalDictList, fetchCreateCulturalDict,
  fetchUpdateCulturalDict, fetchDeleteCulturalDict
} from '@/service/api';
import type { CulturalDictItem, DictCategory } from '@/service/api';

const message = useMessage();
const dialog = useDialog();
const { hasAuth } = useAuth();

const loading = ref(false);
const tableData = ref<CulturalDictItem[]>([]);

const categoryLabelMap: Record<DictCategory, string> = {
  zibei: '字辈',
  tanghao: '堂号',
  terminology: '家谱术语',
  suyuan: '姓氏溯源'
};

const categoryOptions = [
  { label: '字辈', value: 'zibei' as DictCategory },
  { label: '堂号', value: 'tanghao' as DictCategory },
  { label: '家谱术语', value: 'terminology' as DictCategory },
  { label: '姓氏溯源', value: 'suyuan' as DictCategory }
];

const searchParams = reactive({
  category: null as DictCategory | null,
  keyword: '',
  status: null as number | null
});

const pagination = reactive({
  page: 1,
  pageSize: 10,
  itemCount: 0,
  showSizePicker: true,
  pageSizes: [10, 20, 50, 100]
});

const statusOptions = [
  { label: '启用', value: 1 },
  { label: '禁用', value: 0 }
];

const columns: DataTableColumn<CulturalDictItem>[] = [
  { title: 'ID', key: 'id', width: 70 },
  {
    title: '分类', key: 'category', width: 100,
    render: row => h(NTag, {
      type: 'info', size: 'small',
      bordered: false,
      round: true
    }, { default: () => categoryLabelMap[row.category] || row.category })
  },
  { title: '词条', key: 'dict_key', width: 140, fixed: 'left' },
  { title: '关联姓氏', key: 'surname', width: 90, render: row => row.surname || '-' },
  {
    title: '释义', key: 'content', width: 300, ellipsis: { tooltip: true }
  },
  { title: '出处', key: 'source', width: 180, render: row => row.source || '-' },
  { title: '排序', key: 'sort_order', width: 75, align: 'center' },
  {
    title: '状态', key: 'status', width: 75, align: 'center',
    render: row => h(NSwitch, {
      value: row.status === 1,
      disabled: !hasAuth('system:cultural-dict:manage'),
      'onUpdate:value': (val: boolean) => handleToggleStatus(row, val)
    })
  },
  { title: '创建人', key: 'create_by', width: 100, render: row => row.create_by || '-' },
  { title: '更新时间', key: 'update_time', width: 170 },
  {
    title: '操作', key: 'actions', width: 150, fixed: 'right',
    render: row => h(NSpace, null, {
      default: () => [
        hasAuth('system:cultural-dict:manage') && h(NButton, { size: 'small', type: 'primary', ghost: true, onClick: () => handleEdit(row) }, { default: () => '编辑' }),
        hasAuth('system:cultural-dict:manage') && h(NButton, { size: 'small', type: 'error', ghost: true, onClick: () => handleDelete(row) }, { default: () => '删除' })
      ]
    })
  }
];

function handleSearch() {
  pagination.page = 1;
  loadData();
}

function handleReset() {
  searchParams.category = null;
  searchParams.keyword = '';
  searchParams.status = null;
  pagination.page = 1;
  loadData();
}

function handlePageChange(page: number) {
  pagination.page = page;
  loadData();
}

function handlePageSizeChange(size: number) {
  pagination.pageSize = size;
  pagination.page = 1;
  loadData();
}

async function loadData() {
  loading.value = true;
  try {
    const { data } = await fetchCulturalDictList({
      page: pagination.page,
      pageSize: pagination.pageSize,
      category: searchParams.category ?? undefined,
      keyword: searchParams.keyword || undefined,
      status: searchParams.status ?? undefined
    });
    tableData.value = data?.list || [];
    pagination.itemCount = data?.total || 0;
  } catch (err: any) {
    message.error(err?.msg || '加载失败');
  } finally {
    loading.value = false;
  }
}

// ===== 状态切换 =====
async function handleToggleStatus(row: CulturalDictItem, val: boolean) {
  try {
    await fetchUpdateCulturalDict(row.id, { status: val ? 1 : 0 });
    message.success(val ? '已启用' : '已禁用');
    loadData();
  } catch (err: any) {
    message.error(err?.msg || '操作失败');
  }
}

// ===== 新增/编辑 =====
const showModal = ref(false);
const isEdit = ref(false);
const editId = ref<number | null>(null);
const submitting = ref(false);
const formRef = ref<FormInst | null>(null);

const formData = reactive({
  category: 'tanghao' as DictCategory,
  dict_key: '',
  surname: '',
  content: '',
  source: '',
  tags: '' as string,
  sort_order: 0,
  status: 1
});

const formRules: FormRules = {
  category: [{ required: true, type: 'string', message: '请选择分类', trigger: 'change' }],
  dict_key: [{ required: true, message: '请输入词条关键字', trigger: 'blur' }],
  content: [{ required: true, message: '请输入释义内容', trigger: 'blur' }]
};

function resetForm() {
  formData.category = 'tanghao';
  formData.dict_key = '';
  formData.surname = '';
  formData.content = '';
  formData.source = '';
  formData.tags = '';
  formData.sort_order = 0;
  formData.status = 1;
}

function handleAdd() {
  isEdit.value = false;
  editId.value = null;
  resetForm();
  showModal.value = true;
}

function handleEdit(row: CulturalDictItem) {
  isEdit.value = true;
  editId.value = row.id;
  formData.category = row.category;
  formData.dict_key = row.dict_key;
  formData.surname = row.surname || '';
  formData.content = row.content;
  formData.source = row.source || '';
  // tags 可能是 JSON 字符串或数组，统一处理为逗号分隔字符串
  let tagsStr = '';
  if (row.tags) {
    try {
      const parsed = typeof row.tags === 'string' ? JSON.parse(row.tags) : row.tags;
      tagsStr = Array.isArray(parsed) ? parsed.join(', ') : String(row.tags);
    } catch {
      tagsStr = String(row.tags);
    }
  }
  formData.tags = tagsStr;
  formData.sort_order = row.sort_order;
  formData.status = row.status;
  showModal.value = true;
}

async function handleSubmit() {
  try { await formRef.value?.validate(); } catch { return; }

  submitting.value = true;
  try {
    // tags 处理：逗号分隔字符串 → JSON 数组
    const tagsArr = formData.tags
      ? formData.tags.split(/[,，]/).map(s => s.trim()).filter(Boolean)
      : null;

    const payload = {
      category: formData.category,
      dict_key: formData.dict_key.trim(),
      surname: formData.surname.trim() || undefined,
      content: formData.content.trim(),
      source: formData.source.trim() || undefined,
      tags: tagsArr,
      sort_order: Number(formData.sort_order) || 0,
      status: Number(formData.status)
    };

    if (isEdit.value && editId.value) {
      await fetchUpdateCulturalDict(editId.value, payload);
      message.success('更新成功');
    } else {
      await fetchCreateCulturalDict(payload);
      message.success('新增成功');
    }
    showModal.value = false;
    loadData();
  } catch (err: any) {
    message.error(err?.msg || '操作失败');
  } finally {
    submitting.value = false;
  }
}

// ===== 删除 =====
function handleDelete(row: CulturalDictItem) {
  dialog.warning({
    title: '确认删除',
    content: `确定要删除「${categoryLabelMap[row.category]} · ${row.dict_key}」吗？`,
    positiveText: '确定',
    negativeText: '取消',
    onPositiveClick: async () => {
      try {
        await fetchDeleteCulturalDict(row.id);
        message.success('删除成功');
        loadData();
      } catch (err: any) {
        message.error(err?.msg || '删除失败');
      }
    }
  });
}

onMounted(() => { loadData(); });
</script>

<template>
  <div>
    <!-- 搜索栏 -->
    <NCard :bordered="false" class="mb-16px">
      <NForm inline label-placement="left" :model="searchParams">
        <NFormItem label="分类">
          <NSelect
            v-model:value="searchParams.category"
            placeholder="全部分类"
            clearable
            :options="categoryOptions"
            style="width: 140px"
          />
        </NFormItem>
        <NFormItem label="关键词">
          <NInput
            v-model:value="searchParams.keyword"
            placeholder="词条/释义/出处/姓氏"
            clearable
            style="width: 260px"
            @keyup.enter="handleSearch"
          />
        </NFormItem>
        <NFormItem label="状态">
          <NSelect
            v-model:value="searchParams.status"
            placeholder="全部"
            clearable
            :options="statusOptions"
            style="width: 120px"
          />
        </NFormItem>
        <NFormItem>
          <NSpace>
            <NButton type="primary" @click="handleSearch">搜索</NButton>
            <NButton @click="handleReset">重置</NButton>
          </NSpace>
        </NFormItem>
      </NForm>
    </NCard>

    <!-- 数据表格 -->
    <NCard :bordered="false" title="文化字典词条管理">
      <template #header-extra>
        <NSpace>
          <NButton
            v-if="hasAuth('system:cultural-dict:manage')"
            type="primary"
            @click="handleAdd"
          >
            新增词条
          </NButton>
        </NSpace>
      </template>

      <NDataTable
        :columns="columns"
        :data="tableData"
        :loading="loading"
        :row-key="row => row.id"
        :pagination="pagination"
        :bordered="false"
        :single-line="false"
        :scroll-x="1400"
        remote
        @update:page="handlePageChange"
        @update:page-size="handlePageSizeChange"
      />

      <!-- 新增/编辑弹窗 -->
      <NModal
        v-model:show="showModal"
        :title="isEdit ? '编辑字典词条' : '新增字典词条'"
        preset="card"
        style="width: 640px"
        :mask-closable="false"
      >
        <NForm
          ref="formRef"
          :model="formData"
          :rules="formRules"
          label-placement="left"
          label-width="100px"
        >
          <NFormItem label="分类" path="category">
            <NSelect v-model:value="formData.category" :options="categoryOptions" />
          </NFormItem>
          <NFormItem label="词条关键字" path="dict_key">
            <NInput v-model:value="formData.dict_key" placeholder="如：陇西堂、谱序、李" />
          </NFormItem>
          <NFormItem label="关联姓氏">
            <NInput v-model:value="formData.surname" placeholder="堂号/溯源可选填，如：李、王" />
          </NFormItem>
          <NFormItem label="释义内容" path="content">
            <NInput
              v-model:value="formData.content"
              type="textarea"
              :rows="5"
              placeholder="请输入词条的详细释义..."
            />
          </NFormItem>
          <NFormItem label="出处">
            <NInput v-model:value="formData.source" placeholder="如：《百家姓》注、《说文解字》" />
          </NFormItem>
          <NFormItem label="标签">
            <NInput v-model:value="formData.tags" placeholder="多个标签用逗号分隔，如：堂号, 郡望, 李氏" />
          </NFormItem>
          <NFormItem label="排序">
            <NInputNumber v-model:value="formData.sort_order" :min="0" :max="9999" style="width: 160px" />
          </NFormItem>
          <NFormItem label="状态">
            <NSwitch v-model:value="formData.status" :checked-value="1" :unchecked-value="0" />
          </NFormItem>
        </NForm>
        <template #footer>
          <NSpace justify="end">
            <NButton @click="showModal = false">取消</NButton>
            <NButton type="primary" :loading="submitting" @click="handleSubmit">确认</NButton>
          </NSpace>
        </template>
      </NModal>
    </NCard>
  </div>
</template>
