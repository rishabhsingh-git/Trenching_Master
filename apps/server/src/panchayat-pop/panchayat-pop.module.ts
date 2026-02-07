import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { PanchayatPopSurvey } from "./panchayat-pop.entity";
import { PanchayatPopService } from "./panchayat-pop.service";
import { PanchayatPopController } from "./panchayat-pop.controller";
import { AuditLogModule } from "../audit-log/audit-log.module";

@Module({
  imports: [TypeOrmModule.forFeature([PanchayatPopSurvey]), AuditLogModule],
  providers: [PanchayatPopService],
  controllers: [PanchayatPopController],
  exports: [TypeOrmModule, PanchayatPopService]
})
export class PanchayatPopModule {}

