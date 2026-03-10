import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { RoleName } from "../enums/role.enum";
import { RequestUser } from "../types/request-user";

@Injectable()
export class DistrictGuard implements CanActivate {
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
    
    // Only log for non-GET requests to reduce noise
    if (request.method !== "GET") {
    console.log("[DistrictGuard] Checking access:", {
      userId: user.id,
      userRole: user.role,
      method: request.method,
        url: request.url
    });
    }
    
    if (isSuperUser) {
      return true;
    }
    
    // ProjectHead and ProjectManager can access any district
    if (isProjectHead || isProjectManager) {
      return true;
    }
    
    // For Supervisors accessing "assigned-to-me" endpoints, allow without districtId check
    // These endpoints are specifically for getting records assigned to the supervisor
    // Check this EARLY before any districtId validation
    const requestUrl = request.url || request.path || "";
    const requestOriginalUrl = request.originalUrl || "";
    const allUrls = [requestUrl, requestOriginalUrl, request.path || ""].filter(Boolean);
    
    if (isSupervisor && request.method === "GET") {
      const hasAssignedToMe = allUrls.some(url => url.includes("assigned-to-me"));
      if (hasAssignedToMe) {
        console.log("[DistrictGuard] ✅ Supervisor accessing assigned-to-me endpoint, allowing");
        return true;
      }
    }
    
    const districtId =
      request.params?.districtId ??
      request.body?.districtId ??
      request.query?.districtId ??
      null;
    
    // For Supervisors creating surveys (POST), allow if districtId is not set in user record
    // They can only create surveys for assigned master records anyway (validated in service layer)
    if (isSupervisor && request.method === "POST") {
      console.log("[DistrictGuard] Supervisor POST request detected, user.districtId:", user.districtId);
      if (!user.districtId) {
        // Supervisor without districtId can create surveys (assignment checked in service)
        console.log("[DistrictGuard] Allowing Supervisor without districtId to create survey");
        return true;
      }
      // Supervisor with districtId set must match
      if (user.districtId !== districtId) {
        throw new ForbiddenException(
          `Access denied: Your district (${user.districtId}) does not match the requested district (${districtId || "not provided"})`
        );
      }
      console.log("[DistrictGuard] Supervisor districtId matches, allowing");
      return true;
    }
    
    // For Supervisors viewing their own surveys (GET with createdById), allow without districtId check
    const createdById = request.query?.createdById;
    if (isSupervisor && request.method === "GET" && createdById === user.id) {
      // Supervisor viewing their own surveys - allow regardless of districtId
      console.log("[DistrictGuard] Supervisor viewing own surveys, allowing");
      return true;
    }
    
    // For Supervisors without districtId making GET requests (viewing their own surveys), allow
    if (isSupervisor && request.method === "GET" && !user.districtId && !districtId) {
      console.log("[DistrictGuard] Supervisor GET request without districtId, allowing");
      return true;
    }
    
    // Auto-populate districtId from user if not provided (for GET requests)
    if (!districtId && user.districtId) {
      if (request.method === "GET") {
        request.query.districtId = user.districtId;
      } else if (request.body) {
        // Don't add districtId to PATCH request bodies for survey updates
        // These endpoints don't allow districtId in the update DTO
        const isSurveyUpdate = request.method === "PATCH" && 
          (request.url?.includes("/surveys/panchayat-pop/") || 
           request.url?.includes("/surveys/right-of-way/"));
        if (!isSurveyUpdate) {
        request.body.districtId = user.districtId;
        }
      }
      return true;
    }
    
    // For other roles (like DistrictManager), check district match
    if (user.districtId !== districtId) {
      throw new ForbiddenException(
        `Access denied: Your district (${user.districtId || "not set"}) does not match the requested district (${districtId || "not provided"})`
      );
    }
    return true;
  }
}

