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
      districtId: user.districtId ?? null,
      // Include basic profile fields so frontend can show proper contact information
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone
    };
  }

  async validateUser(username: string, password: string): Promise<User> {
    const user = await this.usersService.findByUsername(username);
    if (!user) {
      throw new UnauthorizedException("Invalid credentials");
    }
    
    // SuperUser/SuperAdmin can always login (bypass approval check)
    const isSuperUser = user.role.name === RoleName.SuperUser;
    
    // For non-SuperUser: User must be active AND approved to login
    if (!isSuperUser && (!user.isActive || !user.isApproved)) {
      throw new UnauthorizedException("Your account is pending approval. Please wait for approval before logging in.");
    }
    
    // SuperUser must still be active
    if (isSuperUser && !user.isActive) {
      throw new UnauthorizedException("Your account is inactive. Please contact an administrator.");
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
    
    console.log("[AuthService] Login - User entity data:", {
      id: user.id,
      username: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      phoneType: typeof user.phone,
      phoneValue: user.phone
    });
    
    console.log("[AuthService] Login - Payload being created:", {
      ...payload,
      phoneValue: payload.phone,
      phoneType: typeof payload.phone
    });
    
    const token = await this.jwtService.signAsync(payload);
    const response = {
      accessToken: token,
      user: payload
    };
    
    console.log("[AuthService] Login - Response user object:", {
      ...response.user,
      phoneValue: response.user.phone,
      phoneType: typeof response.user.phone
    });
    
    return response;
  }
}

