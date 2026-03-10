import { Column, Entity, Index } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";

@Entity("roles")
export class Role extends BaseEntity {
  @Column({ type: "varchar", unique: true })
  @Index()
  name!: string; // Changed from RoleName enum to string for dynamic roles

  @Column({ type: "varchar", default: "" })
  description!: string;

  @Column({ type: "integer", nullable: true })
  hierarchyOrder!: number | null; // Lower number = higher in hierarchy (1 = top, null = no hierarchy)
}

