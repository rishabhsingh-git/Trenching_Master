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
    role?: {
      id: string;
      name: string;
    } | null;
  } | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateProjectDto = {
  projectName: string;
  projectType: string;
  description?: string;
  ownerOrganization?: string;
  startDate?: string;
  endDate?: string;
  // Note: status and projectCode are not allowed in CreateProjectDto
  // - status defaults to "active" on backend
  // - projectCode is auto-generated on backend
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
  // Ensure we only send allowed fields (exclude status and projectCode)
  const cleanDto: CreateProjectDto = {
    projectName: dto.projectName,
    projectType: dto.projectType,
  };
  
  if (dto.description) cleanDto.description = dto.description;
  if (dto.ownerOrganization) cleanDto.ownerOrganization = dto.ownerOrganization;
  if (dto.startDate) cleanDto.startDate = dto.startDate;
  if (dto.endDate) cleanDto.endDate = dto.endDate;
  
  return post<Project, CreateProjectDto>("/projects", cleanDto);
}

export async function updateProject(id: string, dto: UpdateProjectDto) {
  return patch<Project, UpdateProjectDto>(`/projects/${id}`, dto);
}

export async function deleteProject(id: string) {
  return remove<{ id: string }>(`/projects/${id}`);
}

