import { Body, Controller, Delete, Get, Param, Patch, Query, Req, UseGuards } from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { RoleName } from "../common/enums/role.enum";
import { DistrictGuard } from "../common/guards/district.guard";
import { StateGuard } from "../common/guards/state.guard";
import { RightOfWayMasterService } from "./right-of-way-master.service";
import { RequestUser } from "../common/types/request-user";
import { AuditLogService } from "../audit-log/audit-log.service";
import { AuditAction } from "../common/enums/audit-action.enum";

@Controller("master-data/right-of-way")
@UseGuards(StateGuard, DistrictGuard)
export class RightOfWayMasterController {
  constructor(
    private readonly masterService: RightOfWayMasterService,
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
    return this.masterService.findAll(stateId, districtId);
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
    return this.masterService.removeAll(stateId, districtId);
  }

  @Get("supervisors")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager
  )
  async getSupervisors(@Query("stateId") stateId: string) {
    if (!stateId) {
      return [];
    }
    return this.masterService.getSupervisorsByState(stateId);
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
    const before = await this.masterService.findOne(id);
    const updated = await this.masterService.assignToSupervisor(id, supervisorId);
    await this.auditLogService.log({
      entityName: "RightOfWayMaster",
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
    const before = await this.masterService.findOne(id);
    const updated = await this.masterService.removeSupervisorAssignment(id, supervisorId);
    await this.auditLogService.log({
      entityName: "RightOfWayMaster",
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
    console.log(`[RightOfWayMasterController] ========== getAssignedToMe START ==========`);
    console.log(`[RightOfWayMasterController] User details:`, {
      id: req.user.id,
      role: req.user.role,
      firstName: req.user.firstName,
      lastName: req.user.lastName
    });
    
    const result = await this.masterService.findAssignedToSupervisor(req.user.id);
    
    console.log(`[RightOfWayMasterController] Returning ${result.length} records to supervisor`);
    console.log(`[RightOfWayMasterController] ========== getAssignedToMe END ==========`);
    return result;
  }
}


