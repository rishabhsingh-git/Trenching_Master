import { get, post, patch, remove } from "@/services/api";

export type ProjectStatus = "active" | "inprogress" | "hold" | "completed" | "inactive";

export type Project = {
  id: string;
  projectCode: string;
  projectName: string;
  projectType: string;
  description?: string | null;
  ownerOrganization?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  status: ProjectStatus;
  createdById?: string | null;
  createdBy?: {
    id: string;
    username: string;
    name?: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateProjectDto = {
  projectCode: string;
  projectName: string;
  projectType: string;
  description?: string;
  ownerOrganization?: string;
  startDate?: string;
  endDate?: string;
  status?: ProjectStatus;
};

export type UpdateProjectDto = {
  projectCode?: string;
  projectName?: string;
  projectType?: string;
  description?: string;
  ownerOrganization?: string;
  startDate?: string;
  endDate?: string;
  status?: ProjectStatus;
};

export async function listProjects() {
  return get<Project[]>("/projects");
}

export async function getProject(id: string) {
  return get<Project>(`/projects/${id}`);
}

export async function createProject(dto: CreateProjectDto) {
  return post<Project, CreateProjectDto>("/projects", dto);
}

export async function updateProject(id: string, dto: UpdateProjectDto) {
  return patch<Project, UpdateProjectDto>(`/projects/${id}`, dto);
}

export async function deleteProject(id: string) {
  return remove<{ id: string }>(`/projects/${id}`);
}

