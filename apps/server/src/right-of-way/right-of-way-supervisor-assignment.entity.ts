import { Entity, JoinColumn, ManyToOne, PrimaryColumn, CreateDateColumn } from "typeorm";
import { RightOfWayMaster } from "./right-of-way-master.entity";
import { User } from "../users/user.entity";

@Entity("right_of_way_supervisor_assignments")
export class RightOfWaySupervisorAssignment {
  @PrimaryColumn({ type: "uuid" })
  masterId!: string;

  @PrimaryColumn({ type: "uuid" })
  supervisorId!: string;

  @ManyToOne(() => RightOfWayMaster, { onDelete: "CASCADE" })
  @JoinColumn({ name: "masterId" })
  master!: RightOfWayMaster;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "supervisorId" })
  supervisor!: User;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}

