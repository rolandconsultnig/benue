import { Injectable, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';
import { isObservable, lastValueFrom } from 'rxjs';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/** JWT auth guard with mandatory-password-change enforcement. */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const result = super.canActivate(context);
    const activated = isObservable(result) ? await lastValueFrom(result) : await result;
    const request = context.switchToHttp().getRequest();
    const passwordChangeAllowed = ['/api/auth/change-password', '/api/auth/logout', '/api/users/me'].includes(request.path);
    if (request.user?.mustChangePassword && !passwordChangeAllowed) {
      throw new ForbiddenException({
        code: 'PASSWORD_CHANGE_REQUIRED',
        message: 'Change your temporary password before continuing',
      });
    }
    return activated;
  }
}
