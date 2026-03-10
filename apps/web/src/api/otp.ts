import { post } from "@/services/api";

export interface SendOtpRequest {
  phoneNumber: string;
}

export interface SendOtpResponse {
  verificationToken: string;
  expiresAt: string;
  message: string;
}

export interface VerifyOtpRequest {
  verificationToken: string;
  otpCode: string;
}

export interface VerifyOtpResponse {
  verified: boolean;
  phoneNumber: string;
  message: string;
}

export async function sendOtp(payload: SendOtpRequest) {
  return post<SendOtpResponse, SendOtpRequest>("/otp/send", payload);
}

export async function verifyOtp(payload: VerifyOtpRequest) {
  return post<VerifyOtpResponse, VerifyOtpRequest>("/otp/verify", payload);
}

