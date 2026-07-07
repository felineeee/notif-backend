import {
  Controller,
  Post,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { LogStatus } from '@prisma/client';
import { log } from 'console';

@Controller('v1/webhooks')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('twilio')
  @HttpCode(HttpStatus.OK)
  async handleTwilioDlr(@Query('logId') logId: string, @Body() body: any) {
    const twilioStatus = body.SmsStatus;
    this.logger.log(
      `[Webhook Ingress] Received Twilio DLR for Log ${logId}. Raw Status: ${twilioStatus}`,
    );

    if (!logId) {
      this.logger.warn(
        'Discarding webhook payload: Missing logId query tracking token',
      );
      return { success: false, error: 'Missing logId parameter' };
    }

    let targetStatus: LogStatus;
    let errorMessage: string | undefined;

    switch (twilioStatus) {
      case 'delivered':
        targetStatus = LogStatus.DELIVERED;
        break;
      case 'failed':
      case 'undelivered':
        targetStatus = LogStatus.FAILED;
        errorMessage = `Twilio carrier delivery failure code: ${body.ErrorCode} || 'Unknown'`;
        break;
      case 'sent':
        return { received: true };
      default:
        this.logger.debug(
          `Ignoring non-terminal status update: ${twilioStatus}`,
        );
        return { received: true };
    }

    await this.notificationsService.updateLogStatus(
      logId,
      targetStatus,
      errorMessage,
    );
    return { received: true };
  }
}
