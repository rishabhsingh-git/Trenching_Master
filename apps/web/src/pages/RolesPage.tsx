import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Seo } from "@/components/seo/Seo";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { RoleName } from "@/types/roles";
import { listRoles, createRole, updateRole, deleteRole, type Role, type CreateRoleDto, type UpdateRoleDto } from "@/api/roles";

const formatRoleNameForDisplay = (name: string): string => {
  return name
    .split("_")
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

export default function RolesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [showForm, setShowForm] = useState(false);
  
  const canManageRoles = user?.role === RoleName.SuperUser;
  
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

  const createMutation = useMutation({
    mutationFn: (dto: CreateRoleDto) => createRole(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      setToast({ message: "Role created successfully!", tone: "success" });
      resetForm();
      setShowForm(false);
    },
    onError: (error: any) => {
      setToast({ 
        message: error?.response?.data?.message || "Failed to create role. Please try again.", 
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
    setEditingRole(role);
    setFormData({
      name: formatRoleNameForDisplay(role.name), // Show formatted name for editing
      description: role.description || ""
    });
    setShowForm(true);
  };

  const handleDelete = (id: string) => {
    if (window.confirm("Are you sure you want to delete this role? This action cannot be undone.")) {
      deleteMutation.mutate(id);
    }
  };

  const handleSubmit = () => {
    if (!formData.name || !formData.name.trim()) {
      setToast({ message: "Please enter a role name.", tone: "error" });
      return;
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
        ) : rolesQuery.data && rolesQuery.data.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-black/10 dark:border-white/10">
                  <th className="px-4 py-3 text-left font-semibold">Role Name</th>
                  <th className="px-4 py-3 text-left font-semibold">Internal Name</th>
                  <th className="px-4 py-3 text-left font-semibold">Description</th>
                  <th className="px-4 py-3 text-left font-semibold">Created At</th>
                  <th className="px-4 py-3 text-left font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rolesQuery.data.map((role) => (
                  <tr key={role.id} className="border-b border-black/10 dark:border-white/10">
                    <td className="px-4 py-3 font-medium">{formatRoleNameForDisplay(role.name)}</td>
                    <td className="px-4 py-3 text-neutral-600 dark:text-neutral-300 font-mono text-xs">{role.name}</td>
                    <td className="px-4 py-3 text-neutral-600 dark:text-neutral-300">{role.description || "-"}</td>
                    <td className="px-4 py-3 text-neutral-600 dark:text-neutral-300">
                      {role.createdAt ? new Date(role.createdAt).toLocaleDateString() : "-"}
                    </td>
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-neutral-600 dark:text-neutral-300">No roles found.</p>
        )}
      </div>
    </div>
  );
}

