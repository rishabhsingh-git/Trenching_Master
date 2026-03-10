import { Column, Entity, Index, JoinColumn, ManyToOne } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";
import { Role } from "../roles/role.entity";
import { State } from "../states/state.entity";
import { District } from "../districts/district.entity";
import { Project } from "../projects/project.entity";

@Entity("users")
export class User extends BaseEntity {
  @Column({ type: "varchar", unique: true })
  @Index()
  username!: string;

  @Column({ type: "varchar" })
  firstName!: string;

  @Column({ type: "varchar" })
  lastName!: string;

  @Column({ type: "varchar", nullable: true })
  email?: string | null;

  @Column({ type: "varchar" })
  phone!: string;

  @Column({ type: "varchar" })
  passwordHash!: string;

  @Column({ type: "boolean", default: false })
  isActive!: boolean;

  @Column({ type: "uuid" })
  roleId!: string;

  @ManyToOne(() => Role, { eager: true })
  @JoinColumn({ name: "roleId" })
  role!: Role;

  @Column({ type: "uuid", nullable: true })
  stateId?: string | null;

  @ManyToOne(() => State, { nullable: true })
  @JoinColumn({ name: "stateId" })
  state?: State | null;

  @Column({ type: "uuid", nullable: true })
  districtId?: string | null;

  @ManyToOne(() => District, { nullable: true })
  @JoinColumn({ name: "districtId" })
  district?: District | null;

  @Column({ type: "uuid", nullable: true })
  projectId?: string | null;

  @ManyToOne(() => Project, { nullable: true })
  @JoinColumn({ name: "projectId" })
  project?: Project | null;

  @Column({ type: "boolean", default: false })
  isApproved!: boolean;

  @Column({ type: "timestamp", nullable: true })
  approvedAt?: Date | null;

  @Column({ type: "uuid", nullable: true })
  createdById?: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: "createdById" })
  createdBy?: User | null;

  @Column({ type: "uuid", nullable: true })
  approvedById?: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: "approvedById" })
  approvedBy?: User | null;
}

