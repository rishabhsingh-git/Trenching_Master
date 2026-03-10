import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { PanchayatPopMaster } from "./panchayat-pop-master.entity";
import { MasterDataExtra } from "./master-data-extra.entity";
import { PanchayatPopSupervisorAssignment } from "./panchayat-pop-supervisor-assignment.entity";
import { MasterDataService } from "./master-data.service";
import { MasterDataController } from "./master-data.controller";
import { AuditLogModule } from "../audit-log/audit-log.module";
import { State } from "../states/state.entity";
import { District } from "../districts/district.entity";
import { User } from "../users/user.entity";

@Module({
  imports: [TypeOrmModule.forFeature([PanchayatPopMaster, MasterDataExtra, PanchayatPopSupervisorAssignment, State, District, User]), AuditLogModule],
  providers: [MasterDataService],
  controllers: [MasterDataController],
  exports: [TypeOrmModule, MasterDataService]
})
export class MasterDataModule {}

