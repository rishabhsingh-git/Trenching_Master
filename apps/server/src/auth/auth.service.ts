import { ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { UsersService } from "../users/users.service";
import { User } from "../users/user.entity";
import { RoleName } from "../common/enums/role.enum";

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService
  ) {}

  private toPayload(user: User) {
    return {
      sub: user.id,
      id: user.id,
      username: user.username,
      role: user.role.name,
      stateId: user.stateId ?? null,
      districtId: user.districtId ?? null
    };
  }

  async validateUser(username: string, password: string): Promise<User> {
    const user = await this.usersService.findByUsername(username);
    if (!user || !user.isActive) {
      throw new UnauthorizedException("Invalid credentials");
    }
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException("Invalid credentials");
    }
    return user;
  }

  async login(username: string, password: string, client?: string) {
    const user = await this.validateUser(username, password);
    if (user.role.name === RoleName.Supervisor && client !== "mobile") {
      throw new ForbiddenException("Supervisors can sign in via mobile only");
    }
    const payload = this.toPayload(user);
    return {
      accessToken: await this.jwtService.signAsync(payload),
      user: payload
    };
  }
}

