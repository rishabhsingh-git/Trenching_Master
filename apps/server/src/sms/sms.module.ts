import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BullModule } from "@nestjs/bull";
import { ConfigModule } from "@nestjs/config";
import { SmsController } from "./sms.controller";
import { SmsService } from "./sms.service";
import { SmsLog } from "./sms.entity";
import { SmsQueueProcessor } from "./sms-queue.processor";
import { SmsProviderRegistry } from "./sms-provider.registry";
import { TwoFactorProvider } from "./providers/two-factor.provider";

@Module({
  imports: [
    TypeOrmModule.forFeature([SmsLog]),
    BullModule.registerQueue({
      name: "sms",
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 2000
        },
        removeOnComplete: 100,
        removeOnFail: 500
      }
    }),
    ConfigModule
  ],
  controllers: [SmsController],
  providers: [
    SmsService,
    SmsQueueProcessor,
    SmsProviderRegistry,
    TwoFactorProvider,
    {
      provide: "SMS_PROVIDERS",
      useFactory: (twoFactor: TwoFactorProvider, registry: SmsProviderRegistry) => {
        registry.register(twoFactor);
        return registry;
      },
      inject: [TwoFactorProvider, SmsProviderRegistry]
    }
  ],
  exports: [SmsService]
})
export class SmsModule {}

