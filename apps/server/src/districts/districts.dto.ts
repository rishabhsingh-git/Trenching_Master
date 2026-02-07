import { IsOptional, IsString, IsUUID, Length } from "class-validator";

export class CreateDistrictDto {
  @IsUUID()
  stateId!: string;

  @IsString()
  @Length(2, 100)
  name!: string;

  @IsString()
  @Length(2, 20)
  @IsOptional()
  code?: string;
}

export class UpdateDistrictDto {
  @IsString()
  @Length(2, 100)
  @IsOptional()
  name?: string;

  @IsString()
  @Length(2, 20)
  @IsOptional()
  code?: string;
}

