import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Seo } from "@/components/seo/Seo";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { ConfirmModal } from "@/components/ui/Modal";
import { DraggableList } from "@/components/ui/DraggableList";
import { useAuth } from "@/hooks/useAuth";
import { RoleName } from "@/types/roles";
import { isSuperUser } from "@/utils/roleUtils";
import { listRoles, createRole, updateRole, deleteRole, updateRoleHierarchy, type Role, type CreateRoleDto, type UpdateRoleDto } from "@/api/roles";

const formatRoleNameForDisplay = (name: string): string => {
  return name
    .split("_")
    .map(word => {
      if (!word) return "";
      // First letter uppercase, rest lowercase
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
};

export default function RolesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; roleId: string }>({ isOpen: false, roleId: "" });
  const [showHierarchy, setShowHierarchy] = useState(false);
  const [hierarchyOrder, setHierarchyOrder] = useState<string[]>([]);
  
  // Check if user is SuperAdmin (case-insensitive comparison)
  const canManageRoles = isSuperUser(user?.role);
  
  const [formData, setFormData] = useState<Partial<CreateRoleDto>>({
    name: "",
    description: ""
  });

  const rolesQuery = useQuery({
    queryKey: ["roles"],
    queryFn: listRoles,
    retry: 1,
    onError: (error) => {
      console.error("Error loading roles:", error);
    }
  });

  // Filter out super_user role from the list - super admin shouldn't see it
  const filteredRoles = rolesQuery.data?.filter(role => 
    role.name.toLowerCase() !== "super_user" && role.name.toLowerCase() !== "superuser"
  ) || [];

  // Roles sorted by hierarchy order for hierarchy management
  // Include all roles except SuperUser, sorted by hierarchyOrder (nulls go to end)
  const rolesForHierarchy = filteredRoles
    .filter(role => role.name.toLowerCase() !== "super_user" && role.name.toLowerCase() !== "superuser")
    .sort((a, b) => {
      // Roles with hierarchyOrder come first, sorted by order
      if (a.hierarchyOrder !== null && b.hierarchyOrder !== null) {
        return a.hierarchyOrder - b.hierarchyOrder;
      }
      if (a.hierarchyOrder !== null) return -1; // a has order, b doesn't - a comes first
      if (b.hierarchyOrder !== null) return 1; // b has order, a doesn't - b comes first
      // Both null - maintain original order
      return 0;
    });

  // Initialize hierarchy order when roles are loaded or when roles change
  useEffect(() => {
    if (rolesForHierarchy.length > 0) {
      // If hierarchyOrder is empty or doesn't match current roles, update it
      const currentRoleIds = rolesForHierarchy.map(r => r.id);
      if (hierarchyOrder.length === 0 || 
          hierarchyOrder.length !== currentRoleIds.length ||
          !currentRoleIds.every(id => hierarchyOrder.includes(id))) {
        setHierarchyOrder(currentRoleIds);
      }
    }
  }, [rolesQuery.data, rolesForHierarchy.length]);

  const createMutation = useMutation({
    mutationFn: (dto: CreateRoleDto) => createRole(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      setToast({ message: "Role created successfully!", tone: "success" });
      resetForm();
      setShowForm(false);
    },
    onError: (error: any) => {
      console.error("Create role error:", error);
      const errorMessage = error?.response?.data?.message || 
                          error?.response?.data?.error || 
                          error?.message || 
                          "Failed to create role. Please try again.";
      setToast({ 
        message: errorMessage, 
        tone: "error" 
      });
    }
  });

  const hierarchyMutation = useMutation({
    mutationFn: (roleIds: string[]) => updateRoleHierarchy(roleIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      setToast({ message: "Role hierarchy updated successfully!", tone: "success" });
    },
    onError: (error: any) => {
      console.error("Hierarchy update error:", error);
      const errorMessage = error?.response?.data?.message || 
                          error?.response?.data?.error || 
                          error?.message || 
                          "Failed to update hierarchy. Please try again.";
      setToast({ 
        message: errorMessage, 
        tone: "error" 
      });
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateRoleDto }) => updateRole(id, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      setToast({ message: "Role updated successfully!", tone: "success" });
      resetForm();
      setShowForm(false);
      setEditingRole(null);
    },
    onError: (error: any) => {
      setToast({ 
        message: error?.response?.data?.message || "Failed to update role. Please try again.", 
        tone: "error" 
      });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteRole(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      setToast({ message: "Role deleted successfully!", tone: "success" });
    },
    onError: (error: any) => {
      setToast({ 
        message: error?.response?.data?.message || "Failed to delete role. Please try again.", 
        tone: "error" 
      });
    }
  });

  const resetForm = () => {
    setFormData({
      name: "",
      description: ""
    });
  };

  const handleEdit = (role: Role) => {
    // Prevent editing super_user role
    if (role.name.toLowerCase() === "super_user" || role.name.toLowerCase() === "superuser") {
      setToast({ message: "Super User role cannot be edited.", tone: "error" });
      return;
    }
    setEditingRole(role);
    setFormData({
      name: formatRoleNameForDisplay(role.name), // Show formatted name for editing
      description: role.description || ""
    });
    setShowForm(true);
  };

  const handleDelete = (id: string) => {
    // Find the role to check if it's super_user
    const role = rolesQuery.data?.find(r => r.id === id);
    if (role && (role.name.toLowerCase() === "super_user" || role.name.toLowerCase() === "superuser")) {
      setToast({ message: "Super User role cannot be deleted.", tone: "error" });
      return;
    }
    setDeleteModal({ isOpen: true, roleId: id });
  };

  const handleSubmit = () => {
    if (!formData.name || !formData.name.trim()) {
      setToast({ message: "Please enter a role name.", tone: "error" });
      return;
    }

    // Check if role already exists when creating
    if (!editingRole) {
      const roleNameLower = formData.name.trim().toLowerCase();
      // Normalize the role name (spaces to underscores, lowercase)
      const normalizedName = roleNameLower.replace(/\s+/g, "_");
      
      // Check if any role with the same normalized name already exists
      const existingRole = rolesQuery.data?.find(role => {
        const roleName = role.name.toLowerCase();
        return roleName === normalizedName || 
               roleName === roleNameLower ||
               roleName.replace(/_/g, " ") === roleNameLower ||
               roleName.replace(/\s+/g, "_") === normalizedName;
      });
      
      if (existingRole) {
        setToast({ 
          message: "Role already exists. Please choose a different role name.", 
          tone: "error" 
        });
        return;
      }
    }

    if (editingRole) {
      updateMutation.mutate({
        id: editingRole.id,
        dto: {
          name: formData.name.trim(),
          description: formData.description?.trim() || ""
        }
      });
    } else {
      createMutation.mutate({
        name: formData.name.trim(),
        description: formData.description?.trim() || ""
      });
    }
  };

  if (!canManageRoles) {
    return (
      <div className="space-y-6">
        <Seo title="Roles" description="Manage system roles." />
        <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            You do not have permission to manage roles. Only SuperAdmin can manage roles.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Seo title="Roles" description="Manage system roles." />
      
      {toast && (
        <Toast
          message={toast.message}
          tone={toast.tone}
          onClose={() => setToast(null)}
        />
      )}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Roles Management</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Create and manage user roles. Role names will be automatically formatted (spaces become underscores, lowercase).
          </p>
        </div>
        <Button onClick={() => {
          setShowForm(true);
          setEditingRole(null);
          resetForm();
        }}>
          {showForm ? "Close" : "Create Role"}
        </Button>
      </div>

      {showForm && (
        <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold">
              {editingRole ? "Edit Role" : "Create New Role"}
            </h2>
            <Button variant="ghost" onClick={() => {
              setShowForm(false);
              setEditingRole(null);
              resetForm();
            }}>
              Close
            </Button>
          </div>

          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <TextInput
                label="Role Name *"
                value={formData.name || ""}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder="e.g., Vice President, Project Manager"
                required
              />
              <TextInput
                label="Description"
                value={formData.description || ""}
                onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                placeholder="Optional description"
              />
            </div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              <p>Note: Role names will be automatically formatted:</p>
              <ul className="list-disc list-inside mt-1">
                <li>Whitespaces will be trimmed</li>
                <li>Spaces will be replaced with underscores</li>
                <li>Text will be converted to lowercase</li>
                <li>Example: "Vice President" → "vice_president"</li>
              </ul>
            </div>
            <div className="flex justify-end gap-3 pt-4 border-t border-black/10 dark:border-white/10">
              <Button variant="ghost" onClick={() => {
                setShowForm(false);
                setEditingRole(null);
                resetForm();
              }}>
                Cancel
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {editingRole ? "Update Role" : "Create Role"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
        <h2 className="text-lg font-semibold mb-4">Roles List</h2>
        {rolesQuery.isLoading ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-300">Loading roles...</p>
        ) : filteredRoles && filteredRoles.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-black/10 dark:border-white/10">
                  <th className="px-4 py-3 text-left font-semibold">Role Name</th>
                  <th className="px-4 py-3 text-left font-semibold">Internal Name</th>
                  <th className="px-4 py-3 text-left font-semibold">Description</th>
                  <th className="px-4 py-3 text-left font-semibold">Created At</th>
                  {canManageRoles && (
                    <th className="px-4 py-3 text-left font-semibold">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {filteredRoles.map((role) => (
                  <tr key={role.id} className="border-b border-black/10 dark:border-white/10">
                    <td className="px-4 py-3 font-medium">{formatRoleNameForDisplay(role.name)}</td>
                    <td className="px-4 py-3 text-neutral-600 dark:text-neutral-300 font-mono text-xs">{role.name}</td>
                    <td className="px-4 py-3 text-neutral-600 dark:text-neutral-300">{role.description || "-"}</td>
                    <td className="px-4 py-3 text-neutral-600 dark:text-neutral-300">
                      {role.createdAt ? new Date(role.createdAt).toLocaleDateString() : "-"}
                    </td>
                    {canManageRoles && (
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <Button variant="secondary" onClick={() => handleEdit(role)}>
                            Edit
                          </Button>
                          <Button
                            variant="secondary"
                            onClick={() => handleDelete(role.id)}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-neutral-600 dark:text-neutral-300">No roles found.</p>
        )}
      </div>

      {/* Role Hierarchy Management */}
      <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold">Approval Hierarchy</h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-300">
              Arrange roles in the approval hierarchy. Lower positions need approval from higher positions.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => {
              if (showHierarchy) {
                // Reset to original order when closing
                setHierarchyOrder(rolesForHierarchy.map(r => r.id));
              }
              setShowHierarchy(!showHierarchy);
            }}
          >
            {showHierarchy ? "Close" : "Manage Hierarchy"}
          </Button>
        </div>

        {showHierarchy && (
          <div className="space-y-4">
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-900/20">
              <p className="text-sm text-blue-900 dark:text-blue-100 font-medium mb-2">How it works:</p>
              <ul className="text-xs text-blue-800 dark:text-blue-200 space-y-1 list-disc list-inside">
                <li>Roles are arranged from top (highest authority) to bottom (lowest authority)</li>
                <li>Each role needs approval from the role directly above it in the hierarchy</li>
                <li>Super Admin is always at the top (not shown, but implied)</li>
                <li>Project Head does not require approval from anyone</li>
                <li>Drag and drop roles to reorder, or use the up/down arrows</li>
                <li>The approval workflow will automatically follow this sequence</li>
              </ul>
            </div>

            {rolesForHierarchy.length > 0 ? (
              <div>
                <DraggableList
                  items={hierarchyOrder.map(id => {
                    const role = rolesForHierarchy.find(r => r.id === id);
                    return { id, name: role ? formatRoleNameForDisplay(role.name) : "" };
                  }).filter(item => item.name)}
                  onReorder={(newOrder) => {
                    // Filter out any invalid IDs before updating
                    const validOrder = newOrder.filter(id => 
                      rolesForHierarchy.some(r => r.id === id)
                    );
                    if (validOrder.length !== newOrder.length) {
                      setToast({ 
                        message: "Some roles were removed from the hierarchy. Please refresh and try again.", 
                        tone: "error" 
                      });
                      return;
                    }
                    setHierarchyOrder(validOrder);
                    hierarchyMutation.mutate(validOrder);
                  }}
                  renderItem={(item) => (
                    <div className="flex-1">
                      <span className="font-medium">{item.name}</span>
                    </div>
                  )}
                  disabled={hierarchyMutation.isPending}
                />
                {hierarchyMutation.isPending && (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2">Updating hierarchy...</p>
                )}
              </div>
            ) : (
              <p className="text-sm text-neutral-600 dark:text-neutral-300">
                No roles with hierarchy order found. Create roles and assign them hierarchy positions.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, roleId: "" })}
        onConfirm={() => {
          if (deleteModal.roleId) {
            deleteMutation.mutate(deleteModal.roleId);
            setDeleteModal({ isOpen: false, roleId: "" });
          }
        }}
        title="Delete Role"
        message="Are you sure you want to delete this role? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}

