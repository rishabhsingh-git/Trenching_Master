import { Body, Controller, Post, Req, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Roles } from "../common/decorators/roles.decorator";
import { RoleName } from "../common/enums/role.enum";
import { BulkUploadService } from "./bulk-upload.service";
import { CreatePanchayatPopMasterDto } from "../master-data/master-data.dto";
import { CreateRightOfWayMasterDto } from "../right-of-way/right-of-way-master.dto";
import { RequestUser } from "../common/types/request-user";

@Controller("bulk-upload")
export class BulkUploadController {
  constructor(private readonly bulkUploadService: BulkUploadService) {}

  @Post("panchayat-pop/preview")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager)
  @UseInterceptors(FileInterceptor("file"))
  async previewPanchayatPop(
    @Req() req: { user: RequestUser },
    @UploadedFile() file?: Express.Multer.File,
    @Body("stateId") stateId?: string
  ) {
    if (!file) {
      return { rows: [], errors: [{ row: 0, messages: ["File is required"] }] };
    }
    const actor = req.user;
    const resolvedStateId =
      actor.role === RoleName.SuperUser ? stateId : actor.stateId ?? stateId;
    if (!resolvedStateId) {
      return { rows: [], errors: [{ row: 0, messages: ["State is required"] }] };
    }
    return this.bulkUploadService.previewPanchayatPop(file.buffer, resolvedStateId);
  }

  @Post("panchayat-pop/commit")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager)
  async commitPanchayatPop(@Req() req: { user: RequestUser }, @Body() rows: CreatePanchayatPopMasterDto[]) {
    const actor = req.user;
    if (actor.role !== RoleName.SuperUser) {
      rows.forEach((row) => {
        row.stateId = actor.stateId ?? row.stateId;
      });
    }
    return this.bulkUploadService.commitPanchayatPop(rows);
  }

  @Post("right-of-way/preview")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager)
  @UseInterceptors(FileInterceptor("file"))
  async previewRightOfWay(
    @Req() req: { user: RequestUser },
    @UploadedFile() file?: Express.Multer.File,
    @Body("stateId") stateId?: string
  ) {
    if (!file) {
      return { rows: [], errors: [{ row: 0, messages: ["File is required"] }] };
    }
    const actor = req.user;
    const resolvedStateId =
      actor.role === RoleName.SuperUser ? stateId : actor.stateId ?? stateId;
    if (!resolvedStateId) {
      return { rows: [], errors: [{ row: 0, messages: ["State is required"] }] };
    }
    return this.bulkUploadService.previewRightOfWay(file.buffer, resolvedStateId, actor.districtId);
  }

  @Post("right-of-way/commit")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager)
  async commitRightOfWay(@Req() req: { user: RequestUser }, @Body() rows: CreateRightOfWayMasterDto[]) {
    const actor = req.user;
    if (actor.role !== RoleName.SuperUser) {
      rows.forEach((row) => {
        row.stateId = actor.stateId ?? row.stateId;
        if (actor.districtId) {
          row.districtId = actor.districtId;
        }
      });
    }
    return this.bulkUploadService.commitRightOfWay(rows);
  }
}

