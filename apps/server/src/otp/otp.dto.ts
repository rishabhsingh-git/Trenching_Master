import { IsString, IsNotEmpty, Length, Matches } from "class-validator";

export class SendOtpDto {
  @IsString()
  @IsNotEmpty()
  phoneNumber!: string;
}

export class VerifyOtpDto {
  @IsString()
  @IsNotEmpty()
  verificationToken!: string;

  @IsString()
  @IsNotEmpty()
  @Length(6, 6)
  @Matches(/^\d{6}$/, {
    message: "OTP must be a 6-digit number"
  })
  otpCode!: string;
}

export class SendOtpResponseDto {
  verificationToken!: string;
  expiresAt!: Date;
  message!: string;
}

export class VerifyOtpResponseDto {
  verified!: boolean;
  phoneNumber!: string;
  message!: string;
}

