import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Seo } from "@/components/seo/Seo";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { ConfirmModal } from "@/components/ui/Modal";
import { useAuth } from "@/hooks/useAuth";
import { RoleName } from "@/types/roles";
import { isSuperUser, isProjectHead } from "@/utils/roleUtils";
import { listProjects, createProject, updateProject, deleteProject, type Project, type ProjectStatus, type CreateProjectDto, type UpdateProjectDto } from "@/api/projects";

const formatDateDDMonthYYYY = (dateString: string | null | undefined): string => {
  if (!dateString) return "-";
  try {
    const date = new Date(dateString);
    const day = String(date.getDate()).padStart(2, '0');
    const monthNames = ["January", "February", "March", "April", "May", "June", 
                        "July", "August", "September", "October", "November", "December"];
    const month = monthNames[date.getMonth()];
    const year = date.getFullYear();
    return `${day} ${month} ${year}`;
  } catch {
    return "-";
  }
};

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

export default function ProjectsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; projectId: string }>({ isOpen: false, projectId: "" });
  
  const canChangeStatus = isSuperUser(user?.role) || isProjectHead(user?.role);
  
  const [formData, setFormData] = useState<Partial<CreateProjectDto & { status?: ProjectStatus }>>({
    projectName: "",
    projectType: "",
    ownerOrganization: "",
    status: "active" // Only used for editing, not sent when creating
  });

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: listProjects,
    retry: 1,
    onError: (error) => {
      console.error("Error loading projects:", error);
    }
  });

  const createMutation = useMutation({
    mutationFn: createProject,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setShowForm(false);
      resetForm();
      setToast({ message: "Project created successfully.", tone: "success" });
    },
    onError: (error: any) => {
      console.error("Create project error:", error);
      const errorMessage = error?.response?.data?.message || 
                          error?.response?.data?.error || 
                          error?.message || 
                          "Failed to create project. Please try again.";
      setToast({ message: errorMessage, tone: "error" });
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateProjectDto }) => updateProject(id, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setEditingProject(null);
      setShowForm(false);
      resetForm();
      setToast({ message: "Project updated successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to update project. Please try again.", tone: "error" });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: deleteProject,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setToast({ message: "Project deleted successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to delete project. Please try again.", tone: "error" });
    }
  });

  const resetForm = () => {
    setFormData({
      projectName: "",
      projectType: "",
      ownerOrganization: "",
      status: "active"
    });
  };

  const handleSubmit = () => {
    if (!formData.projectName || !formData.projectType) {
      setToast({ message: "Please fill in all required fields (Project Name, Project Type).", tone: "error" });
      return;
    }

    if (editingProject) {
      // For updates, include status if user can change it
      const submitData: UpdateProjectDto = {
        projectName: formData.projectName,
        projectType: formData.projectType,
        ownerOrganization: formData.ownerOrganization,
      };
      
      // Only include status if user can change it
      if (canChangeStatus && formData.status) {
        submitData.status = formData.status;
      }
      
      // If status is being changed to completed and no endDate is set, set it to today
      if (submitData.status === "completed" && !submitData.endDate && editingProject.status !== "completed") {
        submitData.endDate = new Date().toISOString().split("T")[0];
      }
      
      updateMutation.mutate({
        id: editingProject.id,
        dto: submitData
      });
    } else {
      // For creation, don't include status (it defaults to active on backend)
      // Explicitly create object without status to avoid validation errors
      const submitData: CreateProjectDto = {
        projectName: formData.projectName!,
        projectType: formData.projectType!,
      };
      
      // Only include optional fields if they have values
      if (formData.ownerOrganization) {
        submitData.ownerOrganization = formData.ownerOrganization;
      }
      
      createMutation.mutate(submitData);
    }
  };

  const handleEdit = (project: Project) => {
    setEditingProject(project);
    setFormData({
      projectName: project.projectName,
      projectType: project.projectType,
      ownerOrganization: project.ownerOrganization || "",
      status: project.status
    });
    setShowForm(true);
  };

  const handleDelete = (id: string) => {
    setDeleteModal({ isOpen: true, projectId: id });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <div className="space-y-6">
      {toast ? <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <Seo title="Projects" description="Manage projects." />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Projects</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Create and manage projects.
          </p>
        </div>
        <Button onClick={() => {
          setShowForm(true);
          setEditingProject(null);
          resetForm();
        }}>
          Create Project
        </Button>
      </div>

      {showForm && (
        <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold">
              {editingProject ? "Edit Project" : "Create New Project"}
            </h2>
            <Button variant="ghost" onClick={() => {
              setShowForm(false);
              setEditingProject(null);
              resetForm();
            }}>
              Close
            </Button>
          </div>

          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <TextInput
                label="Project Name *"
                value={formData.projectName || ""}
                onChange={(e) => setFormData(prev => ({ ...prev, projectName: e.target.value }))}
                required
              />
              <TextInput
                label="Project Type *"
                value={formData.projectType || ""}
                onChange={(e) => setFormData(prev => ({ ...prev, projectType: e.target.value }))}
                placeholder="e.g., railway, fiber, electric, gas, water, road"
                required
              />
              <TextInput
                label="Owner Organization"
                value={formData.ownerOrganization || ""}
                onChange={(e) => setFormData(prev => ({ ...prev, ownerOrganization: e.target.value }))}
              />
              {canChangeStatus && editingProject && (
                <div className="space-y-1">
                  <label className="text-sm font-medium text-black dark:text-white">Status</label>
                  <select
                    className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                    value={formData.status || "active"}
                    onChange={(e) => setFormData(prev => ({ ...prev, status: e.target.value as ProjectStatus }))}
                  >
                    <option value="active">Active</option>
                    <option value="inprogress">In Progress</option>
                    <option value="hold">Hold</option>
                    <option value="completed">Completed</option>
                    <option value="inactive">Inactive</option>
                  </select>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                    Only SuperAdmin and ProjectHead can change status to Completed, Hold, or Inactive
                  </p>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 pt-4 border-t border-black/10 dark:border-white/10">
              <Button variant="ghost" onClick={() => {
                setShowForm(false);
                setEditingProject(null);
                resetForm();
              }}>
                Cancel
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {editingProject ? "Update Project" : "Create Project"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
        <h2 className="text-lg font-semibold mb-4">Projects List</h2>
        {projectsQuery.isLoading ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-300">Loading projects...</p>
        ) : projectsQuery.data && projectsQuery.data.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-black/10 dark:border-white/10">
                  <th className="px-4 py-3 text-left font-semibold">Project Code</th>
                  <th className="px-4 py-3 text-left font-semibold">Project Name</th>
                  <th className="px-4 py-3 text-left font-semibold">Project Type</th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                  <th className="px-4 py-3 text-left font-semibold">Owner Organization</th>
                  <th className="px-4 py-3 text-left font-semibold">Start Date</th>
                  <th className="px-4 py-3 text-left font-semibold">End Date</th>
                  <th className="px-4 py-3 text-left font-semibold">Created By</th>
                  <th className="px-4 py-3 text-left font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {projectsQuery.data.map((project) => (
                  <tr key={project.id} className="border-b border-black/10 dark:border-white/10">
                    <td className="px-4 py-3">{project.projectCode}</td>
                    <td className="px-4 py-3">{project.projectName}</td>
                    <td className="px-4 py-3">{project.projectType}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${
                        project.status === "active" ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200" :
                        project.status === "inprogress" ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200" :
                        project.status === "hold" ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200" :
                        project.status === "completed" ? "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200" :
                        project.status === "inactive" ? "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200" :
                        "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200"
                      }`}>
                        {project.status.charAt(0).toUpperCase() + project.status.slice(1)}
                      </span>
                    </td>
                    <td className="px-4 py-3">{project.ownerOrganization || "-"}</td>
                    <td className="px-4 py-3">
                      {formatDateDDMonthYYYY(project.startDate || project.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      {project.status === "completed" 
                        ? formatDateDDMonthYYYY(project.endDate || project.updatedAt)
                        : "-"}
                    </td>
                    <td className="px-4 py-3">
                      {project.createdBy ? (
                        <div>
                          <div>{project.createdBy.username}</div>
                          {project.createdBy.role && (
                            <div className="text-xs text-neutral-500 dark:text-neutral-400">
                              ({formatRoleNameForDisplay(project.createdBy.role.name)})
                            </div>
                          )}
                        </div>
                      ) : "-"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <Button variant="secondary" onClick={() => handleEdit(project)}>
                          Edit
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => handleDelete(project.id)}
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
          <p className="text-sm text-neutral-600 dark:text-neutral-300">No projects found.</p>
        )}
      </div>

      {/* Delete Project Modal */}
      <ConfirmModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, projectId: "" })}
        onConfirm={() => {
          deleteMutation.mutate(deleteModal.projectId);
          setDeleteModal({ isOpen: false, projectId: "" });
        }}
        title="Delete Project"
        message="Are you sure you want to delete this project? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}

