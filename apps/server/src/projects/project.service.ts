import { Injectable, NotFoundException, ForbiddenException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Project } from "./project.entity";
import { CreateProjectDto, UpdateProjectDto } from "./project.dto";
import { ProjectStatus } from "./project-status.enum";
import { RequestUser } from "../common/types/request-user";
import { RoleName } from "../common/enums/role.enum";

@Injectable()
export class ProjectService {
  constructor(
    @InjectRepository(Project)
    private readonly projectRepository: Repository<Project>
  ) {}

  async create(dto: CreateProjectDto, user: RequestUser): Promise<Project> {
    // Generate project code based on project type
    const projectCode = this.generateProjectCode(dto.projectType);
    
    const project = this.projectRepository.create({
      ...dto,
      projectCode,
      status: ProjectStatus.Active, // Default status is active
      createdById: user.id,
      startDate: dto.startDate ? new Date(dto.startDate) : null,
      endDate: dto.endDate ? new Date(dto.endDate) : null
    });
    return this.projectRepository.save(project);
  }

  private generateProjectCode(projectType: string): string {
    // Get first 2 characters of project type (uppercase)
    const typePrefix = projectType.substring(0, 2).toUpperCase();
    
    // Generate 4 digit random number
    const randomNumber = Math.floor(1000 + Math.random() * 9000);
    
    return `${typePrefix}${randomNumber}`;
  }

  async findAll(): Promise<Project[]> {
    return this.projectRepository.find({
      relations: ["createdBy"],
      order: { createdAt: "DESC" }
    });
  }

  async findOne(id: string): Promise<Project> {
    const project = await this.projectRepository.findOne({
      where: { id },
      relations: ["createdBy"]
    });
    if (!project) {
      throw new NotFoundException("Project not found");
    }
    return project;
  }

  async update(id: string, dto: UpdateProjectDto, user: RequestUser): Promise<Project> {
    const project = await this.findOne(id);
    
    // Only SuperUser and ProjectHead can change status to completed, hold, or inactive
    if (dto.status && 
        (dto.status === ProjectStatus.Completed || 
         dto.status === ProjectStatus.Hold || 
         dto.status === ProjectStatus.Inactive)) {
      if (user.role !== RoleName.SuperUser && user.role !== RoleName.ProjectHead) {
        throw new ForbiddenException("Only SuperAdmin and ProjectHead can change status to Completed, Hold, or Inactive");
      }
    }
    
    // If status is being changed to completed and no endDate is provided, set it to today
    if (dto.status === ProjectStatus.Completed && !dto.endDate && project.status !== ProjectStatus.Completed) {
      dto.endDate = new Date().toISOString().split("T")[0];
    }
    
    Object.assign(project, {
      ...dto,
      startDate: dto.startDate ? new Date(dto.startDate) : project.startDate,
      endDate: dto.endDate ? new Date(dto.endDate) : project.endDate
    });
    return this.projectRepository.save(project);
  }

  async remove(id: string): Promise<void> {
    const project = await this.findOne(id);
    await this.projectRepository.softRemove(project);
  }
}

