import { Injectable, ConflictException, NotFoundException } from "@nestjs/common";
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
    const existing = await this.rolesRepository.find();
    const existingNames = new Set(existing.map((role) => role.name));
    const toCreate = DEFAULT_ROLES.filter((role) => {
      const formattedName = formatRoleName(role.name);
      return !existingNames.has(formattedName);
    });
    
    if (toCreate.length === 0) {
      return;
    }
    
    const rolesToCreate = toCreate.map((role) => 
      this.rolesRepository.create({
        name: formatRoleName(role.name), // Format to lowercase with underscores
        description: role.description
      })
    );
    
    await this.rolesRepository.save(rolesToCreate);
  }

  async create(dto: CreateRoleDto): Promise<Role> {
    if (!validateRoleName(dto.name)) {
      throw new Error("Invalid role name");
    }

    const formattedName = formatRoleName(dto.name);
    
    // Check if role with this name already exists
    const existing = await this.rolesRepository.findOne({
      where: { name: formattedName }
    });
    
    if (existing) {
      throw new ConflictException(`Role with name "${dto.name}" already exists`);
    }

    const role = this.rolesRepository.create({
      name: formattedName,
      description: dto.description?.trim() || ""
    });

    return this.rolesRepository.save(role);
  }

  async findAll(): Promise<Role[]> {
    return this.rolesRepository.find({ 
      order: { name: "ASC" },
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

    if (!validateRoleName(dto.name)) {
      throw new Error("Invalid role name");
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

    return this.rolesRepository.save(role);
  }

  async remove(id: string): Promise<void> {
    const role = await this.findOne(id);
    
    // Check if any users are using this role
    const usersWithRole = await this.rolesRepository.manager.query(
      `SELECT COUNT(*) as count FROM users WHERE "roleId" = $1 AND "deletedAt" IS NULL`,
      [id]
    );
    
    if (parseInt(usersWithRole[0].count) > 0) {
      throw new ConflictException("Cannot delete role that is assigned to users");
    }

    await this.rolesRepository.softRemove(role);
  }
}

