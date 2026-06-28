import { Injectable, BadGatewayException, Logger } from '@nestjs/common';
import { LogStatus } from '@prisma/client';

@Injectable()
export class LogStateService {
  private readonly ALLOWED_TRANSITIONS: Record<LogStatus, LogStatus[]> = {
    [LogStatus.QUEUED]: [LogStatus.SENT, LogStatus.FAILED],
    [LogStatus.SENT]: [LogStatus.DELIVERED, LogStatus.FAILED],
    [LogStatus.DELIVERED]: [LogStatus.CLICKED, LogStatus.UNSUBSCRIBED],
    [LogStatus.FAILED]: [LogStatus.QUEUED],
    [LogStatus.CLICKED]: [],
    [LogStatus.UNSUBSCRIBED]: [],
  };

  isValidTransitions(currentStatus: LogStatus, nextStatus: LogStatus): boolean {
    const validNextStates = this.ALLOWED_TRANSITIONS[currentStatus];
    return validNextStates.includes(nextStatus);
  }
}
