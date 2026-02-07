import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { RoleName } from "../common/enums/role.enum";
import { DistrictGuard } from "../common/guards/district.guard";
import { StateGuard } from "../common/guards/state.guard";
import { AuditAction } from "../common/enums/audit-action.enum";
import { AuditLogService } from "../audit-log/audit-log.service";
import { RequestUser } from "../common/types/request-user";
import { MasterDataService } from "./master-data.service";
import { CreatePanchayatPopMasterDto, UpdatePanchayatPopMasterDto } from "./master-data.dto";

@Controller("master-data/panchayat-pop")
@UseGuards(StateGuard, DistrictGuard)
export class MasterDataController {
  constructor(
    private readonly masterDataService: MasterDataService,
    private readonly auditLogService: AuditLogService
  ) {}

  @Get()
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async list(@Query("stateId") stateId?: string, @Query("districtId") districtId?: string) {
    return this.masterDataService.findAll(stateId, districtId);
  }

  @Post()
  @Roles(RoleName.ProjectHead, RoleName.ProjectManager)
  async create(@Req() req: { user: RequestUser }, @Body() dto: CreatePanchayatPopMasterDto) {
    const created = await this.masterDataService.create(dto);
    await this.auditLogService.log({
      entityName: "PanchayatPopMaster",
      entityId: created.id,
      action: AuditAction.Create,
      actorId: req.user.id,
      after: created as unknown as Record<string, unknown>
    });
    return created;
  }

  @Patch(":id")
  @Roles(RoleName.ProjectHead, RoleName.ProjectManager)
  async update(
    @Req() req: { user: RequestUser },
    @Param("id") id: string,
    @Body() dto: UpdatePanchayatPopMasterDto
  ) {
    const before = await this.masterDataService.findOne(id);
    const updated = await this.masterDataService.update(id, dto);
    await this.auditLogService.log({
      entityName: "PanchayatPopMaster",
      entityId: id,
      action: AuditAction.Update,
      actorId: req.user.id,
      before: before as unknown as Record<string, unknown>,
      after: updated as unknown as Record<string, unknown>
    });
    return updated;
  }

  @Delete("reset")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async reset(@Query("stateId") stateId?: string, @Query("districtId") districtId?: string) {
    return this.masterDataService.removeAll(stateId, districtId);
  }

  @Get("blocks")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async getBlocks(@Query("stateId") stateId?: string, @Query("districtId") districtId?: string) {
    return this.masterDataService.getBlocks(stateId, districtId);
  }

  @Get("olt-locations")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async getOltLocations(@Query("stateId") stateId?: string, @Query("districtId") districtId?: string) {
    return this.masterDataService.getOltLocations(stateId, districtId);
  }

  @Get("panchayat-names")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async getPanchayatNames(
    @Query("stateId") stateId?: string,
    @Query("districtId") districtId?: string,
    @Query("block") block?: string
  ) {
    return this.masterDataService.getPanchayatNames(stateId, districtId, block);
  }

  @Get("district-code")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async getDistrictCode(@Query("stateId") stateId: string, @Query("districtId") districtId: string) {
    const code = await this.masterDataService.getDistrictCode(stateId, districtId);
    return { districtCode: code };
  }

  @Get("block-code")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async getBlockCode(
    @Query("stateId") stateId: string,
    @Query("districtId") districtId: string,
    @Query("block") block: string
  ) {
    const code = await this.masterDataService.getBlockCode(stateId, districtId, block);
    return { blockCode: code };
  }

  @Get("lgd-code")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async getLgdCode(
    @Query("stateId") stateId: string,
    @Query("districtId") districtId: string,
    @Query("block") block: string,
    @Query("panchayatName") panchayatName: string
  ) {
    const code = await this.masterDataService.getLgdCode(stateId, districtId, block, panchayatName);
    return { lgdCode: code };
  }

  @Delete(":id")
  @Roles(RoleName.ProjectHead, RoleName.ProjectManager)
  async remove(@Req() req: { user: RequestUser }, @Param("id") id: string) {
    const before = await this.masterDataService.findOne(id);
    await this.masterDataService.remove(id);
    await this.auditLogService.log({
      entityName: "PanchayatPopMaster",
      entityId: id,
      action: AuditAction.Delete,
      actorId: req.user.id,
      before: before as unknown as Record<string, unknown>
    });
    return { id };
  }
}

