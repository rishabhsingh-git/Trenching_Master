import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID, Length, MinLength, Matches } from "class-validator";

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
  @IsOptional()
  email?: string;

  @IsString()
  @IsNotEmpty({ message: "Phone number is required" })
  @Length(10, 10, { message: "Phone number must be exactly 10 digits" })
  @Matches(/^\d{10}$/, { message: "Phone number must contain only digits" })
  phone!: string;

  @IsString()
  @IsNotEmpty({ message: "Phone verification token is required" })
  phoneVerificationToken!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsUUID()
  roleId!: string; // Changed from role enum to roleId UUID

  @IsUUID()
  @IsOptional()
  projectId?: string;

  @IsUUID()
  @IsOptional()
  stateId?: string;

  @IsUUID()
  @IsOptional()
  districtId?: string;

  // District Manager assignments
  // Accept as strings (validated as UUIDs later when creating assignments)
  @IsString({ each: true })
  @IsOptional()
  districtAssignments?: string[];

  @IsString({ each: true })
  @IsOptional()
  blockAssignments?: string[];

  @IsString({ each: true })
  @IsOptional()
  panchayatAssignments?: string[];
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

