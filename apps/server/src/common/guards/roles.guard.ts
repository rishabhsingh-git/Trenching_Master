import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ROLES_KEY } from "../decorators/roles.decorator";
import { RoleName } from "../enums/role.enum";
import { RequestUser } from "../types/request-user";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const requiredRoles = this.reflector.getAllAndOverride<RoleName[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    
    // Log for assigned-to-me endpoints to debug
    const requestUrl = request.url || request.path || "";
    if (requestUrl.includes("assigned-to-me")) {
      console.log("[RolesGuard] Checking assigned-to-me endpoint:", {
        url: requestUrl,
        requiredRoles,
        hasRequiredRoles: !!requiredRoles && requiredRoles.length > 0
      });
    }
    
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }
    
    const user = request.user as RequestUser | undefined;
    if (!user) {
      console.log("[RolesGuard] No user found, denying access");
      return false;
    }
    
    // Normalize role names for comparison (case-insensitive)
    const userRoleUpper = String(user.role).toUpperCase();
    const superUserUpper = RoleName.SuperUser.toUpperCase();
    
    if (userRoleUpper === superUserUpper) {
      return true;
    }
    
    // Check if user role matches any required role (case-insensitive)
    const hasMatchingRole = requiredRoles.some(role => String(role).toUpperCase() === userRoleUpper);
    
    if (requestUrl.includes("assigned-to-me")) {
      console.log("[RolesGuard] Role check result:", {
        userRole: user.role,
        userRoleUpper,
        requiredRoles: requiredRoles.map(r => String(r).toUpperCase()),
        hasMatchingRole
      });
    }
    
    return hasMatchingRole;
  }
}

