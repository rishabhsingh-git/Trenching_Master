import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ConfigModule } from "@nestjs/config";
import { OtpVerification } from "./otp.entity";
import { OtpService } from "./otp.service";
import { OtpController } from "./otp.controller";
import { SmsModule } from "../sms/sms.module";

@Module({
  imports: [TypeOrmModule.forFeature([OtpVerification]), SmsModule, ConfigModule],
  providers: [OtpService],
  controllers: [OtpController],
  exports: [OtpService]
})
export class OtpModule {}

