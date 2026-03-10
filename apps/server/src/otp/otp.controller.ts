import { Body, Controller, Logger, Post } from "@nestjs/common";
import { Public } from "../common/decorators/public.decorator";
import { OtpService } from "./otp.service";
import { SendOtpDto, VerifyOtpDto, SendOtpResponseDto, VerifyOtpResponseDto } from "./otp.dto";

@Controller("otp")
export class OtpController {
  private readonly logger = new Logger(OtpController.name);

  constructor(private readonly otpService: OtpService) {}

  @Public()
  @Post("send")
  async sendOtp(@Body() dto: SendOtpDto): Promise<SendOtpResponseDto> {
    this.logger.log(`[SEND_OTP] Received request for phone: ${dto.phoneNumber}`);
    try {
      const result = await this.otpService.sendOtp(dto.phoneNumber);
      this.logger.log(`[SEND_OTP] Success - Phone: ${dto.phoneNumber}, Token: ${result.verificationToken.substring(0, 8)}...`);
      return {
        ...result,
        message: "OTP sent successfully"
      };
    } catch (error: any) {
      this.logger.error(`[SEND_OTP] Error - Phone: ${dto.phoneNumber}, Error: ${error.message}`, error.stack);
      throw error;
    }
  }

  @Public()
  @Post("verify")
  async verifyOtp(@Body() dto: VerifyOtpDto): Promise<VerifyOtpResponseDto> {
    this.logger.log(`[VERIFY_OTP] Received request - Token: ${dto.verificationToken.substring(0, 8)}..., OTP: ${dto.otpCode}`);
    try {
      const result = await this.otpService.verifyOtp(dto.verificationToken, dto.otpCode);
      this.logger.log(`[VERIFY_OTP] Success - Phone: ${result.phoneNumber}, Verified: ${result.verified}`);
      return {
        ...result,
        message: "Phone number verified successfully"
      };
    } catch (error: any) {
      this.logger.error(`[VERIFY_OTP] Error - Token: ${dto.verificationToken.substring(0, 8)}..., Error: ${error.message}`, error.stack);
      throw error;
    }
  }
}

