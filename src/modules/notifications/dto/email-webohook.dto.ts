import { IsUUID, IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class SendGridEventDto {
  @IsUUID(4, {
    message: 'The custom metadata logId must be a valid UUIDv4 string',
  })
  @IsNotEmpty()
  logId!: string;

  @IsString()
  @IsNotEmpty()
  event!: 'delivered' | 'processed' | 'bounce' | 'dropped' | 'open' | 'click';

  @IsString()
  @IsOptional()
  reason?: string;
}
