import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { ILike, Repository } from "typeorm";
import * as bcrypt from "bcryptjs";
import { User } from "./user.entity";
import { CreateUserDto, UpdateUserDto } from "./users.dto";
import { RolesService } from "../roles/roles.service";
import { RoleName } from "../common/enums/role.enum";
import { RequestUser } from "../common/types/request-user";
import { DistrictsService } from "../districts/districts.service";

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly rolesService: RolesService,
    private readonly districtsService: DistrictsService
  ) {}

  async create(dto: CreateUserDto): Promise<User> {
    const existing = await this.usersRepository.findOne({ where: { username: dto.username } });
    if (existing) {
      throw new BadRequestException("Username already exists");
    }
    
    // Verify role exists
    const role = await this.rolesService.findOne(dto.roleId);
    if (!role) {
      throw new BadRequestException("Role not found");
    }
    
    if (dto.districtId) {
      const district = await this.districtsService.findOne(dto.districtId);
      if (dto.stateId && dto.stateId !== district.stateId) {
        throw new BadRequestException("District does not belong to selected state");
      }
      dto.stateId = dto.stateId ?? district.stateId;
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = this.usersRepository.create({
      username: dto.username,
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      phone: dto.phone ?? null,
      passwordHash,
      roleId: dto.roleId,
      stateId: dto.stateId ?? null,
      districtId: dto.districtId ?? null
    });
    return this.usersRepository.save(user);
  }

  async findAll(): Promise<User[]> {
    return this.usersRepository.find({ order: { createdAt: "DESC" } });
  }

  async findAllForActor(actor: RequestUser): Promise<User[]> {
    const query = this.usersRepository
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .leftJoinAndSelect("user.state", "state")
      .leftJoinAndSelect("user.district", "district")
      .orderBy("user.createdAt", "DESC");

    if (actor.role !== RoleName.SuperUser) {
      query.andWhere("role.name != :superRole", { superRole: RoleName.SuperUser });
      if (actor.stateId) {
        query.andWhere("user.stateId = :stateId", { stateId: actor.stateId });
      }
      if (actor.role === RoleName.DistrictManager || actor.role === RoleName.Supervisor) {
        if (actor.districtId) {
          query.andWhere("user.districtId = :districtId", { districtId: actor.districtId });
        }
      }
    }
    query.andWhere("user.id != :actorId", { actorId: actor.id });

    return query.getMany();
  }

  async findById(id: string): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException("User not found");
    }
    return user;
  }

  async findByUsername(username: string): Promise<User | null> {
    const normalized = username.trim();
    return this.usersRepository.findOne({
      where: { username: ILike(normalized) }
    });
  }

  async update(id: string, dto: UpdateUserDto): Promise<User> {
    const user = await this.findById(id);
    Object.assign(user, dto);
    return this.usersRepository.save(user);
  }

  async remove(id: string): Promise<void> {
    const user = await this.findById(id);
    if (user.role.name === RoleName.ProjectHead) {
      throw new BadRequestException("Project Head cannot be deleted");
    }
    await this.usersRepository.softRemove(user);
  }
}

