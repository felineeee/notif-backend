import {
  IsEnum,
  IsNotEmpty,
  IsString,
  IsUUID,
  IsOptional,
  IsObject,
  isUUID,
  isNotEmpty,
} from 'class-validator';
import { ChannelType } from '@prisma/client';

export class SendNotificationDto {
  @IsUUID()
  @IsNotEmpty()
  userId!: string;

  @IsEnum(ChannelType)
  @IsNotEmpty()
  channel!: ChannelType;

  @IsString()
  @IsNotEmpty()
  templateId!: string;

  @IsObject()
  @IsOptional()
  variables?: Record<string, any>;

  @IsString()
  @IsOptional()
  idempotencyKey?: string;
}
