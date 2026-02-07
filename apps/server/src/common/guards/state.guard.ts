import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { RoleName } from "../enums/role.enum";
import { RequestUser } from "../types/request-user";

@Injectable()
export class StateGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user as RequestUser | undefined;
    if (!user) {
      return false;
    }
    if (user.role === RoleName.SuperUser) {
      return true;
    }
    if (user.role === RoleName.ProjectHead || user.role === RoleName.ProjectManager) {
      return true;
    }
    const stateId =
      request.params?.stateId ??
      request.body?.stateId ??
      request.query?.stateId ??
      null;
    if (!stateId && user.stateId) {
      if (request.method === "GET") {
        request.query.stateId = user.stateId;
      } else if (request.body) {
        request.body.stateId = user.stateId;
      }
      return true;
    }
    return user.stateId === stateId;
  }
}

