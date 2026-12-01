import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from '../../common/types/common';
import { EntitlementService } from '../membership.service';
import {
  ENTITLEMENT_KEY,
  ENTITLEMENT_WRITABLE_KEY,
  type EntitlementMetadata,
  type WritableMetadata
} from '../decorators/entitlement.decorator';
import { EntitlementException, ENTITLEMENT_ERRORS } from '../membership.exception';
import { IS_PUBLIC_KEY } from '../../auth/guard/jwt-auth.guard';

/**
 * 权益校验守卫（认证 → 授权 → 权益 三层中的第三层）：
 * - @Entitlement(capability)：校验能力点
 * - @Writable()：仅校验订阅状态（过期只读）
 * - @Public()：跳过所有权益校验，直接放行
 * 均未标注的接口直接放行。
 */
@Injectable()
export class EntitlementGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly entitlementService: EntitlementService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // @Public() 跳过：公开接口不需要权益校验
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (isPublic) return true;
    const writableMeta = this.reflector.getAllAndOverride<WritableMetadata>(ENTITLEMENT_WRITABLE_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (writableMeta) {
      const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
      const familyId = this.resolveFamilyId(request, writableMeta.familyFrom);
      if (!familyId) {
        throw new EntitlementException(ENTITLEMENT_ERRORS.GENERIC, '无法确定所属家族，权益校验失败');
      }
      await this.entitlementService.assertWritable(familyId);
      return true;
    }

    const meta = this.reflector.getAllAndOverride<EntitlementMetadata>(ENTITLEMENT_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (!meta) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const familyId = this.resolveFamilyId(request, meta.familyFrom);
    if (!familyId) {
      throw new EntitlementException(ENTITLEMENT_ERRORS.GENERIC, '无法确定所属家族，权益校验失败');
    }

    await this.entitlementService.assertCapability(familyId, meta.capability);
    return true;
  }

  /** 按 familyFrom 配置（param/query/body/header）解析家族 ID */
  private resolveFamilyId(request: AuthenticatedRequest, from: string): number | undefined {
    const [location, key] = from.split(':');
    const value =
      location === 'param'
        ? request.params?.[key]
        : location === 'query'
          ? request.query?.[key]
          : location === 'body'
            ? request.body?.[key]
            : location === 'header'
              ? request.headers?.[key]
              : undefined;

    const n = Number(value);
    return Number.isInteger(n) && n > 0 ? n : undefined;
  }
}
