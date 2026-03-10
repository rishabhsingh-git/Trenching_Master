import { SmsProvider } from "../sms-provider.enum";
import { SingleSmsDto, BulkSmsMessageDto } from "../sms.dto";

export interface SmsProviderResponse {
  success: boolean;
  messageId?: string;
  requestId?: string;
  status?: string;
  error?: string;
  details?: string;
}

export interface BulkSmsProviderResponse {
  success: boolean;
  requestId: string;
  messageCount: number;
  timestamp: string;
  processingTime: number;
  messages: Array<{
    messageId: string;
    smsFrom: string;
    smsTo: string;
  }>;
  rejectedSamples?: Array<{
    index: number;
    phone: string;
    reason: string;
  }>;
  error?: string;
  errorType?: string;
  details?: Array<{
    field?: string;
    error: string;
  }>;
}

export interface ISmsProvider {
  readonly name: SmsProvider;
  
  sendSingleSms(dto: SingleSmsDto): Promise<SmsProviderResponse>;
  
  sendBulkSms(messages: BulkSmsMessageDto[]): Promise<BulkSmsProviderResponse>;
}







