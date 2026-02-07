import { Column, Entity, OneToMany } from "typeorm";
import { BaseEntity } from "../common/entities/base.entity";
import { District } from "../districts/district.entity";

@Entity("states")
export class State extends BaseEntity {
  @Column({ type: "varchar", unique: true })
  name!: string;

  @Column({ type: "varchar", unique: true })
  code!: string;

  @OneToMany(() => District, (district) => district.state)
  districts!: District[];
}

