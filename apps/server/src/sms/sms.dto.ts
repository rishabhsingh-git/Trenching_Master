import { IsString, IsNotEmpty, IsOptional, IsArray, ValidateNested, IsEnum, IsDateString, MaxLength } from "class-validator";
import { Type } from "class-transformer";
import { SmsProvider } from "./sms-provider.enum";

export class SingleSmsDto {
  @IsString()
  @IsNotEmpty()
  to!: string;

  @IsString()
  @IsNotEmpty()
  message!: string;

  @IsString()
  @IsOptional()
  @MaxLength(6)
  from?: string;

  @IsEnum(SmsProvider)
  @IsOptional()
  provider?: SmsProvider;

  @IsDateString()
  @IsOptional()
  scheduleTime?: string;

  @IsString()
  @IsOptional()
  peid?: string;

  @IsString()
  @IsOptional()
  ctid?: string;

  @IsString()
  @IsOptional()
  campaignName?: string;

  @IsString()
  @IsOptional()
  campaignWebhook?: string;
}

export class BulkSmsMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(6)
  smsFrom!: string;

  @IsString()
  @IsNotEmpty()
  smsTo!: string;

  @IsString()
  @IsNotEmpty()
  smsText!: string;

  @IsString()
  @IsOptional()
  callback_value1?: string;

  @IsString()
  @IsOptional()
  callback_value2?: string;

  @IsString()
  @IsOptional()
  callback_format?: string;
}

export class BulkSmsDto {
  @IsEnum(SmsProvider)
  @IsOptional()
  provider?: SmsProvider;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkSmsMessageDto)
  messages!: BulkSmsMessageDto[];
}

export class SendSmsResponseDto {
  success!: boolean;
  messageId?: string;
  requestId?: string;
  status?: string;
  error?: string;
}







