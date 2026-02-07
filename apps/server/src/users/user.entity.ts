import { Column, Entity, Index, JoinColumn, ManyToOne } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";
import { Role } from "../roles/role.entity";
import { State } from "../states/state.entity";
import { District } from "../districts/district.entity";

@Entity("users")
export class User extends BaseEntity {
  @Column({ type: "varchar", unique: true })
  @Index()
  username!: string;

  @Column({ type: "varchar" })
  firstName!: string;

  @Column({ type: "varchar" })
  lastName!: string;

  @Column({ type: "varchar" })
  email!: string;

  @Column({ type: "varchar", nullable: true })
  phone?: string | null;

  @Column({ type: "varchar" })
  passwordHash!: string;

  @Column({ type: "boolean", default: true })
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
}

