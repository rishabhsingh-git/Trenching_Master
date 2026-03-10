/**
 * Role names enum for the application.
 * 
 * ⚠️ IMPORTANT: When adding a new role here, you MUST:
 * 1. Add a corresponding helper function in @/utils/roleUtils.ts
 *    (e.g., if you add "NewRole", add "isNewRole()" function)
 * 2. Export the new function from roleUtils.ts
 * 3. Update any relevant pages/components to use the new function
 * 
 * This ensures case-insensitive role comparisons work correctly throughout the app.
 */
export enum RoleName {
  SuperUser = "SUPER_USER",
  ProjectHead = "PROJECT_HEAD",
  ProjectManager = "PROJECT_MANAGER",
  DistrictManager = "DISTRICT_MANAGER",
  Supervisor = "SUPERVISOR"
}

