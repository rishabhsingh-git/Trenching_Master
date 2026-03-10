# Role Utilities - Developer Guide

## Overview

The `roleUtils.ts` file provides case-insensitive role comparison functions for the application. This ensures that role checks work correctly regardless of whether the backend returns roles in lowercase, uppercase, or mixed case.

## Adding a New Role

When adding a new role to the `RoleName` enum, you **MUST** follow these steps:

### Step 1: Add Role to Enum
Add the new role to `apps/web/src/types/roles.ts`:

```typescript
export enum RoleName {
  // ... existing roles ...
  NewRole = "NEW_ROLE"  // Add your new role here
}
```

### Step 2: Add Helper Function
Add a corresponding helper function in `apps/web/src/utils/roleUtils.ts`:

```typescript
/**
 * Checks if a user has new role
 */
export function isNewRole(userRole: string | undefined | null): boolean {
  return isUserRole(userRole, RoleName.NewRole);
}
```

### Step 3: Export the Function
Make sure the function is exported (it should be automatically if you add it to the file).

### Step 4: Use in Components
Update any components that need to check for this role:

```typescript
import { isNewRole } from "@/utils/roleUtils";

// Instead of:
if (user?.role === RoleName.NewRole) { ... }

// Use:
if (isNewRole(user?.role)) { ... }
```

## Why This Matters

The backend may return roles in different cases (e.g., `'supervisor'`, `'SUPERVISOR'`, `'Supervisor'`), but the `RoleName` enum uses uppercase values (e.g., `'SUPERVISOR'`). The utility functions handle this case-insensitive comparison automatically.

## Current Roles

- ✅ `Supervisor` → `isSupervisor()`
- ✅ `SuperUser` → `isSuperUser()`
- ✅ `ProjectHead` → `isProjectHead()`
- ✅ `ProjectManager` → `isProjectManager()`
- ✅ `DistrictManager` → `isDistrictManager()`

## Checklist for New Roles

- [ ] Role added to `RoleName` enum
- [ ] Helper function added to `roleUtils.ts`
- [ ] Helper function exported
- [ ] Components updated to use the new helper function
- [ ] All role checks use utility functions (not direct enum comparisons)

