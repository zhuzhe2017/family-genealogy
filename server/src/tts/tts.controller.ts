import {
  Controller, Get, Post, Body, Param, ParseIntPipe,
  HttpException, HttpStatus, UseGuards
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../auth/guard/jwt-auth.guard';
import { EntitlementGuard } from '../membership/guards/entitlement.guard';
import { Entitlement } from '../membership/decorators/entitlement.decorator';
import { Capability } from '../membership/types/membership.types';
import { Public } from '../common/decorators/public.decorator';
import { TtsService } from './tts.service';

/**
 * TTS 端点
 *
 * 路由前缀：/tts
 *
 * 公开（无需登录）：
 *   GET  /tts/voices                       可用音色列表
 *   POST /tts/preview                      通用文本试听
 *   POST /tts/preview/chapter/:chapterId   章节正文试听
 *
 * 会员（Entitlement TtsListen）：
 *   POST /tts/:familyId/synthesize         通用合成
 *   POST /tts/:familyId/chapter/:chapterId 章节正文合成
 *   GET  /tts/:familyId/chapter/:chapterId 查询缓存
 *
 * 管理后台（需登录 JwtAuthGuard）：
 *   GET  /tts/admin/config                 读取完整 provider 配置
 *   POST /tts/admin/config                 保存 provider 配置（写 sys_config）
 *   POST /tts/admin/reload                 热重载 provider（重启后生效）
 */
@UseGuards(JwtAuthGuard, EntitlementGuard)
@Controller('tts')
export class TtsController {
  constructor(
    private readonly tts: TtsService,
    private readonly dataSource: DataSource
  ) {}

  @Public()
  @Get('voices')
  getVoices() {
    return this.tts.getVoices();
  }

  /**
   * 免费试听（公开端点，无需登录）
   * - 仅合成章节前 PREVIEW_CHARS 字（≈ 5 分钟）
   * - 用于非会员体验 + 权益受限场景兜底
   */
  @Public()
  @Post('preview/chapter/:chapterId')
  async previewChapter(
    @Param('chapterId', ParseIntPipe) chapterId: number,
    @Body() body: { voice?: string; field?: 'content' | 'translated' } = {}
  ) {
    const field = body.field === 'translated' ? 'translated' : 'content';
    const voice = body.voice;

    const rows = await this.dataSource.query<any[]>(
      `SELECT c.${field} AS text FROM \`cultural_document_chapter\` c WHERE c.id = ? LIMIT 1`,
      [chapterId]
    );
    if (rows.length === 0) {
      throw new HttpException('章节不存在', HttpStatus.NOT_FOUND);
    }
    const text = String(rows[0].text || '').trim();
    if (!text) {
      throw new HttpException('该章节暂无内容', HttpStatus.BAD_REQUEST);
    }

    const previewText = text.slice(0, TtsService.PREVIEW_CHARS);
    const result = await this.tts.synthesize(previewText, voice, chapterId);
    return { ...result, preview: true, previewChars: TtsService.PREVIEW_CHARS };
  }

  /** 免费试听（通用文本传入） */
  @Public()
  @Post('preview')
  async previewText(
    @Body() body: { text: string; voice?: string }
  ) {
    if (!body.text || !body.text.trim()) {
      throw new HttpException('文本内容不能为空', HttpStatus.BAD_REQUEST);
    }
    const previewText = body.text.trim().slice(0, TtsService.PREVIEW_CHARS);
    const result = await this.tts.synthesize(previewText, body.voice);
    return { ...result, preview: true, previewChars: TtsService.PREVIEW_CHARS };
  }

  /** 通用合成接口（文本直接传入） */
  @Post(':familyId/synthesize')
  @Entitlement(Capability.TtsListen)
  async synthesize(
    @Param('familyId', ParseIntPipe) _familyId: number,
    @Body() body: { text: string; voice?: string }
  ) {
    if (!body.text || !body.text.trim()) {
      throw new HttpException('文本内容不能为空', HttpStatus.BAD_REQUEST);
    }
    return this.tts.synthesize(body.text.trim(), body.voice);
  }

  /** 章节正文合成（从 cultural_document_chapter 表读取 content/translated） */
  @Post(':familyId/chapter/:chapterId')
  @Entitlement(Capability.TtsListen)
  async synthesizeChapter(
    @Param('familyId', ParseIntPipe) familyId: number,
    @Param('chapterId', ParseIntPipe) chapterId: number,
    @Body() body: { voice?: string; field?: 'content' | 'translated' } = {}
  ) {
    const field = body.field === 'translated' ? 'translated' : 'content';
    const voice = body.voice;

    // 查章节正文
    const rows = await this.dataSource.query<any[]>(
      `SELECT c.${field} AS text, d.id AS doc_id, d.family_id AS doc_family_id
       FROM \`cultural_document_chapter\` c
       JOIN \`cultural_document\` d ON d.id = c.document_id
       WHERE c.id = ? LIMIT 1`,
      [chapterId]
    );
    if (rows.length === 0) {
      throw new HttpException('章节不存在', HttpStatus.NOT_FOUND);
    }
    // 归属校验：公开古籍（doc_family_id IS NULL）或属于本家族
    const row = rows[0];
    if (row.doc_family_id !== null && Number(row.doc_family_id) !== familyId) {
      throw new HttpException('无权限访问该章节', HttpStatus.FORBIDDEN);
    }
    const text = String(row.text || '').trim();
    if (!text) {
      throw new HttpException('该章节暂无内容', HttpStatus.BAD_REQUEST);
    }

    return this.tts.synthesize(text, voice, chapterId);
  }

  /** 查询章节缓存音频（不触发新合成） */
  @Get(':familyId/chapter/:chapterId')
  @Entitlement(Capability.TtsListen)
  async getChapterAudio(
    @Param('familyId', ParseIntPipe) familyId: number,
    @Param('chapterId', ParseIntPipe) chapterId: number
  ) {
    const rows = await this.dataSource.query<any[]>(
      `SELECT audio_url, duration_sec, segments, update_time
       FROM \`tts_audio_cache\`
       WHERE chapter_id = ? AND status = 1
       ORDER BY update_time DESC
       LIMIT 1`,
      [chapterId]
    );
    if (rows.length === 0) {
      return { hit: false, audioUrl: null };
    }
    return { hit: true, ...rows[0] };
  }

  // =================================================================
  // 管理后台配置端点（仅 JwtAuthGuard，跳过 EntitlementGuard）
  // =================================================================

  /** 读取完整 TTS provider 配置（管理后台用） */
  @UseGuards(JwtAuthGuard)
  @Get('admin/config')
  async getAdminConfig() {
    const rows = await this.dataSource.query<any[]>(
      `SELECT \`config_key\`, \`config_value\` FROM \`sys_config\`
       WHERE \`config_key\` IN (
         'tts_provider', 'tencent_secret_id', 'tencent_secret_key',
         'volcengine_access_key', 'volcengine_secret_key', 'volcengine_appid', 'volcengine_cluster'
       )`
    );
    const cfg: Record<string, string> = {};
    for (const row of rows) cfg[row.config_key] = String(row.config_value || '');
    return {
      provider: cfg.tts_provider || 'edge-tts',
      tencent: {
        secretId: cfg.tencent_secret_id || '',
        secretKey: cfg.tencent_secret_key || ''
      },
      volcengine: {
        accessKey: cfg.volcengine_access_key || '',
        secretKey: cfg.volcengine_secret_key || '',
        appId: cfg.volcengine_appid || '',
        cluster: cfg.volcengine_cluster || ''
      },
      providers: this.tts.listAllProviders(),
      current: this.tts.getProviderInfo()
    };
  }

  /** 保存 TTS provider 配置（写 sys_config） */
  @UseGuards(JwtAuthGuard)
  @Post('admin/config')
  async saveAdminConfig(@Body() body: any) {
    const items: { configKey: string; configValue: string }[] = [];

    // Provider 切换
    if (body.provider) {
      items.push({ configKey: 'tts_provider', configValue: body.provider });
    }

    // 腾讯云
    if (body.tencent) {
      if (body.tencent.secretId !== undefined) {
        items.push({ configKey: 'tencent_secret_id', configValue: body.tencent.secretId });
      }
      if (body.tencent.secretKey !== undefined && body.tencent.secretKey !== '********') {
        items.push({ configKey: 'tencent_secret_key', configValue: body.tencent.secretKey });
      }
    }

    // 火山引擎
    if (body.volcengine) {
      if (body.volcengine.accessKey !== undefined && body.volcengine.accessKey !== '********') {
        items.push({ configKey: 'volcengine_access_key', configValue: body.volcengine.accessKey });
      }
      if (body.volcengine.secretKey !== undefined && body.volcengine.secretKey !== '********') {
        items.push({ configKey: 'volcengine_secret_key', configValue: body.volcengine.secretKey });
      }
      if (body.volcengine.appId !== undefined) {
        items.push({ configKey: 'volcengine_appid', configValue: body.volcengine.appId });
      }
      if (body.volcengine.cluster !== undefined) {
        items.push({ configKey: 'volcengine_cluster', configValue: body.volcengine.cluster });
      }
    }

    if (items.length === 0) {
      return { success: false, message: '没有需要保存的配置' };
    }

    // Upsert 每条
    for (const item of items) {
      await this.dataSource.query(
        `INSERT INTO \`sys_config\` (\`config_key\`, \`config_value\`, \`remark\`)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE \`config_value\` = VALUES(\`config_value\`)`,
        [item.configKey, item.configValue, `TTS 服务配置 - ${item.configKey}`]
      );
    }

    return { success: true, message: 'TTS 配置已保存（服务端需要重启后生效）' };
  }

  /** 热重载 TTS provider（不重启服务） */
  @UseGuards(JwtAuthGuard)
  @Post('admin/reload')
  async reloadProvider() {
    // 重新调用 loadAllConfig（ts service 里已经有了，暴露一个 reload 方法）
    // 目前 TtsService.loadAllConfig 是 private，需要在 service 加个公开 reload
    this.tts.reloadConfig();
    return { success: true, provider: this.tts.getProviderInfo() };
  }
}
