import { Column, Entity, Index, ManyToOne, JoinColumn } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";
import { State } from "../states/state.entity";

@Entity("districts")
@Index(["stateId", "name"], { unique: true })
export class District extends BaseEntity {
  @Column({ type: "varchar" })
  name!: string;

  @Column({ type: "varchar", nullable: true })
  code?: string | null;

  @Column({ type: "uuid" })
  stateId!: string;

  @ManyToOne(() => State, (state) => state.districts, { onDelete: "CASCADE" })
  @JoinColumn({ name: "stateId" })
  state!: State;
}

