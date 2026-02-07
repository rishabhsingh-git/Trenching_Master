import { Module } from "@nestjs/common";
import { BulkUploadService } from "./bulk-upload.service";
import { BulkUploadController } from "./bulk-upload.controller";
import { MasterDataModule } from "../master-data/master-data.module";
import { DistrictsModule } from "../districts/districts.module";
import { RightOfWayModule } from "../right-of-way/right-of-way.module";

@Module({
  imports: [MasterDataModule, DistrictsModule, RightOfWayModule],
  providers: [BulkUploadService],
  controllers: [BulkUploadController]
})
export class BulkUploadModule {}

