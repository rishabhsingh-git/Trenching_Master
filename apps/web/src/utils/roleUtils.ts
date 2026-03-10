import { RoleName } from "@/types/roles";

/**
 * ⚠️ IMPORTANT: When adding a new role to RoleName enum, you MUST add a corresponding
 * helper function below (e.g., isNewRoleName). This ensures case-insensitive role
 * comparisons work correctly throughout the application.
 * 
 * Steps to add a new role:
 * 1. Add the role to RoleName enum in @/types/roles.ts
 * 2. Add a helper function here (e.g., export function isNewRoleName(...))
 * 3. Export the new function from this file
 * 4. Update any relevant pages/components to use the new function
 */

/**
 * Normalizes a role string to uppercase for consistent comparison
 * Handles both string roles and RoleName enum values
 */
export function normalizeRole(role: string | undefined | null): string | null {
  if (!role) return null;
  return role.toUpperCase();
}

/**
 * Checks if a user role matches a specific RoleName enum value
 * Handles case-insensitive comparison to avoid issues with backend returning lowercase roles
 * 
 * @param userRole - The user's role (can be lowercase, uppercase, or mixed case)
 * @param targetRole - The RoleName enum value to compare against
 * @returns true if roles match (case-insensitive), false otherwise
 * 
 * @example
 * ```typescript
 * isUserRole(user?.role, RoleName.Supervisor) // Returns true for 'supervisor', 'SUPERVISOR', 'Supervisor', etc.
 * ```
 */
export function isUserRole(
  userRole: string | undefined | null,
  targetRole: RoleName
): boolean {
  if (!userRole) return false;
  
  const normalizedUserRole = normalizeRole(userRole);
  const normalizedTargetRole = normalizeRole(targetRole);
  
  return normalizedUserRole === normalizedTargetRole;
}

// ============================================================================
// Role-specific helper functions
// ============================================================================
// ⚠️ REMINDER: When adding a new role to RoleName enum, add a helper function here
// ============================================================================

/**
 * Checks if a user has supervisor role
 */
export function isSupervisor(userRole: string | undefined | null): boolean {
  return isUserRole(userRole, RoleName.Supervisor);
}

/**
 * Checks if a user has super user role
 */
export function isSuperUser(userRole: string | undefined | null): boolean {
  return isUserRole(userRole, RoleName.SuperUser);
}

/**
 * Checks if a user has project head role
 */
export function isProjectHead(userRole: string | undefined | null): boolean {
  return isUserRole(userRole, RoleName.ProjectHead);
}

/**
 * Checks if a user has project manager role
 */
export function isProjectManager(userRole: string | undefined | null): boolean {
  return isUserRole(userRole, RoleName.ProjectManager);
}

/**
 * Checks if a user has district manager role
 */
export function isDistrictManager(userRole: string | undefined | null): boolean {
  return isUserRole(userRole, RoleName.DistrictManager);
}

// ============================================================================
// TODO: Add new role helper functions here when new roles are added to RoleName enum
// ============================================================================

