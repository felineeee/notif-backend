import { IsUUID, IsEnum, IsNotEmpty } from 'class-validator';

export enum PushInteractionType {
  DELIVERED = 'DELIVERED',
  CLICKED = 'CLICKED',
}

export class PushWebhookDto {
  @IsUUID('4', { message: 'The tracking logId must be a valid UUIDv4 string' })
  @IsNotEmpty()
  logId!: string;

  @IsEnum(PushInteractionType, {
    message: 'Interaction type must be exactly either DELIVERED or CLICKED',
  })
  @IsNotEmpty()
  interaction!: PushInteractionType;
}
