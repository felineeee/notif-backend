import {
  Controller,
  Post,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
  ValidationPipe,
  UsePipes,
  UseGuards,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { LogStatus } from '@prisma/client';
import { log } from 'console';
import { SendGridEventDto } from './dto/email-webohook.dto';
import { PushInteractionType, PushWebhookDto } from './dto/push-webhook.dto';
import { TwilioWebhookGuard } from './guards/twilio-webhook.guard';

@Controller('v1/webhooks')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('twilio')
  @UseGuards(TwilioWebhookGuard)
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
        errorMessage = `Twilio carrier delivery failure code: ${body.ErrorCode || 'Unknown'}`;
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

  @Post('sendgrid')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async handleSendgridWebhookEvents(@Body() events: SendGridEventDto[]) {
    this.logger.log(
      `[Email Webhook] Ingesting micro-batch containing ${events.length} event traces`,
    );

    for (const batchEvent of events) {
      const { logId, event, reason } = batchEvent;

      if (!logId) continue;

      let targetStatus: LogStatus;
      let errorMessage: string | undefined;

      switch (event) {
        case 'delivered':
          targetStatus = LogStatus.DELIVERED;
          break;
        case 'bounce':
        case 'dropped':
          targetStatus = LogStatus.FAILED;
          errorMessage = `Provider email transmission aborted: ${reason || 'Unknown bounce condition'}`;
        case 'click':
          targetStatus = LogStatus.CLICKED;
          break;
        case 'open':
          this.logger.log(
            `[Email Telemetry] User opened email linked to tracking ID: ${logId}`,
          );
          continue;
        default:
          this.logger.log(
            `Ignoring non-terminal state context event: ${event}`,
          );
          continue;
      }

      try {
        await this.notificationsService.updateLogStatus(
          logId,
          targetStatus,
          errorMessage,
        );
      } catch (error) {
        errorMessage =
          error instanceof Error ? error.message : 'Unknown error occurred';
        this.logger.error(
          `[Webhook Process Error] Failed updating state sequence for log ${logId}: ${errorMessage}`,
        );
      }
    }
  }

  @Post('push-receipt')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async handlePushDeviceReceipt(@Body() dto: PushWebhookDto) {
    this.logger.log(
      `[Push Webhook] Inbound callback trace for Log ${dto.logId}. Event Action: ${dto.interaction}`,
    );

    let targetStatus: LogStatus;

    if (dto.interaction === PushInteractionType.CLICKED) {
      targetStatus = LogStatus.CLICKED;
    } else {
      targetStatus = LogStatus.DELIVERED;
    }

    await this.notificationsService.updateLogStatus(dto.logId, targetStatus);

    return {
      success: true,
      message: `Telemetry status updated to ${targetStatus} successfully`,
    };
  }
}
