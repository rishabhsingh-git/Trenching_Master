import { IsOptional, IsString, MinLength } from "class-validator";

export class CreateRoleDto {
  @IsString()
  @MinLength(1, { message: "Role name cannot be empty" })
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;
}

export class UpdateRoleDto {
  @IsString()
  @MinLength(1, { message: "Role name cannot be empty" })
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;
}

export class RoleResponseDto {
  id!: string;
  name!: string;
  description!: string;
  createdAt!: Date;
  updatedAt!: Date;
}

