import { Controller, UseGuards, Post, Body } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { SendNotificationDto } from './dto/send-notification.dto';
import { AppSecurityGuard } from '../auth/app-security.guard';
import { RateLimiterGuard } from '../rate-limiter/guards/rate-limiter/rate-limiter.guard';

@Controller('v1/notifications')
@UseGuards(AppSecurityGuard, RateLimiterGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post()
  async send(@Body() dto: SendNotificationDto) {
    return await this.notificationsService.processSynchronusNotification(dto);
  }
}
