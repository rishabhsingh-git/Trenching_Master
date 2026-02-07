import { Column, Entity, JoinColumn, ManyToOne } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";
import { PanchayatPopMaster } from "./panchayat-pop-master.entity";

@Entity("master_data_extras")
export class MasterDataExtra extends BaseEntity {
  @Column({ type: "uuid" })
  masterId!: string;

  @ManyToOne(() => PanchayatPopMaster, (master) => master.extras, { onDelete: "CASCADE" })
  @JoinColumn({ name: "masterId" })
  master!: PanchayatPopMaster;

  @Column({ type: "varchar" })
  key!: string;

  @Column({ type: "varchar" })
  value!: string;
}

