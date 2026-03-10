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
    console.log(`[MasterDataController.list] Request received with stateId: ${stateId}, districtId: ${districtId}`);
    const records = await this.masterDataService.findAll(stateId, districtId);
    
    // Log the data being returned
    console.log(`[MasterDataController.list] Returning ${records.length} records`);
    records.forEach((record, index) => {
      if (record.supervisorAssignments && record.supervisorAssignments.length > 0) {
        console.log(`[MasterDataController.list] Record ${index} supervisor assignments before serialization:`, 
          record.supervisorAssignments.map(a => ({
            supervisorId: a.supervisorId,
            supervisor: a.supervisor ? { id: a.supervisor.id, name: `${a.supervisor.firstName} ${a.supervisor.lastName}` } : null
          }))
        );
      }
    });
    
    return records;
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

  @Get("supervisors")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager
  )
  async getSupervisors(@Query("stateId") stateId: string) {
    console.log(`[getSupervisors Controller] Received stateId: ${stateId}`);
    if (!stateId) {
      console.warn(`[getSupervisors Controller] No stateId provided, returning empty array`);
      return [];
    }
    const result = await this.masterDataService.getSupervisorsByState(stateId);
    console.log(`[getSupervisors Controller] Returning ${result.length} supervisors`);
    return result;
  }

  @Patch(":id/assign")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager
  )
  async assignToSupervisor(
    @Req() req: { user: RequestUser },
    @Param("id") id: string,
    @Body("supervisorId") supervisorId: string
  ) {
    const before = await this.masterDataService.findOne(id);
    const updated = await this.masterDataService.assignToSupervisor(id, supervisorId);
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

  @Delete(":id/assign/:supervisorId")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager
  )
  async removeSupervisorAssignment(
    @Req() req: { user: RequestUser },
    @Param("id") id: string,
    @Param("supervisorId") supervisorId: string
  ) {
    const before = await this.masterDataService.findOne(id);
    const updated = await this.masterDataService.removeSupervisorAssignment(id, supervisorId);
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

  @Get("assigned-to-me")
  @Roles(RoleName.Supervisor)
  async getAssignedToMe(@Req() req: { user: RequestUser }) {
    console.log(`[MasterDataController] ========== getAssignedToMe START ==========`);
    console.log(`[MasterDataController] User details:`, {
      id: req.user.id,
      email: req.user.email,
      role: req.user.role,
      firstName: req.user.firstName,
      lastName: req.user.lastName
    });
    
    const result = await this.masterDataService.findAssignedToSupervisor(req.user.id);
    
    console.log(`[MasterDataController] Returning ${result.length} records to supervisor`);
    const targetUniqueId = "00642201";
    const hasTarget = result.some(r => r.uniqueId === targetUniqueId);
    if (hasTarget) {
      console.log(`[MasterDataController] ✓✓✓ TARGET UNIQUE ID ${targetUniqueId} IS IN RESPONSE ✓✓✓`);
    } else {
      console.log(`[MasterDataController] ⚠️ WARNING: Target unique ID ${targetUniqueId} NOT IN RESPONSE`);
      console.log(`[MasterDataController] Response unique IDs: ${result.map(r => r.uniqueId).join(', ')}`);
    }
    console.log(`[MasterDataController] ========== getAssignedToMe END ==========`);
    return result;
  }
}

