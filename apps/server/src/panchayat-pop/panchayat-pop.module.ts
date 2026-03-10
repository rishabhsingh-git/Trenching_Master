import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { PanchayatPopSurvey } from "./panchayat-pop.entity";
import { PanchayatPopService } from "./panchayat-pop.service";
import { PanchayatPopController } from "./panchayat-pop.controller";
import { AuditLogModule } from "../audit-log/audit-log.module";
import { PanchayatPopMaster } from "../master-data/panchayat-pop-master.entity";
import { MasterDataExtra } from "../master-data/master-data-extra.entity";
import { PanchayatPopSupervisorAssignment } from "../master-data/panchayat-pop-supervisor-assignment.entity";
import { DistrictManagerAssignment } from "../users/district-manager-assignment.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([PanchayatPopSurvey, PanchayatPopMaster, MasterDataExtra, PanchayatPopSupervisorAssignment, DistrictManagerAssignment]),
    AuditLogModule
  ],
  providers: [PanchayatPopService],
  controllers: [PanchayatPopController],
  exports: [TypeOrmModule, PanchayatPopService]
})
export class PanchayatPopModule {}

