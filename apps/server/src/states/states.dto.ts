import { IsOptional, IsString, Length } from "class-validator";

export class CreateStateDto {
  @IsString()
  @Length(2, 100)
  name!: string;

  @IsString()
  @Length(2, 10)
  code!: string;
}

export class UpdateStateDto {
  @IsString()
  @Length(2, 100)
  @IsOptional()
  name?: string;

  @IsString()
  @Length(2, 10)
  @IsOptional()
  code?: string;
}

