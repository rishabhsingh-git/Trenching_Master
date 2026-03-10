import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { RoleName } from "../enums/role.enum";
import { RequestUser } from "../types/request-user";

@Injectable()
export class StateGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user as RequestUser | undefined;
    if (!user) {
      throw new ForbiddenException("User not authenticated");
    }
    
    // Normalize role for comparison (handle both enum and string)
    const userRole = String(user.role || "").toUpperCase();
    const isSuperUser = userRole === RoleName.SuperUser.toUpperCase();
    const isProjectHead = userRole === RoleName.ProjectHead.toUpperCase();
    const isProjectManager = userRole === RoleName.ProjectManager.toUpperCase();
    const isSupervisor = userRole === RoleName.Supervisor.toUpperCase();
    
    if (isSuperUser) {
      return true;
    }
    if (isProjectHead || isProjectManager) {
      return true;
    }
    
    // For Supervisors accessing "assigned-to-me" endpoints, allow without stateId check
    // These endpoints are specifically for getting records assigned to the supervisor
    // Check this EARLY before any stateId validation
    const requestUrl = request.url || request.path || "";
    const requestOriginalUrl = request.originalUrl || "";
    const allUrls = [requestUrl, requestOriginalUrl, request.path || ""].filter(Boolean);
    console.log("[StateGuard] Checking supervisor access:", {
      userRole: user.role,
      isSupervisor,
      method: request.method,
      url: requestUrl,
      path: request.path,
      originalUrl: requestOriginalUrl,
      allUrls
    });
    
    if (isSupervisor && request.method === "GET") {
      const hasAssignedToMe = allUrls.some(url => url.includes("assigned-to-me"));
      if (hasAssignedToMe) {
        console.log("[StateGuard] ✅ Supervisor accessing assigned-to-me endpoint, allowing");
        return true;
      }
    }
    
    const stateId =
      request.params?.stateId ??
      request.body?.stateId ??
      request.query?.stateId ??
      null;
    
    // Auto-populate stateId from user if not provided
    if (!stateId && user.stateId) {
      if (request.method === "GET") {
        request.query.stateId = user.stateId;
      } else if (request.body) {
        // Don't add stateId to PATCH request bodies for survey updates
        // These endpoints don't allow stateId in the update DTO
        const isSurveyUpdate = request.method === "PATCH" && 
          (request.url?.includes("/surveys/panchayat-pop/") || 
           request.url?.includes("/surveys/right-of-way/"));
        if (!isSurveyUpdate) {
        request.body.stateId = user.stateId;
        }
      }
      return true;
    }
    
    // For Supervisors creating surveys (POST), allow if stateId is not set in user record
    // They can only create surveys for assigned master records anyway
    if (isSupervisor && request.method === "POST" && !user.stateId) {
      return true;
    }
    
    // For Supervisors viewing their own surveys (GET with createdById), allow without stateId check
    const createdById = request.query?.createdById;
    if (isSupervisor && request.method === "GET" && createdById === user.id) {
      // Supervisor viewing their own surveys - allow regardless of stateId
      return true;
    }
    
    // For Supervisors with stateId set, check if it matches
    if (isSupervisor && user.stateId) {
      if (user.stateId !== stateId) {
        throw new ForbiddenException(
          `Access denied: Your state (${user.stateId}) does not match the requested state (${stateId || "not provided"})`
        );
      }
      return true;
    }
    
    // For Supervisors without stateId making GET requests (viewing their own surveys), allow
    if (isSupervisor && request.method === "GET" && !user.stateId && !stateId) {
      return true;
    }
    
    // For other roles, check state match
    if (user.stateId !== stateId) {
      throw new ForbiddenException(
        `Access denied: Your state (${user.stateId || "not set"}) does not match the requested state (${stateId || "not provided"})`
      );
    }
    return true;
  }
}

