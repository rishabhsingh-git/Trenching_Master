import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Seo } from "@/components/seo/Seo";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { IconPlus } from "@/components/ui/Icons";
import { Toast } from "@/components/ui/Toast";
import { ConfirmModal, PromptModal } from "@/components/ui/Modal";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { listUsers, createUser, deleteUser, updateUser, getPendingApprovals, approveUser, rejectUser, syncMissingApprovalRequests, approveUserDirectly, UserApproval } from "@/api/users";
import { listStates } from "@/api/states";
import { listDistricts } from "@/api/districts";
import { listRoles } from "@/api/roles";
import { listProjects } from "@/api/projects";
import { sendOtp, verifyOtp } from "@/api/otp";
import { getBlocks, getPanchayatNames } from "@/api/masterDataDropdowns";
import { RoleName } from "@/types/roles";
import { isSuperUser } from "@/utils/roleUtils";
import { CreateUserPayload, UserRecord } from "@/types/users";
import { useAuth } from "@/hooks/useAuth";

const CreateUserSchema = z
  .object({
    username: z.string().min(3, "Username is required"),
    firstName: z.string().min(1, "First name is required"),
    lastName: z.string().min(1, "Last name is required"),
    email: z.string().email("Email is invalid").optional().or(z.literal("")),
    phone: z.string().min(10, "Phone number must be at least 10 digits").max(10, "Phone number must be exactly 10 digits").regex(/^\d{10}$/, "Phone number must contain only digits"),
    phoneVerificationToken: z.string().min(1, "Phone verification is required"),
    otpCode: z.string().optional(),
    password: z.string().min(8, "Password must be at least 8 characters"),
    roleId: z.string().min(1, "Role is required"),
    projectId: z.string().optional(),
    stateId: z.string().optional(),
    districtId: z.string().optional(),
    districtAssignments: z.array(z.string()).optional(),
    blockAssignments: z.array(z.string()).optional(),
    panchayatAssignments: z.array(z.string()).optional()
  })
  .superRefine((data, ctx) => {
    if (!data.stateId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "State is required", path: ["stateId"] });
    }
  });

type CreateUserForm = z.infer<typeof CreateUserSchema>;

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

const toTitleCase = (value: string) =>
  value
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");

