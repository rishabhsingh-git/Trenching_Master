import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { District } from "./district.entity";
import { DistrictsService } from "./districts.service";
import { DistrictsController } from "./districts.controller";
import { StatesModule } from "../states/states.module";

@Module({
  imports: [TypeOrmModule.forFeature([District]), StatesModule],
  providers: [DistrictsService],
  controllers: [DistrictsController],
  exports: [TypeOrmModule, DistrictsService]
})
export class DistrictsModule {}

