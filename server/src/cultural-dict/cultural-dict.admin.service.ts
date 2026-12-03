import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { DictCategory } from './cultural-dict.service';

const VALID_CATEGORIES: DictCategory[] = ['zibei', 'tanghao', 'terminology', 'suyuan'];

export interface DictUpsertData {
  category?: DictCategory;
  dict_key?: string;
  surname?: string;
  content?: string;
  source?: string;
  tags?: string | string[] | null;
  sort_order?: number;
  status?: number;
}

export interface AdminDictQueryParams {
  page: number;
  pageSize: number;
  category?: DictCategory;
  keyword?: string;
  status?: number;
}

export interface AdminDictRow {
  id: number;
  category: DictCategory;
  dict_key: string;
  surname: string;
  content: string;
  source: string;
  tags: string | null;
  sort_order: number;
  status: number;
  create_by: string;
  create_time: string;
  update_time: string;
}

/**
 * 文化字典后台管理服务
 * - 分页列表（category/keyword/status 筛选）
 * - 新增 / 编辑 / 删除（物理删除）
 */
@Injectable()
export class CulturalDictAdminService {
  constructor(private readonly dataSource: DataSource) {}

  /** 分页列表 */
  async getList(params: AdminDictQueryParams) {
    const { page, pageSize, category, keyword, status } = params;
    const offset = (page - 1) * pageSize;

    const where: string[] = [];
    const values: any[] = [];

    if (category) {
      where.push('`category` = ?');
      values.push(category);
    }
    if (status !== undefined) {
      where.push('`status` = ?');
      values.push(status);
    }
    if (keyword) {
      where.push('(`dict_key` LIKE ? OR `content` LIKE ? OR `source` LIKE ? OR `surname` LIKE ?)');
      const like = `%${keyword}%`;
      values.push(like, like, like, like);
    }

    const whereClause = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';

    const [countResult] = await this.dataSource.query<{ total: number }[]>(
      `SELECT COUNT(*) AS total FROM \`cultural_dictionary\` ${whereClause}`,
      values
    );
    const total = countResult?.total ?? 0;

    const list = await this.dataSource.query<AdminDictRow[]>(
      `SELECT * FROM \`cultural_dictionary\` ${whereClause}
       ORDER BY \`category\` ASC, \`sort_order\` ASC, \`id\` ASC
       LIMIT ? OFFSET ?`,
      [...values, pageSize, offset]
    );

    return { list, total, page, pageSize };
  }

  /** 新增 */
  async create(data: DictUpsertData, operator: string) {
    const clean = this.validate(data);
    const tagsStr = this.serializeTags(clean.tags);

    // 查重：同分类 + 同词条关键字 + 同姓氏（空姓氏也视为同一个）
    const surnameCheck = clean.surname || '';
    const [dup] = await this.dataSource.query<{ id: number }[]>(
      `SELECT \`id\` FROM \`cultural_dictionary\`
       WHERE \`category\` = ? AND \`dict_key\` = ? AND (\`surname\` = ? OR (\`surname\` = '' AND ? = ''))
       LIMIT 1`,
      [clean.category, clean.dict_key, surnameCheck, surnameCheck]
    );
    if (dup) {
      throw new HttpException(
        `该词条已存在（分类：${clean.category}，关键字：${clean.dict_key}${clean.surname ? `，姓氏：${clean.surname}` : ''}）`,
        HttpStatus.CONFLICT
      );
    }

    await this.dataSource.query(
      `INSERT INTO \`cultural_dictionary\`
       (\`category\`, \`dict_key\`, \`surname\`, \`content\`, \`source\`, \`tags\`, \`sort_order\`, \`status\`, \`create_by\`)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        clean.category,
        clean.dict_key,
        clean.surname,
        clean.content,
        clean.source,
        tagsStr,
        clean.sort_order,
        clean.status,
        operator
      ]
    );
    return { success: true };
  }

  /** 编辑 */
  async update(id: number, data: DictUpsertData, operator: string) {
    const [exist] = await this.dataSource.query<{ id: number }[]>(
      'SELECT `id` FROM `cultural_dictionary` WHERE `id` = ?',
      [id]
    );
    if (!exist) {
      throw new HttpException('字典词条不存在或已删除', HttpStatus.NOT_FOUND);
    }

    const clean = this.validate(data, true);
    const fields: string[] = [];
    const values: any[] = [];

    if (clean.category !== undefined) { fields.push('`category` = ?'); values.push(clean.category); }
    if (clean.dict_key !== undefined) { fields.push('`dict_key` = ?'); values.push(clean.dict_key); }
    if (clean.surname !== undefined) { fields.push('`surname` = ?'); values.push(clean.surname); }
    if (clean.content !== undefined) { fields.push('`content` = ?'); values.push(clean.content); }
    if (clean.source !== undefined) { fields.push('`source` = ?'); values.push(clean.source); }
    if (clean.tags !== undefined) { fields.push('`tags` = ?'); values.push(this.serializeTags(clean.tags)); }
    if (clean.sort_order !== undefined) { fields.push('`sort_order` = ?'); values.push(clean.sort_order); }
    if (clean.status !== undefined) { fields.push('`status` = ?'); values.push(clean.status); }

    if (fields.length === 0) {
      throw new HttpException('没有需要更新的字段', HttpStatus.BAD_REQUEST);
    }

    fields.push('`update_time` = NOW()');
    values.push(id);
    await this.dataSource.query(
      `UPDATE \`cultural_dictionary\` SET ${fields.join(', ')} WHERE \`id\` = ?`,
      values
    );
    return { success: true };
  }

