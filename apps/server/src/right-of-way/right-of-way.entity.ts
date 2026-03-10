import { Column, Entity, JoinColumn, ManyToOne } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";
import { SurveyStatus } from "../common/enums/survey-status.enum";
import { User } from "../users/user.entity";
import { RightOfWayMaster } from "./right-of-way-master.entity";

@Entity("right_of_way_surveys")
export class RightOfWaySurvey extends BaseEntity {
  @Column({ type: "uuid" })
  masterId!: string;

  @ManyToOne(() => RightOfWayMaster, { onDelete: "CASCADE" })
  @JoinColumn({ name: "masterId" })
  master!: RightOfWayMaster;

  @Column({ type: "uuid" })
  stateId!: string;

  @Column({ type: "uuid" })
  districtId!: string;

  @Column({ type: "uuid", nullable: true })
  createdById?: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: "createdById" })
  createdBy?: User | null;

  @Column({ type: "varchar", default: SurveyStatus.Draft })
  status!: SurveyStatus;

  @Column({ type: "varchar", nullable: true })
  contactName?: string | null;

  @Column({ type: "varchar", nullable: true })
  contactPhone?: string | null;

  @Column({ type: "text", nullable: true })
  remarks?: string | null;

  @Column({ type: "text", nullable: true })
  projectManagerComments?: string | null;

  @Column({ type: "text", nullable: true })
  projectHeadComments?: string | null;

  @Column({ type: "uuid", nullable: true })
  districtManagerVerifiedById?: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: "districtManagerVerifiedById" })
  districtManagerVerifiedBy?: User | null;

  @Column({ type: "timestamptz", nullable: true })
  districtManagerVerifiedAt?: Date | null;

  @Column({ type: "uuid", nullable: true })
  projectManagerVerifiedById?: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: "projectManagerVerifiedById" })
  projectManagerVerifiedBy?: User | null;

  @Column({ type: "timestamptz", nullable: true })
  projectManagerVerifiedAt?: Date | null;

  @Column({ type: "uuid", nullable: true })
  projectHeadVerifiedById?: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: "projectHeadVerifiedById" })
  projectHeadVerifiedBy?: User | null;

  @Column({ type: "timestamptz", nullable: true })
  projectHeadVerifiedAt?: Date | null;

  @Column({ type: "text", nullable: true })
  districtManagerComments?: string | null;

  @Column({ type: "uuid", nullable: true })
  rejectedById?: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: "rejectedById" })
  rejectedBy?: User | null;

  @Column({ type: "timestamptz", nullable: true })
  rejectedAt?: Date | null;

  @Column({ type: "boolean", default: false, nullable: false, name: "districtManagerApproved" })
  districtManagerApproved!: boolean;

  @Column({ type: "boolean", default: false, nullable: false, name: "projectManagerApproved" })
  projectManagerApproved!: boolean;

  @Column({ type: "boolean", default: false, nullable: false, name: "projectHeadApproved" })
  projectHeadApproved!: boolean;

  @Column({ type: "timestamptz", nullable: true })
  submittedAt?: Date | null;

  @Column({ type: "timestamptz", nullable: true })
  verifiedAt?: Date | null;

  @Column({ type: "uuid", nullable: true })
  verifiedById?: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: "verifiedById" })
  verifiedBy?: User | null;

  // Store all survey data fields in JSONB for flexibility
  @Column({ type: "jsonb", nullable: true })
  surveyData?: Record<string, unknown> | null;
}

