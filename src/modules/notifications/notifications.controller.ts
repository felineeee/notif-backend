import {
  Controller,
  UseGuards,
  Post,
  Body,
  UseInterceptors,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { SendNotificationDto } from './dto/send-notification.dto';
import { AppSecurityGuard } from '../auth/app-security.guard';
import { RateLimiterGuard } from '../rate-limiter/guards/rate-limiter/rate-limiter.guard';
import { IdempotencyInterceptor } from '../interceptors/idempotency/idempotency.interceptor';

@Controller('v1/notifications')
@UseGuards(AppSecurityGuard, RateLimiterGuard)
@UseInterceptors(IdempotencyInterceptor)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post()
  async send(@Body() dto: SendNotificationDto) {
    return await this.notificationsService.processAsynchronousNotification(dto);
  }
}
