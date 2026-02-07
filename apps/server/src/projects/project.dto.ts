import { IsEnum, IsOptional, IsString, IsDateString, Length } from "class-validator";
import { ProjectStatus } from "./project-status.enum";

export class CreateProjectDto {
  // projectCode is auto-generated, not required in DTO
  @IsString()
  @Length(1, 200)
  projectName!: string;

  @IsString()
  @Length(1, 100)
  projectType!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  ownerOrganization?: string;

  @IsDateString()
  @IsOptional()
  startDate?: string;

  @IsDateString()
  @IsOptional()
  endDate?: string;
}

export class UpdateProjectDto {
  @IsString()
  @Length(1, 50)
  @IsOptional()
  projectCode?: string;

  @IsString()
  @Length(1, 200)
  @IsOptional()
  projectName?: string;

  @IsString()
  @Length(1, 100)
  @IsOptional()
  projectType?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  ownerOrganization?: string;

  @IsDateString()
  @IsOptional()
  startDate?: string;

  @IsDateString()
  @IsOptional()
  endDate?: string;

  @IsEnum(ProjectStatus)
  @IsOptional()
  status?: ProjectStatus;
}
