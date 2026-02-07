import { Column, Entity, JoinColumn, ManyToOne } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";
import { AuditAction } from "../common/enums/audit-action.enum";
import { User } from "../users/user.entity";

@Entity("audit_logs")
export class AuditLog extends BaseEntity {
  @Column({ type: "varchar" })
  entityName!: string;

  @Column({ type: "uuid" })
  entityId!: string;

  @Column({ type: "varchar" })
  action!: AuditAction;

  @Column({ type: "uuid", nullable: true })
  actorId?: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: "actorId" })
  actor?: User | null;

  @Column({ type: "jsonb", nullable: true })
  before?: Record<string, unknown> | null;

  @Column({ type: "jsonb", nullable: true })
  after?: Record<string, unknown> | null;

  @Column({ type: "jsonb", nullable: true })
  metadata?: Record<string, unknown> | null;
}

