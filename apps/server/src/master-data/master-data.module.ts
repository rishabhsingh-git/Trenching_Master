import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { PanchayatPopMaster } from "./panchayat-pop-master.entity";
import { MasterDataExtra } from "./master-data-extra.entity";
import { MasterDataService } from "./master-data.service";
import { MasterDataController } from "./master-data.controller";
import { AuditLogModule } from "../audit-log/audit-log.module";

@Module({
  imports: [TypeOrmModule.forFeature([PanchayatPopMaster, MasterDataExtra]), AuditLogModule],
  providers: [MasterDataService],
  controllers: [MasterDataController],
  exports: [TypeOrmModule, MasterDataService]
})
export class MasterDataModule {}

