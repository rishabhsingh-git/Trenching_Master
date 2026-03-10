import { Column, Entity, OneToMany } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";
import { RightOfWaySupervisorAssignment } from "./right-of-way-supervisor-assignment.entity";

@Entity("right_of_way_masters")
export class RightOfWayMaster extends BaseEntity {
  @Column({ type: "uuid" })
  stateId!: string;

  @Column({ type: "uuid", nullable: true })
  districtId?: string | null;

  @Column({ type: "varchar", nullable: true })
  spanId?: string | null;

  @Column({ type: "varchar", nullable: true })
  trenchId?: string | null;

  @Column({ type: "varchar", nullable: true })
  fromGpName?: string | null;

  @Column({ type: "varchar", nullable: true })
  toGpName?: string | null;

  @Column({ type: "double precision" })
  startLatitude!: number;

  @Column({ type: "double precision" })
  startLongitude!: number;

  @Column({ type: "double precision" })
  endLatitude!: number;

  @Column({ type: "double precision" })
  endLongitude!: number;

  @Column({ type: "jsonb", nullable: true })
  extras?: Array<{ key: string; value: string }> | null;

  @OneToMany(() => RightOfWaySupervisorAssignment, (assignment) => assignment.master, { cascade: true })
  supervisorAssignments?: RightOfWaySupervisorAssignment[];
}

