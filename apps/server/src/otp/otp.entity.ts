import { Column, Entity, Index } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";

@Entity("otp_verifications")
export class OtpVerification extends BaseEntity {
  @Column({ type: "varchar" })
  @Index()
  phoneNumber!: string;

  @Column({ type: "varchar", length: 6 })
  otpCode!: string;

  @Column({ type: "varchar", unique: true })
  @Index()
  verificationToken!: string;

  @Column({ type: "boolean", default: false })
  isVerified!: boolean;

  @Column({ type: "timestamp" })
  expiresAt!: Date;

  @Column({ type: "int", default: 0 })
  attemptCount!: number;
}

