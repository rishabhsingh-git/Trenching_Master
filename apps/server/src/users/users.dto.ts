import { IsBoolean, IsEmail, IsOptional, IsString, IsUUID, Length, MinLength } from "class-validator";

export class CreateUserDto {
  @IsString()
  @Length(3, 50)
  username!: string;

  @IsString()
  @Length(1, 100)
  firstName!: string;

  @IsString()
  @Length(1, 100)
  lastName!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsUUID()
  roleId!: string; // Changed from role enum to roleId UUID

  @IsUUID()
  @IsOptional()
  stateId?: string;

  @IsUUID()
  @IsOptional()
  districtId?: string;
}

export class UpdateUserDto {
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsString()
  @Length(1, 100)
  @IsOptional()
  firstName?: string;

  @IsString()
  @Length(1, 100)
  @IsOptional()
  lastName?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  phone?: string | null;

  @IsUUID()
  @IsOptional()
  stateId?: string | null;

  @IsUUID()
  @IsOptional()
  districtId?: string | null;
}

