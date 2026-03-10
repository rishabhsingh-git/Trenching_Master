import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, LessThan } from "typeorm";
import { ConfigService } from "@nestjs/config";
import { OtpVerification } from "./otp.entity";
import { SmsService } from "../sms/sms.service";
import { SmsConstants } from "../sms/sms.constants";
import { randomBytes } from "crypto";

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  private readonly otpExpiryMinutes: number;
  private readonly maxAttempts: number;
  private readonly otpMessageFormat: string;
  private readonly smsSenderId: string;

  constructor(
    @InjectRepository(OtpVerification)
    private readonly otpRepository: Repository<OtpVerification>,
    private readonly smsService: SmsService,
    private readonly configService: ConfigService
  ) {
    this.otpExpiryMinutes = parseInt(this.configService.get<string>("OTP_EXPIRY_MINUTES") || "10", 10);
    this.maxAttempts = parseInt(this.configService.get<string>("OTP_MAX_ATTEMPTS") || "3", 10);
    this.otpMessageFormat = this.configService.get<string>("OTP_MESSAGE_FORMAT") || SmsConstants.DEFAULT_OTP_MESSAGE_FORMAT;
    this.smsSenderId = this.configService.get<string>("SMS_SENDER_ID") || SmsConstants.DEFAULT_SENDER_ID;
    
    this.logger.log(`[OtpService] Initialized - Expiry: ${this.otpExpiryMinutes}min, Max Attempts: ${this.maxAttempts}, Sender ID: ${this.smsSenderId}`);
  }

  /**
   * Generate a 6-digit OTP code
   */
  private generateOtpCode(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /**
   * Generate a unique verification token
   */
  private generateVerificationToken(): string {
    return randomBytes(32).toString("hex");
  }

  /**
   * Send OTP to phone number
   */
  async sendOtp(phoneNumber: string): Promise<{ verificationToken: string; expiresAt: Date }> {
    this.logger.log(`[sendOtp] Starting - Input phone: ${phoneNumber}`);
    // Normalize phone number (remove spaces, dashes, etc.)
    const normalizedPhone = phoneNumber.replace(/\D/g, "");
    this.logger.log(`[sendOtp] Normalized phone: ${normalizedPhone}`);

    if (!normalizedPhone || normalizedPhone.length !== 10) {
      this.logger.warn(`[sendOtp] Invalid phone length - Length: ${normalizedPhone.length}`);
      throw new BadRequestException("Phone number must be exactly 10 digits");
    }

    // Clean up expired OTPs for this phone number
    this.logger.log(`[sendOtp] Cleaning up expired OTPs for: ${normalizedPhone}`);
    const deleteResult = await this.otpRepository.delete({
      phoneNumber: normalizedPhone,
      expiresAt: LessThan(new Date())
    });
    this.logger.log(`[sendOtp] Deleted ${deleteResult.affected || 0} expired OTPs`);

    // Check if there's an existing OTP (we'll decide whether to reuse or create new)
    this.logger.log(`[sendOtp] Checking for existing OTP`);
    const existingOtp = await this.otpRepository.findOne({
      where: {
        phoneNumber: normalizedPhone,
        isVerified: false
      },
      order: { createdAt: "DESC" }
    });
    this.logger.log(
      `[sendOtp] Existing OTP found: ${existingOtp ? "Yes" : "No"}${
        existingOtp
          ? ` - Expires: ${existingOtp.expiresAt}, Attempts: ${existingOtp.attemptCount}`
          : ""
      }`
    );

    let otpVerification: OtpVerification;

    const now = new Date();

    // Decide whether to reuse existing OTP or create a fresh one
    if (
      existingOtp &&
      existingOtp.expiresAt > now &&
      existingOtp.attemptCount < this.maxAttempts
    ) {
      // Reuse existing unexpired OTP that has not hit max attempts
      otpVerification = existingOtp;
      this.logger.log(
        `[sendOtp] Reusing existing OTP for ${normalizedPhone} - OTP: ${otpVerification.otpCode}, Expires: ${otpVerification.expiresAt}, Attempts: ${otpVerification.attemptCount}/${this.maxAttempts}`
      );
    } else {
      if (existingOtp) {
        if (existingOtp.expiresAt <= now) {
          this.logger.log(
            `[sendOtp] Existing OTP expired for ${normalizedPhone}. Creating new OTP`
          );
        } else if (existingOtp.attemptCount >= this.maxAttempts) {
          this.logger.log(
            `[sendOtp] Existing OTP reached max attempts (${existingOtp.attemptCount}/${this.maxAttempts}) for ${normalizedPhone}. Creating new OTP (resend)`
          );
        } else {
          this.logger.log(
            `[sendOtp] Existing OTP not suitable for reuse. Creating new OTP for ${normalizedPhone}`
          );
        }
      }

      // Generate new OTP
      this.logger.log(`[sendOtp] Generating new OTP`);
      const otpCode = this.generateOtpCode();
      const verificationToken = this.generateVerificationToken();
      const expiresAt = new Date(Date.now() + this.otpExpiryMinutes * 60 * 1000);
      this.logger.log(`[sendOtp] Generated OTP: ${otpCode}, Token: ${verificationToken.substring(0, 8)}..., Expires: ${expiresAt}`);

      otpVerification = this.otpRepository.create({
        phoneNumber: normalizedPhone,
        otpCode,
        verificationToken,
        expiresAt,
        isVerified: false,
        attemptCount: 0
      });

      await this.otpRepository.save(otpVerification);
      this.logger.log(`[sendOtp] Saved new OTP to database - ID: ${otpVerification.id}`);
    }

    // Send OTP via SMS - bypass queue for immediate delivery
    this.logger.log(`[sendOtp] Attempting to send SMS to ${normalizedPhone}`);
    try {
      // Format OTP message using configured template
      const message = this.otpMessageFormat
        .replace(/{OTP}/g, otpVerification.otpCode)
        .replace(/{MINUTES}/g, this.otpExpiryMinutes.toString());
      this.logger.log(`[sendOtp] SMS message: ${message}`);
      this.logger.log(`[sendOtp] Calling smsService.sendSingleSms with bypassQueue=true`);
      const smsResult = await this.smsService.sendSingleSms({
        to: normalizedPhone,
        message,
        from: this.smsSenderId
      }, true); // Bypass queue for OTP - send immediately
      this.logger.log(`[sendOtp] SMS result - Success: ${smsResult.success}, Status: ${smsResult.status}, Error: ${smsResult.error || 'none'}`);
      
      // Check if AUTOGEN2 returned the OTP (when using 2factor.in AUTOGEN endpoint)
      // @ts-ignore - smsResult may have otpCode and sessionId from AUTOGEN2
      const twoFactorOtp = (smsResult as any).otpCode;
      // @ts-ignore
      const twoFactorSessionId = (smsResult as any).sessionId;
      
      if (twoFactorOtp) {
        // 2factor.in generated the OTP - update our database with the actual OTP sent
        this.logger.log(`[sendOtp] ⚠️ IMPORTANT: 2factor.in generated OTP: ${twoFactorOtp}`);
        this.logger.log(`[sendOtp] Updating database OTP from ${otpVerification.otpCode} to ${twoFactorOtp}`);
        otpVerification.otpCode = twoFactorOtp;
        await this.otpRepository.save(otpVerification);
        this.logger.log(`[sendOtp] ✅ Database updated with 2factor.in OTP`);
        
        if (twoFactorSessionId) {
          this.logger.log(`[sendOtp] 2factor.in Session ID: ${twoFactorSessionId} (for reference)`);
        }
      }
      
      if (!smsResult.success) {
        this.logger.error(`[sendOtp] SMS sending failed: ${smsResult.error}`);
        // Don't throw error - OTP is still generated and stored
        // User can request resend if SMS fails
      } else {
        this.logger.log(`[sendOtp] SMS sent successfully`);
      }
    } catch (error: any) {
      this.logger.error(`[sendOtp] Failed to send OTP SMS: ${error.message}`, error.stack);
      // Don't throw error - OTP is still generated and stored
      // User can request resend if SMS fails
    }

    this.logger.log(`[sendOtp] Returning verification token - Token: ${otpVerification.verificationToken.substring(0, 8)}...`);
    return {
      verificationToken: otpVerification.verificationToken,
      expiresAt: otpVerification.expiresAt
    };
  }

  /**
   * Verify OTP code
   */
  async verifyOtp(verificationToken: string, otpCode: string): Promise<{ verified: boolean; phoneNumber: string }> {
    this.logger.log(`[verifyOtp] Starting - Token: ${verificationToken.substring(0, 8)}..., OTP: ${otpCode}`);
    const otpVerification = await this.otpRepository.findOne({
      where: { verificationToken }
    });
    this.logger.log(`[verifyOtp] OTP record found: ${otpVerification ? 'Yes' : 'No'}`);

    if (!otpVerification) {
      this.logger.warn(`[verifyOtp] Invalid verification token: ${verificationToken.substring(0, 8)}...`);
      throw new NotFoundException("Invalid verification token");
    }
    this.logger.log(`[verifyOtp] OTP record - Phone: ${otpVerification.phoneNumber}, Verified: ${otpVerification.isVerified}, Expires: ${otpVerification.expiresAt}, Attempts: ${otpVerification.attemptCount}`);

    // Check if already verified
    if (otpVerification.isVerified) {
      this.logger.warn(`[verifyOtp] OTP already verified for phone: ${otpVerification.phoneNumber}`);
      throw new BadRequestException("OTP has already been verified");
    }

    // Check if expired
    const now = new Date();
    if (otpVerification.expiresAt < now) {
      this.logger.warn(`[verifyOtp] OTP expired - Expires: ${otpVerification.expiresAt}, Now: ${now}`);
      throw new BadRequestException("OTP has expired. Please request a new one");
    }

    // Check attempt count
    if (otpVerification.attemptCount >= this.maxAttempts) {
      this.logger.warn(`[verifyOtp] Max attempts exceeded - Attempts: ${otpVerification.attemptCount}, Max: ${this.maxAttempts}`);
      throw new BadRequestException("Maximum verification attempts exceeded. Please request a new OTP");
    }

    // Verify OTP code
    this.logger.log(`[verifyOtp] Comparing OTP - Expected: ${otpVerification.otpCode}, Provided: ${otpCode}`);
    if (otpVerification.otpCode !== otpCode) {
      otpVerification.attemptCount += 1;
      await this.otpRepository.save(otpVerification);
      this.logger.warn(`[verifyOtp] Invalid OTP - Attempts: ${otpVerification.attemptCount}/${this.maxAttempts}`);
      throw new BadRequestException(`Invalid OTP code. ${this.maxAttempts - otpVerification.attemptCount} attempts remaining`);
    }

    // Mark as verified
    this.logger.log(`[verifyOtp] OTP code matches, marking as verified`);
    otpVerification.isVerified = true;
    await this.otpRepository.save(otpVerification);
    this.logger.log(`[verifyOtp] OTP verified successfully for ${otpVerification.phoneNumber}`);

    return {
      verified: true,
      phoneNumber: otpVerification.phoneNumber
    };
  }

  /**
   * Check if phone number is verified (for user creation)
   */
  async isPhoneVerified(phoneNumber: string, verificationToken: string): Promise<boolean> {
    this.logger.log(`[isPhoneVerified] Checking - Phone: ${phoneNumber}, Token: ${verificationToken.substring(0, 8)}...`);
    const normalizedPhone = phoneNumber.replace(/\D/g, "");
    this.logger.log(`[isPhoneVerified] Normalized phone: ${normalizedPhone}`);

    const otpVerification = await this.otpRepository.findOne({
      where: {
        phoneNumber: normalizedPhone,
        verificationToken,
        isVerified: true
      }
    });

    if (!otpVerification) {
      this.logger.warn(`[isPhoneVerified] No verified OTP found for phone: ${normalizedPhone}`);
      return false;
    }

    this.logger.log(`[isPhoneVerified] Found verified OTP - Updated: ${otpVerification.updatedAt}`);

    // Check if verification is still valid (not too old - e.g., within 1 hour)
    const verificationAge = Date.now() - otpVerification.updatedAt.getTime();
    const maxVerificationAge = 60 * 60 * 1000; // 1 hour
    this.logger.log(`[isPhoneVerified] Verification age: ${verificationAge}ms, Max: ${maxVerificationAge}ms`);

    if (verificationAge > maxVerificationAge) {
      this.logger.warn(`[isPhoneVerified] Verification expired - Age: ${verificationAge}ms`);
      return false;
    }

    this.logger.log(`[isPhoneVerified] Phone verified: true`);
    return true;
  }

  /**
   * Clean up expired OTPs (can be called by a cron job)
   */
  async cleanupExpiredOtps(): Promise<number> {
    const result = await this.otpRepository.delete({
      expiresAt: LessThan(new Date())
    });
    return result.affected || 0;
  }
}

