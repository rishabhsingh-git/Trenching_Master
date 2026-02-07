import { Body, Controller, Get, Post, Req } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { LoginDto } from "./auth.dto";
import { Public } from "../common/decorators/public.decorator";
import { RequestUser } from "../common/types/request-user";

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post("login")
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto.username, dto.password, dto.client);
  }

  @Get("me")
  async me(@Req() req: { user: RequestUser }) {
    return req.user;
  }
}

