import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guard/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CulturalDictAdminService, type DictUpsertData } from './cultural-dict.admin.service';
import type { AuthenticatedRequest } from '../common/types/common';
import type { DictCategory } from './cultural-dict.service';

/**
 * 文化字典后台管理接口
 * 受 JwtAuthGuard + RolesGuard + PermissionsGuard 保护
 * 权限码：system:cultural-dict:list / manage
 */
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Controller('cultural-dict/admin')
export class CulturalDictAdminController {
  constructor(private readonly adminService: CulturalDictAdminService) {}

  /** 分页列表（category/keyword/status/page/pageSize） */
  @Permissions('system:cultural-dict:list')
  @Get('list')
  getList(
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
    @Query('category') category?: DictCategory,
    @Query('keyword') keyword?: string,
    @Query('status') status?: string
  ) {
    return this.adminService.getList({
      page: Number(page),
      pageSize: Number(pageSize),
      category: category,
      keyword: keyword !== undefined && keyword !== '' ? keyword : undefined,
      status: status !== undefined && status !== '' ? Number(status) : undefined
    });
  }

  /** 新增 */
  @Permissions('system:cultural-dict:manage')
  @Post()
  create(@Body() body: DictUpsertData, @Req() req: AuthenticatedRequest) {
    return this.adminService.create(body || {}, String(req.user?.id || ''));
  }

  /** 编辑 */
  @Permissions('system:cultural-dict:manage')
  @Put(':id')
  update(@Param('id') id: string, @Body() body: DictUpsertData, @Req() req: AuthenticatedRequest) {
    return this.adminService.update(Number(id), body || {}, String(req.user?.id || ''));
  }

  /** 删除 */
  @Permissions('system:cultural-dict:manage')
  @Delete(':id')
  delete(@Param('id') id: string) {
    return this.adminService.delete(Number(id));
  }
}
