import { Processor, Process } from "@nestjs/bull";
import { Job } from "bull";
import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { SmsLog } from "./sms.entity";
import { SmsStatus } from "./sms-status.enum";
import { SmsProviderRegistry } from "./sms-provider.registry";
import { SingleSmsDto, BulkSmsMessageDto } from "./sms.dto";

export interface SmsJobData {
  type: "single" | "bulk";
  provider: string;
  data: SingleSmsDto | { messages: BulkSmsMessageDto[] };
  smsLogId?: string;
  retryCount?: number;
}

@Processor("sms")
@Injectable()
export class SmsQueueProcessor {
  private readonly logger = new Logger(SmsQueueProcessor.name);
  private readonly maxRetries = 3;

  constructor(
    @InjectRepository(SmsLog)
    private readonly smsLogRepository: Repository<SmsLog>,
    private readonly providerRegistry: SmsProviderRegistry
  ) {}

  @Process("send-single")
  async handleSingleSms(job: Job<SmsJobData>) {
    const { data: jobData } = job;
    const smsData = jobData.data as SingleSmsDto;
    
    this.logger.log(`[SmsQueueProcessor] Processing single SMS job ${job.id} to ${smsData.to}`);

    let smsLog: SmsLog | null = null;

    try {
      // Create or update SMS log
      if (jobData.smsLogId) {
        smsLog = await this.smsLogRepository.findOne({ where: { id: jobData.smsLogId } });
        if (smsLog) {
          smsLog.status = SmsStatus.Processing;
          await this.smsLogRepository.save(smsLog);
        }
      }

      if (!smsLog) {
        smsLog = this.smsLogRepository.create({
          provider: jobData.provider as any,
          to: smsData.to,
          message: smsData.message,
          from: smsData.from || null,
          status: SmsStatus.Processing,
          retryCount: jobData.retryCount || 0,
          metadata: {
            scheduleTime: smsData.scheduleTime,
            peid: smsData.peid,
            ctid: smsData.ctid
          }
        });
        await this.smsLogRepository.save(smsLog);
      }

      // Get provider and send SMS
      this.logger.log(`[SmsQueueProcessor] Getting provider: ${jobData.provider}`);
      const provider = this.providerRegistry.getProvider(jobData.provider);
      if (!provider) {
        this.logger.error(`[SmsQueueProcessor] SMS provider ${jobData.provider} not found`);
        throw new Error(`SMS provider ${jobData.provider} not found`);
      }
      this.logger.log(`[SmsQueueProcessor] Provider found, sending SMS`);
      const result = await provider.sendSingleSms(smsData);
      this.logger.log(`[SmsQueueProcessor] Provider result: ${JSON.stringify(result)}`);

      // Update SMS log
      if (result.success) {
        smsLog.status = SmsStatus.Sent;
        smsLog.messageId = result.messageId;
        smsLog.requestId = result.requestId;
        smsLog.sentAt = new Date();
      } else {
        smsLog.status = SmsStatus.Failed;
        smsLog.error = result.error;
        
        // Retry if retry count is less than max
        if ((jobData.retryCount || 0) < this.maxRetries) {
          smsLog.retryCount = (jobData.retryCount || 0) + 1;
          throw new Error(result.error || "SMS sending failed");
        }
      }

      await this.smsLogRepository.save(smsLog);
      this.logger.log(`SMS job ${job.id} completed successfully`);

    } catch (error: any) {
      this.logger.error(`Error processing SMS job ${job.id}: ${error.message}`, error.stack);
      
      if (smsLog) {
        smsLog.status = SmsStatus.Failed;
        smsLog.error = error.message;
        smsLog.retryCount = (jobData.retryCount || 0) + 1;
        await this.smsLogRepository.save(smsLog);
      }

      // Retry job if retry count is less than max
      if ((jobData.retryCount || 0) < this.maxRetries) {
        throw error; // Bull will automatically retry
      }
    }
  }

  @Process("send-bulk")
  async handleBulkSms(job: Job<SmsJobData>) {
    const { data: jobData } = job;
    const bulkData = jobData.data as { messages: BulkSmsMessageDto[] };
    
    this.logger.log(`Processing bulk SMS job ${job.id} with ${bulkData.messages.length} messages`);

    try {
      // Get provider and send bulk SMS
      const provider = this.providerRegistry.getProvider(jobData.provider);
      if (!provider) {
        throw new Error(`SMS provider ${jobData.provider} not found`);
      }

      const result = await provider.sendBulkSms(bulkData.messages);

      // Create SMS logs for each message
      if (result.success && result.messages) {
        for (const msg of result.messages) {
          const originalMessage = bulkData.messages.find(m => m.smsTo === msg.smsTo);
          if (originalMessage) {
            const smsLog = this.smsLogRepository.create({
              provider: jobData.provider as any,
              to: msg.smsTo,
              message: originalMessage.smsText,
              from: msg.smsFrom,
              status: SmsStatus.Sent,
              messageId: msg.messageId,
              requestId: result.requestId,
              sentAt: new Date(),
              metadata: {
                requestId: result.requestId,
                messageCount: result.messageCount
              }
            });
            await this.smsLogRepository.save(smsLog);
          }
        }
      }

      // Log rejected samples
      if (result.rejectedSamples && result.rejectedSamples.length > 0) {
        for (const rejected of result.rejectedSamples) {
          const originalMessage = bulkData.messages[rejected.index];
          if (originalMessage) {
            const smsLog = this.smsLogRepository.create({
              provider: jobData.provider as any,
              to: rejected.phone,
              message: originalMessage.smsText,
              from: originalMessage.smsFrom,
              status: SmsStatus.Rejected,
              error: rejected.reason,
              metadata: {
                requestId: result.requestId,
                rejectionReason: rejected.reason
              }
            });
            await this.smsLogRepository.save(smsLog);
          }
        }
      }

      this.logger.log(`Bulk SMS job ${job.id} completed: ${result.messageCount} messages processed`);

    } catch (error: any) {
      this.logger.error(`Error processing bulk SMS job ${job.id}: ${error.message}`, error.stack);
      
      // Create failed logs for all messages
      for (const msg of bulkData.messages) {
        const smsLog = this.smsLogRepository.create({
          provider: jobData.provider as any,
          to: msg.smsTo,
          message: msg.smsText,
          from: msg.smsFrom,
          status: SmsStatus.Failed,
          error: error.message,
          metadata: {
            requestId: jobData.provider
          }
        });
        await this.smsLogRepository.save(smsLog);
      }

      // Retry job if retry count is less than max
      if ((jobData.retryCount || 0) < this.maxRetries) {
        throw error; // Bull will automatically retry
      }
    }
  }
}


