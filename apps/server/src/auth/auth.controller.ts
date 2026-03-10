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
    console.log("[AuthController] /auth/me called, returning user:", {
      id: req.user.id,
      username: req.user.username,
      role: req.user.role,
      firstName: req.user.firstName,
      lastName: req.user.lastName,
      phone: req.user.phone,
      phoneType: typeof req.user.phone,
      phoneValue: req.user.phone,
      allKeys: Object.keys(req.user)
    });
    return req.user;
  }
}