  /** 删除（物理删除） */
  async delete(id: number) {
    const [exist] = await this.dataSource.query<{ id: number }[]>(
      'SELECT `id` FROM `cultural_dictionary` WHERE `id` = ?',
      [id]
    );
    if (!exist) {
      throw new HttpException('字典词条不存在或已删除', HttpStatus.NOT_FOUND);
    }

    const result = await this.dataSource.query<{ affectedRows?: number }>(
      'DELETE FROM `cultural_dictionary` WHERE `id` = ?',
      [id]
    );
    const affected = Array.isArray(result)
      ? Number(result[0]?.affectedRows ?? 0)
      : Number(result?.affectedRows ?? 0);
    if (affected === 0) {
      throw new HttpException('字典词条不存在或已删除', HttpStatus.NOT_FOUND);
    }
    return { success: true };
  }

  /** 标签序列化：数组 → JSON 字符串 */
  private serializeTags(tags: string | string[] | null | undefined): string | null {
    if (tags === null || tags === undefined) return null;
    if (Array.isArray(tags)) return JSON.stringify(tags);
    return tags;
  }

  /** 参数校验与归一化 */
  private validate(data: DictUpsertData, partial = false) {
    const clean: Required<Omit<DictUpsertData, 'tags'>> & { tags: string | string[] | null } = {
      category: 'tanghao',
      dict_key: '',
      surname: '',
      content: '',
      source: '',
      tags: null,
      sort_order: 0,
      status: 1
    };

    if (data.category !== undefined) {
      if (!VALID_CATEGORIES.includes(data.category)) {
        throw new HttpException(
          '分类非法，仅支持 zibei/tanghao/terminology/suyuan',
          HttpStatus.BAD_REQUEST
        );
      }
      clean.category = data.category;
    } else if (!partial) {
      throw new HttpException('缺少分类', HttpStatus.BAD_REQUEST);
    }

    if (data.dict_key !== undefined) {
      clean.dict_key = String(data.dict_key).trim();
    } else if (!partial) {
      throw new HttpException('缺少词条关键字', HttpStatus.BAD_REQUEST);
    }

    if (data.surname !== undefined) {
      clean.surname = String(data.surname || '').trim();
    }

    if (data.content !== undefined) {
      clean.content = String(data.content).trim();
    } else if (!partial) {
      throw new HttpException('缺少释义内容', HttpStatus.BAD_REQUEST);
    }

    if (data.source !== undefined) {
      clean.source = String(data.source || '').trim();
    }

    if (data.tags !== undefined) {
      clean.tags = data.tags;
    }

    if (data.sort_order !== undefined) {
      clean.sort_order = Number(data.sort_order) || 0;
    }

    if (data.status !== undefined) {
      const s = Number(data.status);
      if (s !== 0 && s !== 1) {
        throw new HttpException('状态非法，仅支持 0/1', HttpStatus.BAD_REQUEST);
      }
      clean.status = s;
    }

    if (!partial) {
      if (clean.dict_key.length === 0) {
        throw new HttpException('词条关键字不能为空', HttpStatus.BAD_REQUEST);
      }
      if (clean.content.length === 0) {
        throw new HttpException('释义内容不能为空', HttpStatus.BAD_REQUEST);
      }
    }

    if (partial) {
      const hasChange =
        data.category !== undefined ||
        data.dict_key !== undefined ||
        data.surname !== undefined ||
        data.content !== undefined ||
        data.source !== undefined ||
        data.tags !== undefined ||
        data.sort_order !== undefined ||
        data.status !== undefined;
      if (!hasChange) {
        throw new HttpException('没有需要更新的字段', HttpStatus.BAD_REQUEST);
      }
    }

    return clean;
  }
}
