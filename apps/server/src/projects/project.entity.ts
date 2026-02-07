import { Column, Entity, JoinColumn, ManyToOne } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";
import { ProjectStatus } from "./project-status.enum";
import { User } from "../users/user.entity";

@Entity("projects")
export class Project extends BaseEntity {
  @Column({ type: "varchar", unique: true })
  projectCode!: string;

  @Column({ type: "varchar" })
  projectName!: string;

  @Column({ type: "varchar" })
  projectType!: string;

  @Column({ type: "text", nullable: true })
  description?: string | null;

  @Column({ type: "varchar", nullable: true })
  ownerOrganization?: string | null;

  @Column({ type: "date", nullable: true })
  startDate?: Date | null;

  @Column({ type: "date", nullable: true })
  endDate?: Date | null;

  @Column({ type: "varchar", default: ProjectStatus.Active })
  status!: ProjectStatus;

  @Column({ type: "uuid", nullable: true })
  createdById?: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: "createdById" })
  createdBy?: User | null;
}

