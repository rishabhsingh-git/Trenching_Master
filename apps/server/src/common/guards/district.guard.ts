import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { RoleName } from "../enums/role.enum";
import { RequestUser } from "../types/request-user";

@Injectable()
export class DistrictGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user as RequestUser | undefined;
    if (!user) {
      return false;
    }
    if (user.role === RoleName.SuperUser) {
      return true;
    }
    const districtId =
      request.params?.districtId ??
      request.body?.districtId ??
      request.query?.districtId ??
      null;
    if (!districtId && user.districtId) {
      if (request.method === "GET") {
        request.query.districtId = user.districtId;
      } else if (request.body) {
        request.body.districtId = user.districtId;
      }
      return true;
    }
    if (user.role === RoleName.ProjectHead || user.role === RoleName.ProjectManager) {
      return true;
    }
    return user.districtId === districtId;
  }
}

