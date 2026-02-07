import { IsOptional, IsString, Length, MinLength } from "class-validator";

export class LoginDto {
  @IsString()
  @Length(3, 50)
  username!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsString()
  @IsOptional()
  client?: string;
}

