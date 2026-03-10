import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards, BadRequestException, NotFoundException } from "@nestjs/common";
import { RolesService } from "./roles.service";
import { Roles } from "../common/decorators/roles.decorator";
import { RoleName } from "../common/enums/role.enum";
import { CreateRoleDto, UpdateRoleDto, UpdateHierarchyDto } from "./roles.dto";
import { RequestUser } from "../common/types/request-user";
import { AuditLogService } from "../audit-log/audit-log.service";
import { AuditAction } from "../common/enums/audit-action.enum";

@Controller("roles")
export class RolesController {
  constructor(
    private readonly rolesService: RolesService,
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
  async listRoles() {
    return this.rolesService.findAll();
  }

  @Get(":id")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager
  )
  async getRole(@Param("id") id: string) {
    return this.rolesService.findOne(id);
  }

  @Post()
  @Roles(RoleName.SuperUser)
  async createRole(
    @Req() req: { user: RequestUser },
    @Body() dto: CreateRoleDto
  ) {
    const created = await this.rolesService.create(dto);
    await this.auditLogService.log({
      entityName: "Role",
      entityId: created.id,
      action: AuditAction.Create,
      actorId: req.user.id,
      after: created as unknown as Record<string, unknown>
    });
    return created;
  }

  @Patch(":id")
  @Roles(RoleName.SuperUser)
  async updateRole(
    @Req() req: { user: RequestUser },
    @Param("id") id: string,
    @Body() dto: UpdateRoleDto
  ) {
    const before = await this.rolesService.findOne(id);
    const updated = await this.rolesService.update(id, dto);
    await this.auditLogService.log({
      entityName: "Role",
      entityId: id,
      action: AuditAction.Update,
      actorId: req.user.id,
      before: before as unknown as Record<string, unknown>,
      after: updated as unknown as Record<string, unknown>
    });
    return updated;
  }

  @Delete(":id")
  @Roles(RoleName.SuperUser)
  async deleteRole(
    @Req() req: { user: RequestUser },
    @Param("id") id: string
  ) {
    const before = await this.rolesService.findOne(id);
    await this.rolesService.remove(id);
    await this.auditLogService.log({
      entityName: "Role",
      entityId: id,
      action: AuditAction.Delete,
      actorId: req.user.id,
      before: before as unknown as Record<string, unknown>
    });
    return { id };
  }

  @Patch("hierarchy/update")
  @Roles(RoleName.SuperUser)
  async updateHierarchy(
    @Req() req: { user: RequestUser },
    @Body() dto: UpdateHierarchyDto
  ) {
    // Validate that all role IDs exist
    const roles = await Promise.all(
      dto.roleIds.map(roleId => this.rolesService.findOne(roleId).catch(() => null))
    );

    // Check if any role was not found
    const notFoundIndices: number[] = [];
    roles.forEach((role, index) => {
      if (!role) {
        notFoundIndices.push(index);
      }
    });

    if (notFoundIndices.length > 0) {
      const notFoundIds = notFoundIndices.map(i => dto.roleIds[i]);
      throw new NotFoundException(
        `The following role IDs were not found: ${notFoundIds.join(", ")}`
      );
    }

    // Prevent updating SuperUser role hierarchy
    const superUserRoles = roles.filter(role => 
      role && (role.name.toLowerCase() === "super_user" || role.name.toLowerCase() === "superuser")
    );
    if (superUserRoles.length > 0) {
      throw new BadRequestException("Super User role cannot be included in the hierarchy");
    }

    // Check for duplicate role IDs
    const uniqueIds = new Set(dto.roleIds);
    if (uniqueIds.size !== dto.roleIds.length) {
      throw new BadRequestException("Duplicate role IDs are not allowed in the hierarchy");
    }

    // Update hierarchy order for all roles based on the order in the array
    // First role in array gets order 1, second gets 2, etc.
    // SuperUser should always be at top (order 0 or null)
    const updates = dto.roleIds.map((roleId, index) => ({
      id: roleId,
      hierarchyOrder: index + 1
    }));

    try {
      for (const update of updates) {
        const role = roles[dto.roleIds.indexOf(update.id)];
        if (role) {
          await this.rolesService.update(update.id, { 
            name: role.name,
            description: role.description,
            hierarchyOrder: update.hierarchyOrder 
          });
        }
      }

      // Use the first role ID as entityId for the audit log (since we're updating multiple roles)
      // The after field contains all the hierarchy updates
      if (dto.roleIds.length > 0 && roles[0]) {
        await this.auditLogService.log({
          entityName: "Role",
          entityId: roles[0].id,
          action: AuditAction.Update,
          actorId: req.user.id,
          after: { hierarchyOrder: updates } as unknown as Record<string, unknown>
        });
      }

      return { success: true };
    } catch (error: any) {
      // If it's already a NestJS exception, re-throw it
      if (error instanceof BadRequestException || error instanceof NotFoundException) {
        throw error;
      }
      // Otherwise, wrap it in a BadRequestException
      throw new BadRequestException(
        error?.message || "Failed to update hierarchy. Please try again."
      );
    }
  }
}