export default function UsersPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [verificationToken, setVerificationToken] = useState<string>("");
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isPhoneVerified, setIsPhoneVerified] = useState(false);
  const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; userId: string; username: string }>({ isOpen: false, userId: "", username: "" });
  const [approveModal, setApproveModal] = useState<{ isOpen: boolean; approvalId: string; username: string }>({ isOpen: false, approvalId: "", username: "" });
  const [rejectModal, setRejectModal] = useState<{ isOpen: boolean; approvalId: string; username: string; comments: string }>({ isOpen: false, approvalId: "", username: "", comments: "" });
  const [syncModal, setSyncModal] = useState(false);

  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: listUsers
  });
  
  const pendingApprovalsQuery = useQuery({
    queryKey: ["pending-approvals"],
    queryFn: getPendingApprovals,
    enabled: (() => {
      if (!user?.role) return false;
      const userRoleUpper = user.role.toUpperCase();
      return userRoleUpper === RoleName.SuperUser.toUpperCase() || 
             userRoleUpper === RoleName.ProjectHead.toUpperCase() || 
             userRoleUpper === RoleName.ProjectManager.toUpperCase() || 
             userRoleUpper === RoleName.DistrictManager.toUpperCase();
    })(),
    retry: 1,
    refetchInterval: 10000 // Refetch every 10 seconds to catch new approvals
  });
  const statesQuery = useQuery({
    queryKey: ["states"],
    queryFn: listStates
  });
  const rolesQuery = useQuery({
    queryKey: ["roles"],
    queryFn: listRoles
  });
  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: listProjects
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting }
  } = useForm<CreateUserForm>({
    resolver: zodResolver(CreateUserSchema),
    defaultValues: {
      username: "",
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      phoneVerificationToken: "",
      otpCode: "",
      password: "",
      roleId: "",
      projectId: "",
      stateId: "",
      districtId: "",
      districtAssignments: [],
      blockAssignments: [],
      panchayatAssignments: []
    }
  });

  const watchedStateId = watch("stateId");
  const watchedRoleId = watch("roleId");
  const watchedPhone = watch("phone");
  const watchedDistrictAssignments = watch("districtAssignments") || [];
  const watchedBlockAssignments = watch("blockAssignments") || [];
  
  // Check if District Manager role is selected
  const isDistrictManager = useMemo(() => {
    if (!watchedRoleId || !rolesQuery.data) return false;
    const selectedRole = rolesQuery.data.find(r => r.id === watchedRoleId);
    return selectedRole?.name?.toUpperCase() === RoleName.DistrictManager.toUpperCase();
  }, [watchedRoleId, rolesQuery.data]);

  // Filter roles based on user permissions (case-insensitive comparison)
  // Also ensure distinct roles (no duplicates)
  const availableRoles = useMemo(() => {
    if (!rolesQuery.data || !user?.role) return [];
    
    const allRoles = rolesQuery.data;
    const userRoleUpper = user.role.toUpperCase();
    
    let filteredRoles: typeof allRoles = [];
    
    // Filter based on actor's role (case-insensitive)
    if (userRoleUpper === RoleName.SuperUser.toUpperCase()) {
      // SuperUser can assign any role except SuperUser itself
      filteredRoles = allRoles.filter(r => r.name.toUpperCase() !== RoleName.SuperUser.toUpperCase());
    } else if (userRoleUpper === RoleName.ProjectHead.toUpperCase()) {
      // ProjectHead can assign ProjectManager, DistrictManager, Supervisor
      filteredRoles = allRoles.filter(r => {
        const roleUpper = r.name.toUpperCase();
        return roleUpper === RoleName.ProjectManager.toUpperCase() ||
               roleUpper === RoleName.DistrictManager.toUpperCase() ||
               roleUpper === RoleName.Supervisor.toUpperCase();
      });
    } else if (userRoleUpper === RoleName.ProjectManager.toUpperCase()) {
      // ProjectManager can assign DistrictManager, Supervisor
      filteredRoles = allRoles.filter(r => {
        const roleUpper = r.name.toUpperCase();
        return roleUpper === RoleName.DistrictManager.toUpperCase() ||
               roleUpper === RoleName.Supervisor.toUpperCase();
      });
    } else if (userRoleUpper === RoleName.DistrictManager.toUpperCase()) {
      // DistrictManager can assign Supervisor only
      filteredRoles = allRoles.filter(r => r.name.toUpperCase() === RoleName.Supervisor.toUpperCase());
    }
    
    // Remove duplicates based on role name (case-insensitive)
    const seen = new Set<string>();
    return filteredRoles.filter(role => {
      const roleNameLower = role.name.toLowerCase();
      if (seen.has(roleNameLower)) {
        return false;
      }
      seen.add(roleNameLower);
      return true;
    });
  }, [rolesQuery.data, user?.role]);

  useEffect(() => {
    if (availableRoles.length > 0 && (!watchedRoleId || !availableRoles.find(r => r.id === watchedRoleId))) {
      setValue("roleId", availableRoles[0].id);
    }
  }, [availableRoles, setValue, watchedRoleId]);

  useEffect(() => {
    if (user?.stateId) {
      setValue("stateId", user.stateId);
    }
    if (user?.districtId) {
      setValue("districtId", user.districtId);
    }
  }, [setValue, user?.districtId, user?.stateId]);

  useEffect(() => {
    if (!user?.districtId) {
      setValue("districtId", "");
    }
  }, [setValue, user?.districtId, watchedStateId]);

  // Clear district assignments when state changes (to prevent invalid UUIDs)
  useEffect(() => {
    if (watchedStateId) {
      setValue("districtAssignments", []);
      setValue("blockAssignments", []);
      setValue("panchayatAssignments", []);
    }
  }, [watchedStateId, setValue]);

  const districtsQuery = useQuery({
    queryKey: ["districts", watchedStateId ?? "none"],
    queryFn: () => listDistricts(watchedStateId || undefined),
    enabled: Boolean(watchedStateId)
  });

  // Get blocks for selected districts (for District Manager)
  const blocksQuery = useQuery({
    queryKey: ["blocks", watchedStateId ?? "none", watchedDistrictAssignments],
    queryFn: async () => {
      if (!watchedStateId || watchedDistrictAssignments.length === 0) return [];
      const allBlocks = new Set<string>();
      for (const districtId of watchedDistrictAssignments) {
        try {
          const blocks = await getBlocks(watchedStateId, districtId);
          blocks.forEach(block => allBlocks.add(block));
        } catch (error) {
          console.error(`Error fetching blocks for district ${districtId}:`, error);
        }
      }
      return Array.from(allBlocks).sort();
    },
    enabled: Boolean(watchedStateId && isDistrictManager && watchedDistrictAssignments.length > 0)
  });

  // Get panchayats for selected blocks (for District Manager)
  const panchayatsQuery = useQuery({
    queryKey: ["panchayats", watchedStateId ?? "none", watchedDistrictAssignments, watchedBlockAssignments],
    queryFn: async () => {
      if (!watchedStateId || watchedDistrictAssignments.length === 0 || watchedBlockAssignments.length === 0) return [];
      const allPanchayats = new Set<string>();
      for (const districtId of watchedDistrictAssignments) {
        for (const blockName of watchedBlockAssignments) {
          try {
            const panchayats = await getPanchayatNames(watchedStateId, districtId, blockName);
            panchayats.forEach(panchayat => allPanchayats.add(panchayat));
          } catch (error) {
            console.error(`Error fetching panchayats for district ${districtId}, block ${blockName}:`, error);
          }
        }
      }
      return Array.from(allPanchayats).sort();
    },
    enabled: Boolean(watchedStateId && isDistrictManager && watchedDistrictAssignments.length > 0 && watchedBlockAssignments.length > 0)
  });

  useEffect(() => {
    if (user?.districtId && districtsQuery.data) {
      const match = districtsQuery.data.find((district) => district.id === user.districtId);
      if (match) {
        setValue("districtId", match.id);
      }
    }
  }, [districtsQuery.data, setValue, user?.districtId]);

  // Reset OTP state when phone changes
  useEffect(() => {
    console.log("[useEffect] Phone changed - watchedPhone:", watchedPhone);
    if (watchedPhone) {
      const normalizedPhone = watchedPhone.replace(/\D/g, "");
      console.log("[useEffect] Normalized phone:", normalizedPhone);
      if (normalizedPhone.length === 10) {
        // Phone is valid, but reset OTP state
        console.log("[useEffect] Resetting OTP state (phone changed)");
        setOtpSent(false);
        setVerificationToken("");
        setIsPhoneVerified(false);
        setValue("phoneVerificationToken", "");
        setValue("otpCode", "");
      }
    } else {
      console.log("[useEffect] Phone cleared, resetting OTP state");
      setOtpSent(false);
      setVerificationToken("");
      setIsPhoneVerified(false);
      setValue("phoneVerificationToken", "");
      setValue("otpCode", "");
    }
  }, [watchedPhone, setValue]);

  const handleSendOtp = async () => {
    console.log("[handleSendOtp] Starting - Phone:", watchedPhone);
    const phone = watchedPhone?.trim();
    if (!phone) {
      console.error("[handleSendOtp] No phone number provided");
      setToast({ message: "Please enter a phone number first", tone: "error" });
      return;
    }

    const normalizedPhone = phone.replace(/\D/g, "");
    console.log("[handleSendOtp] Normalized phone:", normalizedPhone);
    if (normalizedPhone.length !== 10) {
      console.error("[handleSendOtp] Invalid phone length:", normalizedPhone.length);
      setToast({ message: "Phone number must be exactly 10 digits", tone: "error" });
      return;
    }

    setIsSendingOtp(true);
    try {
      console.log("[handleSendOtp] Calling sendOtp API");
      const response = await sendOtp({ phoneNumber: normalizedPhone });
      console.log("[handleSendOtp] OTP sent successfully - Response:", response);
      setVerificationToken(response.verificationToken);
      setValue("phoneVerificationToken", response.verificationToken);
      setOtpSent(true);
      console.log("[handleSendOtp] OTP state updated - otpSent: true, token set");
      setToast({ message: "OTP sent successfully to your phone number", tone: "success" });
    } catch (error: any) {
      console.error("[handleSendOtp] Error sending OTP:", error);
      const errorMessage = error?.response?.data?.message || error?.message || "Failed to send OTP";
      setToast({ message: errorMessage, tone: "error" });
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    console.log("[handleVerifyOtp] Starting");
    const otpCode = watch("otpCode");
    console.log("[handleVerifyOtp] OTP Code:", otpCode, "Length:", otpCode?.length);
    if (!otpCode || otpCode.length !== 6) {
      console.error("[handleVerifyOtp] Invalid OTP code");
      setToast({ message: "Please enter a valid 6-digit OTP", tone: "error" });
      return;
    }

    console.log("[handleVerifyOtp] Verification token:", verificationToken);
    if (!verificationToken) {
      console.error("[handleVerifyOtp] No verification token");
      setToast({ message: "Please send OTP first", tone: "error" });
      return;
    }

    setIsVerifyingOtp(true);
    try {
      console.log("[handleVerifyOtp] Calling verifyOtp API");
      const response = await verifyOtp({ verificationToken, otpCode });
      console.log("[handleVerifyOtp] OTP verified successfully - Response:", response);
      
      // Only set verified state if backend confirms verification
      if (response.verified) {
        setIsPhoneVerified(true);
        setToast({ message: "Phone number verified successfully", tone: "success" });
      } else {
        setIsPhoneVerified(false);
        setToast({ message: "OTP verification failed", tone: "error" });
      }
    } catch (error: any) {
      console.error("[handleVerifyOtp] Error verifying OTP:", error);
      setIsPhoneVerified(false);
      const errorMessage = error?.response?.data?.message || error?.message || "Failed to verify OTP";
      setToast({ message: errorMessage, tone: "error" });
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const createMutation = useMutation({
    mutationFn: (payload: CreateUserPayload) => createUser(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setToast({ message: "User created successfully!", tone: "success" });
      reset({
        username: "",
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        phoneVerificationToken: "",
        otpCode: "",
        password: "",
        roleId: availableRoles[0]?.id ?? "",
        projectId: "",
        stateId: user?.stateId ?? "",
        districtId: user?.districtId ?? "",
        districtAssignments: [],
        blockAssignments: [],
        panchayatAssignments: []
      });
      setOtpSent(false);
      setVerificationToken("");
      setIsPhoneVerified(false);
      setShowForm(false);
    },
    onError: (error: any) => {
      const errorMessage = error?.response?.data?.message || error?.message || "Failed to create user. Please try again.";
      setToast({ message: errorMessage, tone: "error" });
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { isActive?: boolean } }) =>
      updateUser(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setToast({ message: "User updated successfully!", tone: "success" });
    },
    onError: (error: any) => {
      const errorMessage = error?.response?.data?.message || error?.message || "Failed to update user. Please try again.";
      setToast({ message: errorMessage, tone: "error" });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteUser(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setToast({ message: "User deleted successfully!", tone: "success" });
    },
    onError: (error: any) => {
      const errorMessage = error?.response?.data?.message || error?.message || "Failed to delete user. Please try again.";
      setToast({ message: errorMessage, tone: "error" });
    }
  });

  const stateMap = useMemo(
    () => new Map(statesQuery.data?.map((state) => [state.id, state.name])),
    [statesQuery.data]
  );

  const districtMap = useMemo(
    () => new Map(districtsQuery.data?.map((district) => [district.id, district.name])),
    [districtsQuery.data]
  );

  const projectMap = useMemo(
    () => new Map(projectsQuery.data?.map((project) => [project.id, project.projectName])),
    [projectsQuery.data]
  );


  const onSubmit = async (data: CreateUserForm) => {
    if (!data.phoneVerificationToken) {
      setToast({ message: "Please verify your phone number first", tone: "error" });
      return;
    }

    try {
      console.log("Form submitted with data:", data);
      const normalizedPhone = data.phone.replace(/\D/g, "");
      
      // Filter districtAssignments to only include valid UUIDs from current state's districts
      let validDistrictAssignments: string[] = [];
      if (isDistrictManager && data.districtAssignments && data.districtAssignments.length > 0) {
        const validDistrictIds = new Set(districtsQuery.data?.map(d => d.id) || []);
        validDistrictAssignments = data.districtAssignments.filter(
          (id): id is string => typeof id === 'string' && id.trim() !== '' && validDistrictIds.has(id)
        );
        
        if (data.districtAssignments.length !== validDistrictAssignments.length) {
          console.warn("Filtered out invalid district IDs:", {
            original: data.districtAssignments,
            valid: validDistrictAssignments
          });
        }
      }
      
      const payload: CreateUserPayload = {
        username: data.username.trim(),
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        email: data.email?.trim() || undefined,
        phone: normalizedPhone,
        phoneVerificationToken: data.phoneVerificationToken,
        password: data.password,
        roleId: data.roleId,
        projectId: data.projectId || undefined,
        stateId: data.stateId || undefined,
        districtId: data.districtId || undefined,
        // Include assignments for District Manager
        ...(isDistrictManager && {
          districtAssignments: validDistrictAssignments,
          blockAssignments: data.blockAssignments || [],
          panchayatAssignments: data.panchayatAssignments || []
        })
      };
      console.log("Sending payload:", payload);
      await createMutation.mutateAsync(payload);
    } catch (error) {
      // Error is already handled in onError callback
      console.error("Error creating user:", error);
    }
  };

  const users = usersQuery.data ?? [];
  const activeCount = users.filter((item) => item.isActive).length;
  const pendingApprovals = pendingApprovalsQuery.data ?? [];
  
  // Helper to check if user can see approvals (case-insensitive)
  const userRoleUpper = user?.role?.toUpperCase();
  const canSeeApprovals = Boolean(userRoleUpper) && (
    userRoleUpper === RoleName.SuperUser.toUpperCase() || 
    userRoleUpper === RoleName.ProjectHead.toUpperCase() || 
    userRoleUpper === RoleName.ProjectManager.toUpperCase() || 
    userRoleUpper === RoleName.DistrictManager.toUpperCase()
  );
  const canSyncApprovals = Boolean(userRoleUpper) && (
    userRoleUpper === RoleName.SuperUser.toUpperCase() || 
    userRoleUpper === RoleName.ProjectHead.toUpperCase()
  );
  
  // Debug logging
  if (user?.role) {
    console.log('[UsersPage] User role:', user.role, 'Normalized:', userRoleUpper, 'Can see approvals:', canSeeApprovals, 'Pending approvals count:', pendingApprovals.length);
  }

  const canCreateUsers = availableRoles.length > 0;
  const isStateLocked = Boolean(user?.stateId) && user?.role !== RoleName.SuperUser;
  const isDistrictLocked = Boolean(user?.districtId);
  const districtDisabled = isDistrictLocked || !watchedStateId;

  const renderTableRow = (item: UserRecord) => {
    const stateLabel = item.state?.name ?? (item.stateId ? stateMap.get(item.stateId) : undefined) ?? "-";
    // Get project name from relation first, then from map if projectId exists, otherwise "-"
    let projectLabel = "-";
    // Check if project relation exists and has projectName
    if (item.project && typeof item.project === 'object' && 'projectName' in item.project && item.project.projectName) {
      projectLabel = item.project.projectName;
    } else if (item.projectId) {
      // Fallback to projectMap if relation not loaded
      const mappedProject = projectMap.get(item.projectId);
      if (mappedProject) {
        projectLabel = mappedProject;
      }
    }
    const roleName = item.role?.name ?? "Unknown";
    const roleLabel = roleName ? formatRoleNameForDisplay(roleName) : "Unknown";
    return (
      <tr key={item.id} className="border-t border-black/5 dark:border-white/10">
        <td className="px-4 py-3 text-sm font-medium">{item.firstName} {item.lastName}</td>
        <td className="px-4 py-3 text-sm text-neutral-600 dark:text-neutral-300">{item.username}</td>
        <td className="px-4 py-3 text-sm">{roleLabel}</td>
        <td className="px-4 py-3 text-sm text-neutral-600 dark:text-neutral-300">
          {stateLabel === "-" ? "-" : toTitleCase(stateLabel)}
        </td>
        <td className="px-4 py-3 text-sm text-neutral-600 dark:text-neutral-300">
          {projectLabel === "-" ? "-" : toTitleCase(projectLabel)}
        </td>
        <td className="px-4 py-3 text-sm">
          <div className="flex flex-col gap-1">
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                item.isApproved
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200"
                  : "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200"
              }`}
            >
              {item.isApproved ? "Approved" : "Pending Approval"}
            </span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                item.isActive
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200"
                  : "bg-neutral-200 text-neutral-600 dark:bg-neutral-700 dark:text-neutral-200"
              }`}
            >
              {item.isActive ? "Active" : "Inactive"}
            </span>
          </div>
        </td>
        {isSuperUser(user?.role) ? (
          <td className="px-4 py-3 text-sm">
            <div className="flex items-center gap-2">
              {!item.isApproved && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={async () => {
                    try {
                      await approveUserDirectly(item.id);
                      setToast({ message: "User approved successfully", tone: "success" });
                      queryClient.invalidateQueries({ queryKey: ["users"] });
                      queryClient.invalidateQueries({ queryKey: ["pending-approvals"] });
                    } catch (error: any) {
                      const errorMessage = error?.response?.data?.message || error?.message || "Failed to approve user";
                      setToast({ message: errorMessage, tone: "error" });
                    }
                  }}
                >
                  Approve
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  updateMutation.mutate({ id: item.id, payload: { isActive: !item.isActive } })
                }
                disabled={!item.isApproved}
              >
                {item.isActive ? "Deactivate" : "Activate"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setDeleteModal({ isOpen: true, userId: item.id, username: item.username });
                }}
              >
                Delete
              </Button>
            </div>
          </td>
        ) : null}
      </tr>
    );
  };

  // Auto-dismiss toast after 4 seconds
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <div className="space-y-6">
      <Seo title="Users" description="Manage Trenching Master users and access." />
      
      {toast && (
        <Toast
          message={toast.message}
          tone={toast.tone}
          onClose={() => setToast(null)}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Users</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Create and manage Project Managers, District Managers, and Supervisors.
          </p>
          {!canCreateUsers ? (
            <p className="mt-1 text-xs text-neutral-500">
              You do not have permission to create users from this account.
            </p>
          ) : null}
        </div>
        <Button type="button" onClick={() => {
          if (showForm) {
            setOtpSent(false);
            setVerificationToken("");
            setIsPhoneVerified(false);
          }
          setShowForm((prev) => !prev);
        }} disabled={!canCreateUsers}>
          <span className="inline-flex items-center gap-2">
            <IconPlus />
            {showForm ? "Close" : "Add user"}
          </span>
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-[24px] border border-black/10 bg-white p-5 shadow-[0_14px_30px_-26px_rgba(0,0,0,0.35)] dark:border-white/10 dark:bg-black/70">
          <p className="text-xs uppercase tracking-[0.3em] text-neutral-400">Total users</p>
          <p className="mt-2 text-3xl font-semibold">{users.length}</p>
        </div>
        <div className="rounded-[24px] border border-black/10 bg-white p-5 shadow-[0_14px_30px_-26px_rgba(0,0,0,0.35)] dark:border-white/10 dark:bg-black/70">
          <p className="text-xs uppercase tracking-[0.3em] text-neutral-400">Active</p>
          <p className="mt-2 text-3xl font-semibold">{activeCount}</p>
        </div>
        <div className="rounded-[24px] border border-black/10 bg-white p-5 shadow-[0_14px_30px_-26px_rgba(0,0,0,0.35)] dark:border-white/10 dark:bg-black/70">
          <p className="text-xs uppercase tracking-[0.3em] text-neutral-400">Scope</p>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
            {user?.role ? formatRoleNameForDisplay(user.role) : "Unknown"} {user?.stateId ? "• State scoped" : "• All states"}
          </p>
        </div>
      </div>

      {showForm ? (
        <div className="rounded-[28px] border border-black/10 bg-white p-6 shadow-[0_14px_30px_-26px_rgba(0,0,0,0.35)] dark:border-white/10 dark:bg-black/70">
          <h2 className="text-lg font-semibold">Add a new user</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Assign roles by state and district. Districts load after the state is selected.
          </p>
          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 grid gap-4 md:grid-cols-2">
            <TextInput label="Username" error={errors.username?.message} {...register("username")} />
            <TextInput label="Password" type="password" error={errors.password?.message} {...register("password")} />
            <TextInput label="First name" error={errors.firstName?.message} {...register("firstName")} />
            <TextInput label="Last name" error={errors.lastName?.message} {...register("lastName")} />
            <TextInput label="Email (optional)" type="email" error={errors.email?.message} {...register("email")} />
            <div className="space-y-2">
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <TextInput 
                    label="Phone" 
                    error={errors.phone?.message} 
                    {...register("phone", {
                      onChange: (e) => {
                        // Only allow digits
                        const value = e.target.value.replace(/\D/g, "").slice(0, 10);
                        setValue("phone", value);
                      }
                    })}
                    maxLength={10}
                    placeholder="10 digits"
                    type="tel"
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleSendOtp}
                  disabled={
                    !watchedPhone ||
                    watchedPhone.replace(/\D/g, "").length !== 10 ||
                    isSendingOtp
                  }
                >
                  {isSendingOtp ? "Sending..." : otpSent ? "Resend OTP" : "Send OTP"}
                </Button>
              </div>
              {otpSent && (
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <TextInput
                      label="Enter OTP"
                      error={errors.otpCode?.message}
                      {...register("otpCode", {
                        onChange: (e) => {
                          // Only allow digits
                          const value = e.target.value.replace(/\D/g, "").slice(0, 6);
                          console.log("[OTP Input] Value changed:", value);
                          setValue("otpCode", value);
                        }
                      })}
                      maxLength={6}
                      placeholder="6 digits"
                      type="tel"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleVerifyOtp}
                    disabled={!watch("otpCode") || watch("otpCode")?.length !== 6 || isVerifyingOtp || isPhoneVerified}
                  >
                    {isVerifyingOtp ? "Verifying..." : "Verify"}
                  </Button>
                </div>
              )}
              {isPhoneVerified && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">✓ Phone number verified</p>
              )}
              {otpSent && !isPhoneVerified && (
                <p className="text-xs text-amber-600 dark:text-amber-400">Please enter and verify the OTP sent to your phone</p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium text-black dark:text-white">Role</label>
              <select
                className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                {...register("roleId")}
              >
                <option value="">Select a role</option>
                {availableRoles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {formatRoleNameForDisplay(role.name)}
                  </option>
                ))}
              </select>
              {errors.roleId?.message ? (
                <p className="text-xs text-rose-500">{errors.roleId.message}</p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium text-black dark:text-white">Project</label>
              <select
                className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                {...register("projectId")}
              >
                <option value="">Select a project (optional)</option>
                {projectsQuery.data?.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.projectCode} - {project.projectName}
                  </option>
                ))}
              </select>
              {errors.projectId?.message ? (
                <p className="text-xs text-rose-500">{errors.projectId.message}</p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium text-black dark:text-white">State</label>
              <select
                className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                {...register("stateId")}
                disabled={isStateLocked}
              >
                <option value="">Select a state</option>
                {(isStateLocked
                  ? statesQuery.data?.filter((state) => state.id === user?.stateId)
                  : statesQuery.data
                )?.map((state) => (
                  <option key={state.id} value={state.id}>
                    {toTitleCase(state.name)}
                  </option>
                ))}
              </select>
              {errors.stateId?.message ? (
                <p className="text-xs text-rose-500">{errors.stateId.message}</p>
              ) : null}
            </div>

            {/* District is fixed/hidden - set automatically based on user's district */}
            <input type="hidden" {...register("districtId")} />

            {/* District Manager Multi-Select Fields */}
            {isDistrictManager && (
              <>
                <div className="md:col-span-2">
                  <MultiSelect
                    label="Assign Districts (Multi-select)"
                    options={districtsQuery.data?.map(d => ({ value: d.id, label: d.name })) || []}
                    selectedValues={watchedDistrictAssignments}
                    onChange={(values) => {
                      setValue("districtAssignments", values);
                      // Clear blocks and panchayats when districts change
                      setValue("blockAssignments", []);
                      setValue("panchayatAssignments", []);
                    }}
                    disabled={!watchedStateId || districtsQuery.isLoading}
                    showSelectAll
                    selectAllLabel="Select all districts"
                    placeholder="Select districts..."
                  />
                </div>
                <div className="md:col-span-2">
                  <MultiSelect
                    label="Assign Block Names (Multi-select)"
                    options={blocksQuery.data?.map(b => ({ value: b, label: b })) || []}
                    selectedValues={watchedBlockAssignments}
                    onChange={(values) => {
                      setValue("blockAssignments", values);
                      // Clear panchayats when blocks change
                      setValue("panchayatAssignments", []);
                    }}
                    disabled={watchedDistrictAssignments.length === 0 || blocksQuery.isLoading}
                    showSelectAll
                    selectAllLabel="Select all blocks"
                    placeholder="Select blocks..."
                  />
                </div>
                <div className="md:col-span-2">
                  <MultiSelect
                    label="Assign Panchayat Names (Multi-select)"
                    options={panchayatsQuery.data?.map(p => ({ value: p, label: p })) || []}
                    selectedValues={watch("panchayatAssignments") || []}
                    onChange={(values) => setValue("panchayatAssignments", values)}
                    disabled={watchedBlockAssignments.length === 0 || panchayatsQuery.isLoading}
                    placeholder="Select panchayats..."
                  />
                </div>
              </>
            )}

            <div className="md:col-span-2 flex items-center justify-end gap-3">
              <Button type="button" variant="ghost" onClick={() => {
                setShowForm(false);
                setOtpSent(false);
                setVerificationToken("");
                setIsPhoneVerified(false);
              }}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting || createMutation.isPending}>
                {isSubmitting || createMutation.isPending ? "Creating..." : "Create user"}
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Pending Approvals Table - Always visible */}
      {canSeeApprovals && (
        <div className="rounded-[28px] border border-amber-200 bg-amber-50 shadow-[0_14px_30px_-26px_rgba(0,0,0,0.35)] dark:border-amber-800 dark:bg-amber-900/20">
          <div className="px-6 py-4">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold text-amber-900 dark:text-amber-100">
                  Pending Approvals ({pendingApprovals.length})
                </h2>
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  Users waiting for your approval
                </p>
              </div>
              {canSyncApprovals && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setSyncModal(true)}
                >
                  Sync Missing Approvals
                </Button>
              )}
            </div>
            {pendingApprovals.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-t border-amber-300 bg-amber-100 text-xs uppercase tracking-wide text-amber-900 dark:border-amber-700 dark:bg-amber-900/50 dark:text-amber-200">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Username</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">State</th>
                      <th className="px-4 py-3">Project</th>
                      <th className="px-4 py-3">Requested By</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingApprovals.map((approval) => {
                      const approvalUser = approval.user;
                      const roleName = approvalUser.role?.name ?? "Unknown";
                      const roleLabel = formatRoleNameForDisplay(roleName);
                      const stateLabel = approvalUser.state?.name ?? (approvalUser.stateId ? stateMap.get(approvalUser.stateId) : undefined) ?? "-";
                      let projectLabel = "-";
                      if (approvalUser.project && typeof approvalUser.project === 'object' && 'projectName' in approvalUser.project && approvalUser.project.projectName) {
                        projectLabel = approvalUser.project.projectName;
                      } else if (approvalUser.projectId) {
                        const mappedProject = projectMap.get(approvalUser.projectId);
                        if (mappedProject) {
                          projectLabel = mappedProject;
                        }
                      }
                      return (
                        <tr key={approval.id} className="border-t border-amber-300 bg-white dark:border-amber-700 dark:bg-black/50">
                          <td className="px-4 py-3 text-sm font-medium">{approvalUser.firstName} {approvalUser.lastName}</td>
                          <td className="px-4 py-3 text-sm text-neutral-600 dark:text-neutral-300">{approvalUser.username}</td>
                          <td className="px-4 py-3 text-sm">
                            <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
                              {roleLabel}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm text-neutral-600 dark:text-neutral-300">
                            {stateLabel === "-" ? "-" : toTitleCase(stateLabel)}
                          </td>
                          <td className="px-4 py-3 text-sm text-neutral-600 dark:text-neutral-300">
                            {projectLabel === "-" ? "-" : toTitleCase(projectLabel)}
                          </td>
                          <td className="px-4 py-3 text-sm text-neutral-600 dark:text-neutral-300">
                            {approval.requestedBy.firstName} {approval.requestedBy.lastName}
                          </td>
                          <td className="px-4 py-3 text-sm">
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="secondary"
                                onClick={() => setApproveModal({ isOpen: true, approvalId: approval.id, username: approvalUser.username })}
                              >
                                Approve
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setRejectModal({ isOpen: true, approvalId: approval.id, username: approvalUser.username, comments: "" })}
                              >
                                Reject
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-8 text-sm text-amber-700 dark:text-amber-300">
                <p className="mb-2">No pending approvals at this time.</p>
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Users waiting for approval will appear here.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="rounded-[28px] border border-black/10 bg-white shadow-[0_14px_30px_-26px_rgba(0,0,0,0.35)] dark:border-white/10 dark:bg-black/70">
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold">Users table</h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-300">
              {usersQuery.isLoading ? "Loading users..." : "Latest users in your scope"}
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-t border-black/5 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500 dark:border-white/10 dark:bg-neutral-900/50 dark:text-neutral-400">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Status</th>
                {user?.role === RoleName.SuperUser ? <th className="px-4 py-3">Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr>
                  <td
                    colSpan={user?.role === RoleName.SuperUser ? 7 : 6}
                    className="px-4 py-6 text-center text-sm text-neutral-500"
                  >
                    No users found yet.
                  </td>
                </tr>
              ) : (
                users.map(renderTableRow)
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete User Modal */}
      <ConfirmModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, userId: "", username: "" })}
        onConfirm={() => {
          deleteMutation.mutate(deleteModal.userId);
          setDeleteModal({ isOpen: false, userId: "", username: "" });
        }}
        title="Delete User"
        message={`Are you sure you want to delete user "${deleteModal.username}"? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />

      {/* Approve User Modal */}
      <ConfirmModal
        isOpen={approveModal.isOpen}
        onClose={() => setApproveModal({ isOpen: false, approvalId: "", username: "" })}
        onConfirm={async () => {
          try {
            await approveUser(approveModal.approvalId);
            setToast({ message: "User approved successfully", tone: "success" });
            queryClient.invalidateQueries({ queryKey: ["pending-approvals"] });
            queryClient.invalidateQueries({ queryKey: ["users"] });
            setApproveModal({ isOpen: false, approvalId: "", username: "" });
          } catch (error: any) {
            const errorMessage = error?.response?.data?.message || error?.message || "Failed to approve user";
            setToast({ message: errorMessage, tone: "error" });
          }
        }}
        title="Approve User"
        message={`Are you sure you want to approve user "${approveModal.username}"?`}
        confirmText="Approve"
        cancelText="Cancel"
        variant="info"
      />

      {/* Reject User Modal */}
      <PromptModal
        isOpen={rejectModal.isOpen}
        onClose={() => setRejectModal({ isOpen: false, approvalId: "", username: "", comments: "" })}
        onConfirm={async (comments) => {
          try {
            await rejectUser(rejectModal.approvalId, comments);
            setToast({ message: "User rejected", tone: "info" });
            queryClient.invalidateQueries({ queryKey: ["pending-approvals"] });
            queryClient.invalidateQueries({ queryKey: ["users"] });
            setRejectModal({ isOpen: false, approvalId: "", username: "", comments: "" });
          } catch (error: any) {
            const errorMessage = error?.response?.data?.message || error?.message || "Failed to reject user";
            setToast({ message: errorMessage, tone: "error" });
          }
        }}
        title="Reject User"
        message={`Please provide a reason for rejecting user "${rejectModal.username}":`}
        placeholder="Enter rejection reason..."
        confirmText="Reject"
        cancelText="Cancel"
        variant="warning"
        required={true}
      />

      {/* Sync Missing Approvals Modal */}
      <ConfirmModal
        isOpen={syncModal}
        onClose={() => setSyncModal(false)}
        onConfirm={async () => {
          try {
            const result = await syncMissingApprovalRequests();
            setToast({ 
              message: `Sync completed: ${result.created} approval requests created, ${result.failed} failed`, 
              tone: result.failed > 0 ? "error" : "success" 
            });
            queryClient.invalidateQueries({ queryKey: ["pending-approvals"] });
            queryClient.invalidateQueries({ queryKey: ["users"] });
            setSyncModal(false);
          } catch (error: any) {
            const errorMessage = error?.response?.data?.message || error?.message || "Failed to sync approval requests";
            setToast({ message: errorMessage, tone: "error" });
          }
        }}
        title="Sync Missing Approvals"
        message="This will create approval requests for all users that need approval but don't have pending requests. Continue?"
        confirmText="Sync"
        cancelText="Cancel"
        variant="info"
      />
    </div>
  );
}

