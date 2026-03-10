import { IsOptional, IsString, MinLength, IsArray, IsUUID, ArrayMinSize } from "class-validator";

export class CreateRoleDto {
  @IsString()
  @MinLength(1, { message: "Role name cannot be empty" })
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsOptional()
  hierarchyOrder?: number | null;
}

export class UpdateRoleDto {
  @IsString()
  @MinLength(1, { message: "Role name cannot be empty" })
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsOptional()
  hierarchyOrder?: number | null;
}

export class UpdateHierarchyDto {
  @IsArray({ message: "roleIds must be an array" })
  @ArrayMinSize(1, { message: "At least one role ID is required" })
  @IsUUID(4, { each: true, message: "Each role ID must be a valid UUID" })
  roleIds!: string[];
}

export class RoleResponseDto {
  id!: string;
  name!: string;
  description!: string;
  createdAt!: Date;
  updatedAt!: Date;
}

