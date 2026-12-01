import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { DataSource } from 'typeorm';
import { type AuthenticatedRequest, type QueryValues } from '../../common/types/common';
import { SKIP_FAMILY_CHECK_KEY } from './skip-family-check.decorator';
import { IS_PUBLIC_KEY } from '../../auth/guard/jwt-auth.guard';

/**
 * 租户后台 JWT 认证守卫
 * 继承 user-jwt 策略，复用 C 端用户登录态
 */
@Injectable()
export class TenantJwtAuthGuard extends AuthGuard('user-jwt') {}

/**
 * 租户后台权限守卫
 * 校验当前用户是否对指定家族拥有管理员/创建者权限
 */
@Injectable()
export class TenantAuthGuard implements CanActivate {
  constructor(
    private readonly dataSource: DataSource,
    private readonly reflector: Reflector
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // @Public() 跳过：公开接口不需要租户认证
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = req.user?.id;

    if (!userId) {
      throw new ForbiddenException('未登录');
    }

    // 标记了 @SkipFamilyCheck 的接口（无 familyId）仅要求登录
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_FAMILY_CHECK_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (skip) {
      return true;
    }

    const familyId = this.extractFamilyId(req);
    if (!familyId) {
      throw new ForbiddenException('缺少家族ID');
    }

    let role: string | undefined;
    let status: number | undefined;

    const [permission] = await this.dataSource.query<FamilyPermissionRow[]>(
      'SELECT `family_id`, `user_id`, `role`, `status` FROM `family_permission` WHERE `family_id` = ? AND `user_id` = ?',
      [familyId, userId] as QueryValues
    );

    if (permission && permission.status === 1) {
      role = permission.role;
      status = permission.status;
    } else {
      // 兼容历史数据：未写入 family_permission 的族长通过 family.creator_user_id 识别
      const [family] = await this.dataSource.query<{ creator_user_id: string }[]>(
        'SELECT `creator_user_id` FROM `family` WHERE `id` = ? AND `status` = 1',
        [familyId] as QueryValues
      );
      if (family && String(family.creator_user_id) === String(userId)) {
        role = 'creator';
        status = 1;
      }
    }

    if (!role || status !== 1) {
      throw new ForbiddenException('您不是该家族成员');
    }

    if (!['admin', 'creator'].includes(role)) {
      throw new ForbiddenException('需要家族管理员权限');
    }

    // 将租户上下文注入请求，供后续 service 使用
    (req as TenantAuthenticatedRequest).familyId = familyId;
    (req as TenantAuthenticatedRequest).familyRole = role;

    return true;
  }

  private extractFamilyId(req: AuthenticatedRequest): number | undefined {
    const source =
      req.params?.familyId ?? req.body?.familyId ?? req.query?.familyId ?? req.headers['x-family-id'];

    if (!source) return undefined;
    const value = Number(source);
    return Number.isFinite(value) && value > 0 ? value : undefined;
  }
}

/** 租户认证请求：在 AuthenticatedRequest 基础上扩展家族上下文 */
export interface TenantAuthenticatedRequest extends AuthenticatedRequest {
  familyId: number;
  familyRole: string;
}

interface FamilyPermissionRow {
  family_id: number;
  user_id: string;
  role: string;
  status: number;
}
