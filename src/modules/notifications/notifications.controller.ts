import { Controller, UseGuards, Post, Body } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { SendNotificationDto } from './dto/send-notification.dto';
import { AppSecurityGuard } from '../auth/app-security.guard';

@Controller('v1/notifications')
@UseGuards(AppSecurityGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post()
  async send(@Body() dto: SendNotificationDto) {
    return await this.notificationsService.processSynchronusNotification(dto);
  }
}
