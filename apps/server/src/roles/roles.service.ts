import { Injectable, ConflictException, NotFoundException, ForbiddenException, BadRequestException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Role } from "./role.entity";
import { CreateRoleDto, UpdateRoleDto } from "./roles.dto";
import { formatRoleName, validateRoleName } from "./role-name.util";
import { RoleName } from "../common/enums/role.enum";

const DEFAULT_ROLES: Array<{ name: string; description: string }> = [
  { name: RoleName.SuperUser, description: "System-level super admin with all access" },
  { name: RoleName.ProjectHead, description: "State-level admin" },
  { name: RoleName.ProjectManager, description: "State-level manager" },
  { name: RoleName.DistrictManager, description: "District-level manager" },
  { name: RoleName.Supervisor, description: "Mobile supervisor with limited edits" }
];

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role)
    private readonly rolesRepository: Repository<Role>
  ) {}

  async ensureDefaults(): Promise<void> {
    try {
      // Only get non-deleted roles
      const existing = await this.rolesRepository.find({
        where: { deletedAt: null }
      });
      const existingNames = new Set(existing.map((role) => role.name.toLowerCase()));
      
      const toCreate = DEFAULT_ROLES.filter((role) => {
        const formattedName = formatRoleName(role.name).toLowerCase();
        return !existingNames.has(formattedName);
      });
      
      if (toCreate.length === 0) {
        return;
      }
      
      // Create roles one by one to avoid duplicate key errors in case of race conditions
      for (const role of toCreate) {
        try {
          const formattedName = formatRoleName(role.name);
          
          // Double-check if role exists (case-insensitive) before creating
          const existingRole = await this.rolesRepository.findOne({
            where: { name: formattedName, deletedAt: null }
          });
          
          if (!existingRole) {
            await this.rolesRepository.save(
              this.rolesRepository.create({
                name: formattedName,
                description: role.description
              })
            );
          }
        } catch (error: any) {
          // If it's a duplicate key error, ignore it (role was created by another process)
          if (error?.code === "23505" || error?.message?.includes("duplicate key")) {
            console.log(`Role ${role.name} already exists, skipping...`);
            continue;
          }
          // Re-throw other errors
          throw error;
        }
      }
    } catch (error: any) {
      // Log error but don't fail module initialization
      console.error("Error ensuring default roles:", error?.message || error);
    }
  }

  async create(dto: CreateRoleDto): Promise<Role> {
    if (!validateRoleName(dto.name)) {
      throw new BadRequestException("Invalid role name. Role name cannot be empty.");
    }

    let formattedName: string;
    try {
      formattedName = formatRoleName(dto.name);
    } catch (error: any) {
      throw new BadRequestException(error?.message || "Invalid role name format.");
    }
    
    // Check if role with this name already exists
    const existing = await this.rolesRepository.findOne({
      where: { name: formattedName }
    });
    
    if (existing) {
      throw new ConflictException(`Role with name "${dto.name}" already exists`);
    }

    // Check if Project Head role already exists (case-insensitive)
    const isProjectHead = formattedName === "project_head" || formattedName === "projecthead";
    if (isProjectHead) {
      const existingProjectHead = await this.rolesRepository
        .createQueryBuilder("role")
        .where("LOWER(role.name) IN (:...names)", { names: ["project_head", "projecthead"] })
        .getOne();
      
      if (existingProjectHead) {
        throw new ConflictException("Project Head role already exists. Only one Project Head role is allowed.");
      }
    }

    const role = this.rolesRepository.create({
      name: formattedName,
      description: dto.description?.trim() || "",
      hierarchyOrder: dto.hierarchyOrder ?? null
    });

    return this.rolesRepository.save(role);
  }

  async findAll(): Promise<Role[]> {
    return this.rolesRepository.find({ 
      order: { hierarchyOrder: "ASC", name: "ASC" },
      where: { deletedAt: null }
    });
  }

  async findOne(id: string): Promise<Role> {
    const role = await this.rolesRepository.findOne({
      where: { id, deletedAt: null }
    });
    
    if (!role) {
      throw new NotFoundException(`Role with ID ${id} not found`);
    }
    
    return role;
  }

  async findByName(name: string): Promise<Role | null> {
    const formattedName = formatRoleName(name);
    return this.rolesRepository.findOne({
      where: { name: formattedName, deletedAt: null }
    });
  }

  async update(id: string, dto: UpdateRoleDto): Promise<Role> {
    const role = await this.findOne(id);

    // Prevent editing super_user role
    if (role.name.toLowerCase() === "super_user" || role.name.toLowerCase() === "superuser") {
      throw new ForbiddenException("Super User role cannot be edited");
    }

    if (!validateRoleName(dto.name)) {
      throw new BadRequestException("Invalid role name. Role name cannot be empty.");
    }

    const formattedName = formatRoleName(dto.name);
    
    // Check if another role with this name already exists
    if (formattedName !== role.name) {
      const existing = await this.rolesRepository.findOne({
        where: { name: formattedName }
      });
      
      if (existing && existing.id !== id) {
        throw new ConflictException(`Role with name "${dto.name}" already exists`);
      }
    }

    role.name = formattedName;
    role.description = dto.description?.trim() || "";
    if (dto.hierarchyOrder !== undefined) {
      role.hierarchyOrder = dto.hierarchyOrder;
    }

    return this.rolesRepository.save(role);
  }

  async remove(id: string): Promise<void> {
    const role = await this.findOne(id);
    
    // Prevent deleting super_user role
    if (role.name.toLowerCase() === "super_user" || role.name.toLowerCase() === "superuser") {
      throw new ForbiddenException("Super User role cannot be deleted");
    }
    
    // Check if any active and approved users are using this role
    // Only prevent deletion if there are active, approved users with this role
    const activeUsersWithRole = await this.rolesRepository.manager.query(
      `SELECT COUNT(*) as count FROM users WHERE "roleId" = $1 AND "isActive" = true AND "isApproved" = true AND "deletedAt" IS NULL`,
      [id]
    );
    
    if (parseInt(activeUsersWithRole[0].count) > 0) {
      throw new ConflictException(
        `Cannot delete role that is assigned to ${activeUsersWithRole[0].count} active user(s). Please reassign or deactivate those users first.`
      );
    }

    // Also check for any users (even inactive) to warn, but allow deletion
    const allUsersWithRole = await this.rolesRepository.manager.query(
      `SELECT COUNT(*) as count FROM users WHERE "roleId" = $1 AND "deletedAt" IS NULL`,
      [id]
    );
    
    if (parseInt(allUsersWithRole[0].count) > 0) {
      // There are inactive/unapproved users with this role, but we'll allow deletion
      // The role will be soft-deleted, and those users will need to be reassigned
      console.warn(`Deleting role ${role.name} that is assigned to ${allUsersWithRole[0].count} inactive/unapproved user(s)`);
    }

    await this.rolesRepository.softRemove(role);
  }
}

