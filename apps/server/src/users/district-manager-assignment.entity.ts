import { Column, Entity, JoinColumn, ManyToOne } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";
import { User } from "./user.entity";
import { District } from "../districts/district.entity";

@Entity("district_manager_assignments")
export class DistrictManagerAssignment extends BaseEntity {
  @Column({ type: "uuid" })
  districtManagerId!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "districtManagerId" })
  districtManager!: User;

  @Column({ type: "uuid" })
  districtId!: string;

  @ManyToOne(() => District)
  @JoinColumn({ name: "districtId" })
  district!: District;

  @Column({ type: "varchar", nullable: true })
  blockName?: string | null;

  @Column({ type: "varchar", nullable: true })
  panchayatName?: string | null;
}

