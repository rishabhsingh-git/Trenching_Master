import { Entity, JoinColumn, ManyToOne, PrimaryColumn, CreateDateColumn } from "typeorm";
import { PanchayatPopMaster } from "./panchayat-pop-master.entity";
import { User } from "../users/user.entity";

@Entity("panchayat_pop_supervisor_assignments")
export class PanchayatPopSupervisorAssignment {
  @PrimaryColumn({ type: "uuid" })
  masterId!: string;

  @PrimaryColumn({ type: "uuid" })
  supervisorId!: string;

  @ManyToOne(() => PanchayatPopMaster, { onDelete: "CASCADE" })
  @JoinColumn({ name: "masterId" })
  master!: PanchayatPopMaster;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "supervisorId" })
  supervisor!: User;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}

