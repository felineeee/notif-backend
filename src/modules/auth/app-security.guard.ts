import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Observable } from 'rxjs';

@Injectable()
export class AppSecurityGuard implements CanActivate {
  constructor(private prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const appKey = request.headers['x-app-key'];
    const appSecret = request.headers['x-app-secret'];

    if (!appKey || !appSecret) {
      throw new UnauthorizedException(
        'Security Access Denied: Missing x-app-key or x-app-secret.',
      );
    }

    const app = await this.prisma.clientApplication.findUnique({
      where: { appKey },
    });

    // TODO use bcrypt/argon2 to compare hashed secrets in production
    if (!app || app.appSecret !== appSecret) {
      throw new UnauthorizedException(
        'Security Access Denied: Invalid credential mathching.',
      );
    }

    return true;
  }
}
