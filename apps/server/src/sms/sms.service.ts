import { Injectable, Logger } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bull";
import { Queue } from "bull";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { SmsLog } from "./sms.entity";
import { SmsStatus } from "./sms-status.enum";
import { SmsProvider } from "./sms-provider.enum";
import { SingleSmsDto, BulkSmsDto, SendSmsResponseDto } from "./sms.dto";
import { SmsProviderRegistry } from "./sms-provider.registry";
import { SmsJobData } from "./sms-queue.processor";

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(
    @InjectQueue("sms") private readonly smsQueue: Queue,
    @InjectRepository(SmsLog)
    private readonly smsLogRepository: Repository<SmsLog>,
    private readonly providerRegistry: SmsProviderRegistry
  ) {}

  async sendSingleSms(dto: SingleSmsDto, bypassQueue = false): Promise<SendSmsResponseDto> {
    this.logger.log(`[sendSingleSms] Starting - To: ${dto.to}, BypassQueue: ${bypassQueue}`);
    const provider = dto.provider || SmsProvider.TwoFactor;
    this.logger.log(`[sendSingleSms] Using provider: ${provider}`);
    
    // Create SMS log entry
    const smsLog = this.smsLogRepository.create({
      provider,
      to: dto.to,
      message: dto.message,
      from: dto.from || null,
      status: bypassQueue ? SmsStatus.Processing : SmsStatus.Queued,
      metadata: {
        scheduleTime: dto.scheduleTime,
        peid: dto.peid,
        ctid: dto.ctid,
        bypassQueue
      }
    });
    await this.smsLogRepository.save(smsLog);
    this.logger.log(`[sendSingleSms] SMS log created - ID: ${smsLog.id}`);

    // If bypassing queue, send directly
    if (bypassQueue) {
      this.logger.log(`[sendSingleSms] Bypassing queue, sending directly`);
      try {
        const smsProvider = this.providerRegistry.getProvider(provider);
        if (!smsProvider) {
          throw new Error(`SMS provider ${provider} not found`);
        }

        this.logger.log(`[sendSingleSms] Calling provider.sendSingleSms`);
        const result = await smsProvider.sendSingleSms(dto);
        this.logger.log(`[sendSingleSms] Provider response: ${JSON.stringify(result)}`);

        if (result.success) {
          smsLog.status = SmsStatus.Sent;
          smsLog.messageId = result.messageId;
          smsLog.requestId = result.requestId;
          smsLog.sentAt = new Date();
          this.logger.log(`[sendSingleSms] SMS sent successfully`);
        } else {
          smsLog.status = SmsStatus.Failed;
          smsLog.error = result.error;
          this.logger.error(`[sendSingleSms] SMS failed: ${result.error}`);
        }

        await this.smsLogRepository.save(smsLog);
        
        // Pass through OTP code and session ID from AUTOGEN2 (if present)
        const response: any = {
          success: result.success,
          messageId: smsLog.id,
          requestId: result.requestId || smsLog.id,
          status: result.success ? "sent" : "failed",
          error: result.error
        };
        
        // @ts-ignore - result may have otpCode and sessionId from AUTOGEN2
        if ((result as any).otpCode) {
          response.otpCode = (result as any).otpCode;
          this.logger.log(`[sendSingleSms] Passing through OTP code from AUTOGEN2: ${response.otpCode}`);
        }
        
        // @ts-ignore
        if ((result as any).sessionId) {
          response.sessionId = (result as any).sessionId;
          this.logger.log(`[sendSingleSms] Passing through session ID from AUTOGEN2: ${response.sessionId}`);
        }
        
        return response;
      } catch (error: any) {
        this.logger.error(`[sendSingleSms] Error sending SMS directly: ${error.message}`, error.stack);
        smsLog.status = SmsStatus.Failed;
        smsLog.error = error.message;
        await this.smsLogRepository.save(smsLog);
        return {
          success: false,
          error: error.message,
          status: "failed"
        };
      }
    }

    // Add job to queue
    const jobData: SmsJobData = {
      type: "single",
      provider,
      data: dto,
      smsLogId: smsLog.id,
      retryCount: 0
    };

    try {
      this.logger.log(`[sendSingleSms] Adding job to queue`);
      const job = await this.smsQueue.add("send-single", jobData, {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 2000
        },
        removeOnComplete: 100,
        removeOnFail: 500
      });

      this.logger.log(`[sendSingleSms] SMS queued with job ID: ${job.id} for ${dto.to}`);

      return {
        success: true,
        messageId: smsLog.id,
        requestId: job.id.toString(),
        status: "queued"
      };
    } catch (error: any) {
      this.logger.error(`[sendSingleSms] Error queueing SMS: ${error.message}`, error.stack);
      smsLog.status = SmsStatus.Failed;
      smsLog.error = error.message;
      await this.smsLogRepository.save(smsLog);

      return {
        success: false,
        error: error.message,
        status: "failed"
      };
    }
  }

  async sendBulkSms(dto: BulkSmsDto): Promise<SendSmsResponseDto> {
    const provider = dto.provider || SmsProvider.TwoFactor;

    // Add job to queue
    const jobData: SmsJobData = {
      type: "bulk",
      provider,
      data: { messages: dto.messages },
      retryCount: 0
    };

    try {
      const job = await this.smsQueue.add("send-bulk", jobData, {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 2000
        },
        removeOnComplete: 100,
        removeOnFail: 500
      });

      this.logger.log(`Bulk SMS queued with job ID: ${job.id} for ${dto.messages.length} messages`);

      return {
        success: true,
        requestId: job.id.toString(),
        status: "queued"
      };
    } catch (error: any) {
      this.logger.error(`Error queueing bulk SMS: ${error.message}`, error.stack);
      return {
        success: false,
        error: error.message,
        status: "failed"
      };
    }
  }

  async getSmsLogs(limit = 50, offset = 0) {
    return this.smsLogRepository.find({
      take: limit,
      skip: offset,
      order: { createdAt: "DESC" }
    });
  }

  async getSmsLogById(id: string) {
    return this.smsLogRepository.findOne({ where: { id } });
  }

  async getQueueStats() {
    const [waiting, active, completed, failed] = await Promise.all([
      this.smsQueue.getWaitingCount(),
      this.smsQueue.getActiveCount(),
      this.smsQueue.getCompletedCount(),
      this.smsQueue.getFailedCount()
    ]);

    return {
      waiting,
      active,
      completed,
      failed,
      total: waiting + active + completed + failed
    };
  }
}


