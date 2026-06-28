import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PrismaModule } from './modules/prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { TemplatesModule } from './modules/templates/templates.module';
import { RateLimiterModule } from './modules/rate-limiter/rate-limiter.module';

@Module({
  imports: [NotificationsModule, PrismaModule, AuthModule, TemplatesModule, RateLimiterModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
