import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { RightOfWaySurvey } from "./right-of-way.entity";
import { RightOfWayService } from "./right-of-way.service";
import { RightOfWayController } from "./right-of-way.controller";
import { RightOfWayMaster } from "./right-of-way-master.entity";
import { RightOfWayMasterService } from "./right-of-way-master.service";
import { RightOfWayMasterController } from "./right-of-way-master.controller";
import { AuditLogModule } from "../audit-log/audit-log.module";

@Module({
  imports: [TypeOrmModule.forFeature([RightOfWaySurvey, RightOfWayMaster]), AuditLogModule],
  providers: [RightOfWayService, RightOfWayMasterService],
  controllers: [RightOfWayController, RightOfWayMasterController],
  exports: [TypeOrmModule, RightOfWayService, RightOfWayMasterService]
})
export class RightOfWayModule {}

