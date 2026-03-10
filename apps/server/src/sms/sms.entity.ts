import { Column, Entity } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";
import { SmsStatus } from "./sms-status.enum";
import { SmsProvider } from "./sms-provider.enum";

@Entity("sms_logs")
export class SmsLog extends BaseEntity {
  @Column({ type: "varchar" })
  provider!: SmsProvider;

  @Column({ type: "varchar" })
  to!: string;

  @Column({ type: "text" })
  message!: string;

  @Column({ type: "varchar", nullable: true })
  from?: string | null;

  @Column({ type: "varchar", default: SmsStatus.Pending })
  status!: SmsStatus;

  @Column({ type: "varchar", nullable: true })
  messageId?: string | null;

  @Column({ type: "varchar", nullable: true })
  requestId?: string | null;

  @Column({ type: "text", nullable: true })
  error?: string | null;

  @Column({ type: "jsonb", nullable: true })
  metadata?: Record<string, unknown> | null;

  @Column({ type: "timestamp", nullable: true })
  sentAt?: Date | null;

  @Column({ type: "timestamp", nullable: true })
  deliveredAt?: Date | null;

  @Column({ type: "integer", default: 0 })
  retryCount!: number;
}







