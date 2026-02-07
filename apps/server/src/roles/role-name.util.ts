/**
 * Formats a role name by:
 * - Trimming whitespaces
 * - Converting to lowercase
 * - Replacing spaces with underscores
 * 
 * Examples:
 * - "Vice President" -> "vice_president"
 * - "  Project Manager  " -> "project_manager"
 * - "Super Admin" -> "super_admin"
 */
export function formatRoleName(name: string): string {
  if (!name) {
    throw new Error("Role name cannot be empty");
  }
  
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
}

/**
 * Validates that a role name is valid (not empty after formatting)
 */
export function validateRoleName(name: string): boolean {
  try {
    const formatted = formatRoleName(name);
    return formatted.length > 0;
  } catch {
    return false;
  }
}

