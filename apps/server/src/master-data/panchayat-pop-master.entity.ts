import { Column, Entity, JoinColumn, ManyToOne, OneToMany } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";
import { State } from "../states/state.entity";
import { District } from "../districts/district.entity";
import { MasterDataExtra } from "./master-data-extra.entity";

@Entity("panchayat_pop_master")
export class PanchayatPopMaster extends BaseEntity {
  @Column({ type: "uuid" })
  stateId!: string;

  @ManyToOne(() => State, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "stateId" })
  state!: State;

  @Column({ type: "uuid" })
  districtId!: string;

  @ManyToOne(() => District, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "districtId" })
  district!: District;

  @Column({ type: "varchar" })
  block!: string;

  @Column({ type: "varchar" })
  gramPanchayat!: string;

  @Column({ type: "varchar" })
  popName!: string;

  @Column({ type: "double precision", nullable: true })
  latitude?: number | null;

  @Column({ type: "double precision", nullable: true })
  longitude?: number | null;

  @Column({ type: "double precision", nullable: true })
  endsAtLatitude?: number | null;

  @OneToMany(() => MasterDataExtra, (extra) => extra.master, { cascade: true })
  extras?: MasterDataExtra[];
}

