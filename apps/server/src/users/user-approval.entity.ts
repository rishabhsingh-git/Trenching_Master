import { Column, Entity, Index, JoinColumn, ManyToOne } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";
import { User } from "./user.entity";

export enum ApprovalStatus {
  Pending = "PENDING",
  Approved = "APPROVED",
  Rejected = "REJECTED"
}

@Entity("user_approvals")
export class UserApproval extends BaseEntity {
  @Column({ type: "uuid" })
  @Index()
  userId!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: "userId" })
  user!: User;

  @Column({ type: "uuid", nullable: true })
  @Index()
  approverId?: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: "approverId" })
  approver?: User | null;

  @Column({ type: "uuid" })
  @Index()
  requestedById!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: "requestedById" })
  requestedBy!: User;

  @Column({ type: "varchar", default: ApprovalStatus.Pending })
  status!: ApprovalStatus;

  @Column({ type: "text", nullable: true })
  comments?: string | null;

  @Column({ type: "timestamp", nullable: true })
  approvedAt?: Date | null;

  @Column({ type: "timestamp", nullable: true })
  rejectedAt?: Date | null;
}

