import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Seo } from "@/components/seo/Seo";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { Toggle } from "@/components/ui/Toggle";
import { Toast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { RoleName } from "@/types/roles";
import { isSuperUser, isDistrictManager, isProjectManager, isProjectHead } from "@/utils/roleUtils";
import { listStates } from "@/api/states";
import { listDistricts } from "@/api/districts";
import { listRightOfWaySurveys, updateRightOfWaySurvey, type RightOfWaySurvey, type UpdateRightOfWaySurveyDto } from "@/api/surveys";
import { listUsers } from "@/api/users";

export default function RightOfWaySurveyApprovalPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [stateId, setStateId] = useState<string>("");
  const [districtId, setDistrictId] = useState<string>("");
  const [supervisorFilter, setSupervisorFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [selectedSurvey, setSelectedSurvey] = useState<RightOfWaySurvey | null>(null);
  const [comments, setComments] = useState<string>("");
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [editFormData, setEditFormData] = useState<Partial<RightOfWaySurvey>>({});
  const [showProjectHeadConfirm, setShowProjectHeadConfirm] = useState<boolean>(false);

  // Helper function to update editFormData.surveyData
  const updateSurveyDataField = (field: string, value: any) => {
    setEditFormData(prev => ({
      ...prev,
      surveyData: {
        ...(prev.surveyData || {}),
        [field]: value
      } as any
    }));
  };

  // Helper function to get current value from editFormData or selectedSurvey
  const getFieldValue = (field: string, defaultValue: any = "") => {
    if (isEditing && editFormData.surveyData) {
      const surveyData = editFormData.surveyData as Record<string, any>;
      if (field in surveyData) {
        return surveyData[field] ?? defaultValue;
      }
    }
    const surveyData = selectedSurvey?.surveyData as Record<string, any> | undefined;
    return surveyData?.[field] ?? defaultValue;
  };

  // Helper function to get top-level field value
  const getTopLevelFieldValue = (field: keyof RightOfWaySurvey, defaultValue: any = "") => {
    if (isEditing && editFormData && field in editFormData) {
      return editFormData[field] ?? defaultValue;
    }
    return selectedSurvey?.[field] ?? defaultValue;
  };

  const isStateLocked = Boolean(user?.stateId) && !isSuperUser(user?.role);
  const effectiveStateId = isStateLocked ? user?.stateId ?? stateId : stateId;
  
  // Project Managers and Project Heads can see surveys across states if no state is selected
  // District Managers need a state to be selected
  const requiresStateFilter = isDistrictManager(user?.role) && !isSuperUser(user?.role);
  const queryEnabled = requiresStateFilter ? Boolean(effectiveStateId) : true;

  const statesQuery = useQuery({
    queryKey: ["states"],
    queryFn: listStates
  });

  const districtsQuery = useQuery({
    queryKey: ["districts", effectiveStateId ?? "none"],
    queryFn: () => listDistricts(effectiveStateId || undefined),
    enabled: Boolean(effectiveStateId)
  });

  // Fetch supervisors for filter (only for District Managers)
  const supervisorsQuery = useQuery({
    queryKey: ["supervisors-for-filter", effectiveStateId ?? "none"],
    queryFn: listUsers,
    enabled: isDistrictManager(user?.role) && Boolean(effectiveStateId)
  });

  // Fetch surveys based on role and filters
  const surveysQuery = useQuery({
    queryKey: ["row-surveys-for-approval", effectiveStateId ?? "none", districtId ?? "all", supervisorFilter ?? "all", statusFilter ?? "all"],
    queryFn: async () => {
      const result = await listRightOfWaySurveys(effectiveStateId || undefined, districtId || undefined);
      return result;
    },
    enabled: queryEnabled,
    retry: 1,
    refetchInterval: 5000 // Refetch every 5 seconds to catch new submissions
  });

  // Filter surveys for approval (pending approval)
  const filteredSurveys = useMemo(() => {
    let surveys = surveysQuery.data || [];
    
    console.log("[RightOfWaySurveyApprovalPage] Initial surveys from API:", surveys.length);
    if (surveys.length > 0) {
      console.log("[RightOfWaySurveyApprovalPage] First survey data:", {
        id: surveys[0].id,
        status: surveys[0].status,
        statusType: typeof surveys[0].status,
        districtManagerApproved: surveys[0].districtManagerApproved,
        districtManagerApprovedType: typeof surveys[0].districtManagerApproved,
        districtManagerVerifiedById: surveys[0].districtManagerVerifiedById
      });
    }
    
    // Filter by supervisor (for District Managers)
    if (isDistrictManager(user?.role) && supervisorFilter) {
      const beforeSupervisor = surveys.length;
      surveys = surveys.filter(s => s.createdById === supervisorFilter);
      console.log("[RightOfWaySurveyApprovalPage] After supervisor filter:", beforeSupervisor, "->", surveys.length);
    }
    
    // Role-based filtering for PENDING approval surveys
    if (isDistrictManager(user?.role)) {
      // District Managers see:
      // 1. Surveys submitted by supervisors that they haven't approved yet (SUBMITTED status, not approved by current user)
      // 2. Rejected surveys that need to be edited and resubmitted
      const beforeFilter = surveys.length;
      surveys = surveys.filter(s => {
        const statusUpper = s.status?.toUpperCase();
        
        // Show rejected surveys (for editing)
        if (statusUpper === "REJECTED") {
          return true;
        }
        
        // Show SUBMITTED or DRAFT surveys that haven't been approved by CURRENT USER yet
        // DRAFT surveys are created by supervisors and need to be reviewed
        // Handle case where districtManagerApproved might be undefined/null (treat as false)
        const isSubmitted = statusUpper === "SUBMITTED";
        const isDraft = statusUpper === "DRAFT";
        const isApproved = s.districtManagerApproved === true;
        const notApproved = !isApproved; // false, undefined, null all mean not approved
        const shouldShow = (isSubmitted || isDraft) && notApproved;
        
        // Log why survey is filtered out (only if it's SUBMITTED or DRAFT but not showing)
        if ((isSubmitted || isDraft) && !shouldShow) {
          console.log("[RightOfWaySurveyApprovalPage] Survey filtered out:", {
            id: s.id,
            status: s.status,
            statusUpper,
            isSubmitted,
            isDraft,
            districtManagerApproved: s.districtManagerApproved,
            notApproved,
            reason: s.districtManagerApproved ? "Already approved" : "Not approved but filtered"
          });
        }
        
        if (isSubmitted || isDraft) {
          console.log("[RightOfWaySurveyApprovalPage] Survey check (SUBMITTED/DRAFT):", {
            id: s.id,
            status: s.status,
            statusUpper,
            isSubmitted,
            isDraft,
            districtManagerApproved: s.districtManagerApproved,
            notApproved,
            shouldShow
          });
        }
        
        return shouldShow;
      });
      
      console.log("[RightOfWaySurveyApprovalPage] After DM filter:", beforeFilter, "->", surveys.length);
      
      // Log if all surveys were filtered out - this helps debug why surveys aren't visible
      if (beforeFilter > 0 && surveys.length === 0) {
        console.log("[RightOfWaySurveyApprovalPage] All surveys filtered out. Checking why...");
        if (surveysQuery.data && surveysQuery.data.length > 0) {
          const sample = surveysQuery.data[0];
          console.log("[RightOfWaySurveyApprovalPage] Sample survey from API:", {
            id: sample.id,
            status: sample.status,
            statusUpper: sample.status?.toUpperCase(),
            districtManagerApproved: sample.districtManagerApproved,
            districtManagerVerifiedById: sample.districtManagerVerifiedById,
            isSubmitted: sample.status?.toUpperCase() === "SUBMITTED",
            isDraft: sample.status?.toUpperCase() === "DRAFT",
            notApproved: sample.districtManagerApproved === false || sample.districtManagerApproved === undefined || sample.districtManagerApproved === null,
            shouldShow: (sample.status?.toUpperCase() === "SUBMITTED" || sample.status?.toUpperCase() === "DRAFT") && (sample.districtManagerApproved === false || sample.districtManagerApproved === undefined || sample.districtManagerApproved === null)
          });
        }
      }
    } else if (isProjectManager(user?.role)) {
      // Project Managers see surveys approved by District Managers that they haven't approved yet
      const beforePMFilter = surveys.length;
      console.log("[RightOfWaySurveyApprovalPage] PM Filter - Initial surveys:", beforePMFilter);
      
      surveys = surveys.filter(s => {
        const isDMApproved = s.districtManagerApproved === true;
        const isNotPMApproved = s.projectManagerApproved !== true; // false, undefined, null all mean not approved
        const hasValidStatus = s.status?.toUpperCase() === "SUBMITTED" || s.status?.toUpperCase() === "VERIFIED";
        const shouldShow = isDMApproved && isNotPMApproved && hasValidStatus;
        
        if (isDMApproved) {
          console.log("[RightOfWaySurveyApprovalPage] PM Filter - DM-approved survey check:", {
            id: s.id,
            status: s.status,
            districtManagerApproved: s.districtManagerApproved,
            projectManagerApproved: s.projectManagerApproved,
            isNotPMApproved,
            hasValidStatus,
            shouldShow
          });
        }
        
        return shouldShow;
      });
      
      console.log("[RightOfWaySurveyApprovalPage] PM Filter - After filter:", beforePMFilter, "->", surveys.length);
      
      if (beforePMFilter > 0 && surveys.length === 0) {
        console.log("[RightOfWaySurveyApprovalPage] PM Filter - All surveys filtered out. Sample survey:", {
          sample: surveysQuery.data?.[0] ? {
            id: surveysQuery.data[0].id,
            status: surveysQuery.data[0].status,
            districtManagerApproved: surveysQuery.data[0].districtManagerApproved,
            projectManagerApproved: surveysQuery.data[0].projectManagerApproved
          } : null
        });
      }
    } else if (isProjectHead(user?.role)) {
      // Project Heads see surveys approved by Project Managers that they haven't approved yet
      surveys = surveys.filter(s => 
        s.projectManagerApproved && // Must be PM-approved
        !s.projectHeadApproved && // Not yet approved by CURRENT USER
        s.status === "VERIFIED"
      );
    }
    
    // Apply approval status filter (pending/approved) AFTER role-based filtering
    // Note: For District Managers, role-based filter already shows pending surveys
    // So statusFilter "pending" should not filter further, only "approved" should
    const beforeStatusFilter = surveys.length;
    if (statusFilter === "pending") {
      if (isDistrictManager(user?.role)) {
        // Already filtered to show pending, just ensure we're not showing approved ones
        // Keep surveys where districtManagerApproved is NOT true (false, undefined, null)
        surveys = surveys.filter(s => s.districtManagerApproved !== true || s.status?.toUpperCase() === "REJECTED");
      } else if (isProjectManager(user?.role)) {
        surveys = surveys.filter(s => s.districtManagerApproved && !s.projectManagerApproved);
      } else if (isProjectHead(user?.role)) {
        surveys = surveys.filter(s => s.projectManagerApproved && !s.projectHeadApproved);
      }
      console.log("[RightOfWaySurveyApprovalPage] After status filter (pending):", beforeStatusFilter, "->", surveys.length);
    } else if (statusFilter === "approved") {
      if (isDistrictManager(user?.role)) {
        surveys = surveys.filter(s => s.districtManagerApproved === true);
      } else if (isProjectManager(user?.role)) {
        surveys = surveys.filter(s => s.projectManagerApproved === true);
      } else if (isProjectHead(user?.role)) {
        surveys = surveys.filter(s => s.projectHeadApproved === true);
      }
      console.log("[RightOfWaySurveyApprovalPage] After status filter (approved):", beforeStatusFilter, "->", surveys.length);
    }
    // If statusFilter is empty ("All"), show all surveys that passed role-based filtering
    
    console.log("[RightOfWaySurveyApprovalPage] Final filtered surveys count:", surveys.length);
    if (surveys.length === 0 && surveysQuery.data && surveysQuery.data.length > 0) {
      console.log("[RightOfWaySurveyApprovalPage] ⚠️ WARNING: All surveys filtered out! Status filter:", statusFilter);
      console.log("[RightOfWaySurveyApprovalPage] Sample survey details:", {
        status: surveysQuery.data[0].status,
        districtManagerApproved: surveysQuery.data[0].districtManagerApproved,
        districtManagerVerifiedById: surveysQuery.data[0].districtManagerVerifiedById
      });
    }
    
    return surveys;
  }, [surveysQuery.data, user?.role, user?.id, supervisorFilter, statusFilter]);

  // Filter surveys that have been approved by current user's role
  const approvedSurveys = useMemo(() => {
    let surveys = surveysQuery.data || [];
    
    // Filter by supervisor (for District Managers)
    if (isDistrictManager(user?.role) && supervisorFilter) {
      surveys = surveys.filter(s => s.createdById === supervisorFilter);
    }
    
    // Role-based filtering for APPROVED surveys
    if (isDistrictManager(user?.role)) {
      // District Managers see surveys they have approved
      surveys = surveys.filter(s => s.districtManagerApproved);
    } else if (isProjectManager(user?.role)) {
      // Project Managers see surveys they have approved
      surveys = surveys.filter(s => s.projectManagerApproved);
    } else if (isProjectHead(user?.role)) {
      // Project Heads see surveys they have approved
      surveys = surveys.filter(s => s.projectHeadApproved);
    } else {
      // For other roles, show no approved surveys
      surveys = [];
    }
    
    return surveys;
  }, [surveysQuery.data, user?.role, user?.id, supervisorFilter]);

  const approveMutation = useMutation({
    mutationFn: ({ id, comments: approvalComments }: { id: string; comments?: string }) => {
      console.log("[RightOfWaySurveyApprovalPage] ========== APPROVE MUTATION CALLED ==========");
      console.log("[RightOfWaySurveyApprovalPage] User role:", user?.role);
      console.log("[RightOfWaySurveyApprovalPage] Survey ID:", id);
      console.log("[RightOfWaySurveyApprovalPage] Comments:", approvalComments);
      
      // Build the update DTO with all approval details
      // Note: Backend will validate and set these fields based on authenticated user's role for security
      const updateDto: UpdateRightOfWaySurveyDto = {
        status: "VERIFIED"
      };
      
      // Add role-specific approval fields (backend will validate these match the authenticated user)
      if (isDistrictManager(user?.role)) {
        updateDto.districtManagerApproved = true;
        updateDto.districtManagerVerifiedById = user.id;
        if (approvalComments) {
          updateDto.districtManagerComments = approvalComments;
        }
      } else if (isProjectManager(user?.role)) {
        updateDto.projectManagerApproved = true;
        updateDto.projectManagerVerifiedById = user.id;
        if (approvalComments) {
          updateDto.projectManagerComments = approvalComments;
        }
      } else if (isProjectHead(user?.role)) {
        updateDto.projectHeadApproved = true;
        updateDto.projectHeadVerifiedById = user.id;
        if (approvalComments) {
          updateDto.projectHeadComments = approvalComments;
        }
      }
      
      console.log("[RightOfWaySurveyApprovalPage] Approval DTO prepared with all details:", {
        status: updateDto.status,
        role: user?.role,
        userId: user?.id,
        districtManagerApproved: updateDto.districtManagerApproved,
        districtManagerVerifiedById: updateDto.districtManagerVerifiedById,
        projectManagerApproved: updateDto.projectManagerApproved,
        projectManagerVerifiedById: updateDto.projectManagerVerifiedById,
        projectHeadApproved: updateDto.projectHeadApproved,
        projectHeadVerifiedById: updateDto.projectHeadVerifiedById,
        hasComments: !!approvalComments,
        districtManagerComments: updateDto.districtManagerComments ? "present" : "none",
        projectManagerComments: updateDto.projectManagerComments ? "present" : "none",
        projectHeadComments: updateDto.projectHeadComments ? "present" : "none"
      });
      
      console.log("[RightOfWaySurveyApprovalPage] Update DTO:", updateDto);
      
      console.log("[RightOfWaySurveyApprovalPage] About to call updateRightOfWaySurvey API...");
      console.log("[RightOfWaySurveyApprovalPage] API call params:", {
        id,
        updateDto: JSON.stringify(updateDto, null, 2)
      });
      
      return updateRightOfWaySurvey(id, updateDto).then(result => {
        console.log("[RightOfWaySurveyApprovalPage] ========== ✅ API CALL SUCCESS ==========");
        console.log("[RightOfWaySurveyApprovalPage] API Response received:", {
          surveyId: result.id,
          status: result.status,
          districtManagerApproved: result.districtManagerApproved,
          districtManagerVerifiedById: result.districtManagerVerifiedById,
          projectManagerApproved: result.projectManagerApproved,
          projectManagerVerifiedById: result.projectManagerVerifiedById,
          projectHeadApproved: result.projectHeadApproved,
          projectHeadVerifiedById: result.projectHeadVerifiedById
        });
        return result;
      }).catch(error => {
        console.error("[RightOfWaySurveyApprovalPage] ========== ❌ API CALL FAILURE ==========");
        console.error("[RightOfWaySurveyApprovalPage] Error type:", error?.constructor?.name);
        console.error("[RightOfWaySurveyApprovalPage] Error message:", error?.message);
        console.error("[RightOfWaySurveyApprovalPage] Error response:", error?.response);
        console.error("[RightOfWaySurveyApprovalPage] Error status:", error?.response?.status);
        console.error("[RightOfWaySurveyApprovalPage] Error data:", error?.response?.data);
        console.error("[RightOfWaySurveyApprovalPage] Full error:", error);
        throw error;
      });
    },
    onSuccess: async (data) => {
      console.log("[RightOfWaySurveyApprovalPage] ========== APPROVAL SUCCESS HANDLER START ==========");
      console.log("[RightOfWaySurveyApprovalPage] Approved survey from API:", {
        id: data.id,
        status: data.status,
        districtManagerApproved: data.districtManagerApproved,
        districtManagerVerifiedById: data.districtManagerVerifiedById,
        projectManagerApproved: data.projectManagerApproved,
        projectHeadApproved: data.projectHeadApproved
      });
      
      // If Project Head approves, invalidate master data first
      if (isProjectHead(user?.role)) {
        await queryClient.invalidateQueries({ queryKey: ["master-data"] });
      }
      
      // Close the modal first
      setSelectedSurvey(null);
      setComments("");
      setIsEditing(false);
      setEditFormData({});
      
      // Get current query key parameters from the query
      const currentQueryKey = surveysQuery.queryKey;
      console.log("[RightOfWaySurveyApprovalPage] Current query key:", currentQueryKey);
      
      // AGGRESSIVE CACHE CLEARING: Remove ALL queries matching the pattern
      queryClient.removeQueries({ 
        queryKey: ["surveys-for-approval"],
        exact: false
      });
      queryClient.removeQueries({ 
        queryKey: ["right-of-way-surveys"],
        exact: false
      });
      queryClient.removeQueries({ 
        queryKey: ["supervisor-surveys"],
        exact: false
      });
      
      // Invalidate ALL related queries (use exact: false to match all variations)
      await queryClient.invalidateQueries({ 
        queryKey: ["surveys-for-approval"],
        exact: false,
        refetchType: 'active'
      });
      await queryClient.invalidateQueries({ 
        queryKey: ["right-of-way-surveys"],
        exact: false,
        refetchType: 'active'
      });
      await queryClient.invalidateQueries({ 
        queryKey: ["supervisor-surveys"],
        exact: false,
        refetchType: 'active'
      });
      
      // Small delay to ensure cache is cleared
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Force a fresh refetch - this will fetch new data from the server
      // Use cancelRefetch to cancel any in-flight requests and start fresh
      console.log("[RightOfWaySurveyApprovalPage] Starting refetch...");
      const refetchResult = await surveysQuery.refetch({ cancelRefetch: true });
      
      // Log for debugging
      console.log("[RightOfWaySurveyApprovalPage] ========== AFTER APPROVAL REFETCH ==========");
      const approvedSurvey = refetchResult.data?.find((s: RightOfWaySurvey) => s.id === data.id);
      console.log("[RightOfWaySurveyApprovalPage] Refetch result:", {
        dataLength: refetchResult.data?.length || 0,
        approvedSurvey: approvedSurvey ? {
          id: approvedSurvey.id,
          status: approvedSurvey.status,
          districtManagerApproved: approvedSurvey.districtManagerApproved,
          districtManagerVerifiedById: approvedSurvey.districtManagerVerifiedById,
          projectManagerApproved: approvedSurvey.projectManagerApproved,
          projectManagerVerifiedById: approvedSurvey.projectManagerVerifiedById,
          projectHeadApproved: approvedSurvey.projectHeadApproved,
          projectHeadVerifiedById: approvedSurvey.projectHeadVerifiedById
        } : null,
        currentUserId: user?.id,
        currentUserRole: user?.role
      });
      
      // Additional delay to ensure React state updates and UI re-renders
      await new Promise(resolve => setTimeout(resolve, 300));
      
      // Show success message
      if (isProjectHead(user?.role)) {
        setToast({ message: "Survey approved successfully and Master Data has been updated.", tone: "success" });
      } else if (isProjectManager(user?.role)) {
        setToast({ message: "Survey approved successfully. It will now be visible to Project Head for final approval.", tone: "success" });
      } else {
        setToast({ message: "Survey approved successfully. It will now be visible to Project Manager for approval.", tone: "success" });
      }
      
      // Force a second refetch after a short delay to ensure UI updates
      setTimeout(async () => {
        console.log("[RightOfWaySurveyApprovalPage] Force second refetch after delay...");
        await surveysQuery.refetch({ cancelRefetch: true });
        console.log("[RightOfWaySurveyApprovalPage] Second refetch completed");
      }, 500);
    },
    onError: () => {
      setToast({ message: "Failed to approve survey. Please try again.", tone: "error" });
    }
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, comments: rejectionComments }: { id: string; comments: string }) => {
      // Build the update DTO with only allowed fields (no stateId, districtId, masterId, etc.)
      const updateDto: any = {
        status: "REJECTED"
      };
      
      // Add role-specific comments
      if (isDistrictManager(user?.role)) {
        updateDto.districtManagerComments = rejectionComments;
      }
      if (isProjectManager(user?.role)) {
        updateDto.projectManagerComments = rejectionComments;
      }
      if (isProjectHead(user?.role)) {
        updateDto.projectHeadComments = rejectionComments;
      }
      
      return updateRightOfWaySurvey(id, updateDto);
    },
    onSuccess: async () => {
      // Invalidate and refetch queries immediately
      await queryClient.invalidateQueries({ queryKey: ["surveys-for-approval"] });
      await queryClient.invalidateQueries({ queryKey: ["supervisor-surveys"] });
      await queryClient.invalidateQueries({ queryKey: ["right-of-way-surveys"] });
      
      // Refetch immediately to update the UI
      await surveysQuery.refetch();
      
      setToast({ 
        message: isProjectHead(user?.role) || isProjectManager(user?.role) 
          ? "Survey rejected. It will be sent back to District Manager for editing." 
          : "Survey rejected.", 
        tone: "info" 
      });
      setSelectedSurvey(null);
      setComments("");
      setIsEditing(false);
      setEditFormData({});
    },
    onError: () => {
      setToast({ message: "Failed to reject survey. Please try again.", tone: "error" });
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: any }) =>
      updateRightOfWaySurvey(id, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["surveys-for-approval"] });
      queryClient.invalidateQueries({ queryKey: ["right-of-way-surveys"] });
      setToast({ message: "Survey updated successfully.", tone: "success" });
      setIsEditing(false);
      setEditFormData({});
      // Refresh selected survey
      if (selectedSurvey) {
        surveysQuery.refetch();
      }
    },
    onError: () => {
      setToast({ message: "Failed to update survey. Please try again.", tone: "error" });
    }
  });

  useEffect(() => {
    if (user?.stateId) {
      setStateId(user.stateId);
    }
  }, [user?.stateId]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const canApprove = isDistrictManager(user?.role) || 
                     isProjectManager(user?.role) || 
                     isProjectHead(user?.role);

  if (!canApprove) {
    return (
      <div className="space-y-6">
        <Seo title="Survey Approval" description="Approve and review surveys." />
        <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            This page is only accessible to District Managers, Project Managers, and Project Heads.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast ? <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <Seo title="Survey Approval" description="Approve and review survey submissions." />
      
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Right of Way Survey Approval</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Review and approve survey submissions.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
        <h2 className="text-lg font-semibold mb-4">Filters</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <label className="text-sm font-medium text-black dark:text-white">State</label>
            <select
              className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
              value={stateId}
              onChange={(e) => {
                setStateId(e.target.value);
                setDistrictId("");
              }}
              disabled={isStateLocked}
            >
              <option value="">Select a state</option>
              {statesQuery.data?.map((state) => (
                <option key={state.id} value={state.id}>
                  {state.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-black dark:text-white">District</label>
            <select
              className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
              value={districtId}
              onChange={(e) => setDistrictId(e.target.value)}
              disabled={!stateId}
            >
              <option value="">All districts</option>
              {districtsQuery.data?.map((district) => (
                <option key={district.id} value={district.id}>
                  {district.name}
                </option>
              ))}
            </select>
          </div>
          {isDistrictManager(user?.role) && (
            <div className="space-y-1">
              <label className="text-sm font-medium text-black dark:text-white">Supervisor</label>
              <select
                className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                value={supervisorFilter}
                onChange={(e) => setSupervisorFilter(e.target.value)}
              >
                <option value="">All supervisors</option>
                {supervisorsQuery.data?.filter(u => u.role?.name === RoleName.Supervisor).map((supervisor) => (
                  <option key={supervisor.id} value={supervisor.id}>
                    {supervisor.firstName} {supervisor.lastName}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="space-y-1">
            <label className="text-sm font-medium text-black dark:text-white">Approval Status</label>
            <select
              className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
            </select>
          </div>
        </div>
      </div>

      {/* Surveys Pending Approval */}
      <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
        <h2 className="text-lg font-semibold mb-4">
          Surveys Pending Approval ({filteredSurveys.length})
        </h2>
        {surveysQuery.isLoading ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-300">Loading surveys...</p>
        ) : !queryEnabled ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Please select a state to view surveys.
          </p>
        ) : surveysQuery.data && surveysQuery.data.length === 0 ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            No surveys found. {isProjectManager(user?.role) && "Make sure District Managers have approved some surveys first."}
          </p>
        ) : filteredSurveys.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSurveys.map((survey) => {
              // Get ROW information from surveyData or master relation
              const spanId = survey.master?.spanId || survey.surveyData?.spanId || "N/A";
              const trenchId = survey.master?.trenchId || survey.surveyData?.trenchId || "N/A";
              const fromGpName = survey.master?.fromGpName || survey.surveyData?.fromGpName || "N/A";
              const toGpName = survey.master?.toGpName || survey.surveyData?.toGpName || "N/A";
              const stateName = survey.surveyData?.stateName || survey.master?.state?.name || "N/A";
              const districtName = survey.surveyData?.districtName || survey.master?.district?.name || "N/A";
              const contactName = survey.contactName || "N/A";
              const contactPhone = survey.contactPhone || "N/A";
              
              return (
                <div
                  key={survey.id}
                  className="border border-black/10 dark:border-white/10 rounded-xl p-4 bg-neutral-50 dark:bg-neutral-900"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Span ID</span>
                      <span className="text-sm font-medium">{spanId}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Trench ID</span>
                      <span className="text-sm font-medium">{trenchId}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">State</span>
                      <span className="text-sm">{stateName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">District</span>
                      <span className="text-sm">{districtName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">From GP</span>
                      <span className="text-sm">{fromGpName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">To GP</span>
                      <span className="text-sm">{toGpName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Contact</span>
                      <span className="text-sm">{contactName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Phone</span>
                      <span className="text-sm">{contactPhone}</span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-black/10 dark:border-white/10">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Approval Status</span>
                      <span className={`text-xs px-2 py-1 rounded font-medium ${
                        (() => {
                          // Check if CURRENT USER has approved using boolean fields (explicit true check)
                          if (isDistrictManager(user?.role)) {
                            return survey.districtManagerApproved === true;
                          } else if (isProjectManager(user?.role)) {
                            return survey.projectManagerApproved === true;
                          } else if (isProjectHead(user?.role)) {
                            return survey.projectHeadApproved === true;
                          }
                          return false;
                        })()
                          ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
                          : "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200"
                      }`}>
                        {(() => {
                          // Check if CURRENT USER has approved using boolean fields (explicit true check)
                          if (isDistrictManager(user?.role)) {
                            return survey.districtManagerApproved === true ? "Approved" : "Pending";
                          } else if (isProjectManager(user?.role)) {
                            return survey.projectManagerApproved === true ? "Approved" : "Pending";
                          } else if (isProjectHead(user?.role)) {
                            return survey.projectHeadApproved === true ? "Approved" : "Pending";
                          }
                          return "Pending";
                        })()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Status</span>
                      <span className={`text-xs px-2 py-1 rounded font-medium ${
                        survey.status?.toUpperCase() === "SUBMITTED" ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200" :
                        survey.status?.toUpperCase() === "REJECTED" ? "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200" :
                        "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200"
                      }`}>
                        {survey.status ? survey.status.charAt(0).toUpperCase() + survey.status.slice(1).toLowerCase() : "N/A"}
                      </span>
                    </div>
                    {survey.submittedAt && (
                      <p className="text-xs text-neutral-500">
                        Submitted: {new Date(survey.submittedAt).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 pt-4 border-t border-black/10 dark:border-white/10">
                    <Button 
                      variant="secondary" 
                      className="w-full"
                      onClick={() => setSelectedSurvey(survey)}
                    >
                      Review & Approve
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-neutral-600 dark:text-neutral-300">No surveys pending approval.</p>
        )}
      </div>

      {/* Approved Surveys Section - Only shows surveys approved by current user */}
      {(() => {
        const approvedByCurrentUser = surveysQuery.data?.filter((survey) => {
          if (isDistrictManager(user?.role)) {
            return survey.districtManagerApproved;
          } else if (isProjectManager(user?.role)) {
            return survey.projectManagerApproved;
          } else if (isProjectHead(user?.role)) {
            return survey.projectHeadApproved;
          }
          return false;
        }) || [];
        
        return approvedByCurrentUser.length > 0 ? (
          <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
            <h2 className="text-lg font-semibold mb-4">
              Approved Surveys ({approvedByCurrentUser.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {approvedByCurrentUser.map((survey) => {
              // Get ROW information from surveyData or master relation
              const spanId = survey.master?.spanId || survey.surveyData?.spanId || "N/A";
              const trenchId = survey.master?.trenchId || survey.surveyData?.trenchId || "N/A";
              const fromGpName = survey.master?.fromGpName || survey.surveyData?.fromGpName || "N/A";
              const toGpName = survey.master?.toGpName || survey.surveyData?.toGpName || "N/A";
              const stateName = survey.surveyData?.stateName || survey.master?.state?.name || "N/A";
              const districtName = survey.surveyData?.districtName || survey.master?.district?.name || "N/A";
              const contactName = survey.contactName || "N/A";
              const contactPhone = survey.contactPhone || "N/A";
              
              return (
                <div
                  key={survey.id}
                  className="border border-black/10 dark:border-white/10 rounded-xl p-4 bg-neutral-50 dark:bg-neutral-900 hover:shadow-md transition-shadow"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Span ID</span>
                      <span className="text-sm font-medium">{spanId}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Trench ID</span>
                      <span className="text-sm font-medium">{trenchId}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">State</span>
                      <span className="text-sm">{stateName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">District</span>
                      <span className="text-sm">{districtName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">From GP</span>
                      <span className="text-sm">{fromGpName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">To GP</span>
                      <span className="text-sm">{toGpName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Contact</span>
                      <span className="text-sm">{contactName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Phone</span>
                      <span className="text-sm">{contactPhone}</span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-black/10 dark:border-white/10">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Status</span>
                      <span className={`text-xs px-2 py-1 rounded capitalize ${
                        survey.status === "VERIFIED" ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200" :
                        survey.status === "SUBMITTED" ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200" :
                        survey.status === "REJECTED" ? "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200" :
                        "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200"
                      }`}>
                        {survey.status.toLowerCase()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Approval Status</span>
                      <span className={`text-xs px-2 py-1 rounded font-medium ${
                        (() => {
                          // Check if CURRENT USER has approved (not just any user of that role)
                          if (isDistrictManager(user?.role)) {
                            return survey.districtManagerVerifiedById === user?.id;
                          } else if (isProjectManager(user?.role)) {
                            return survey.projectManagerVerifiedById === user?.id;
                          } else if (isProjectHead(user?.role)) {
                            return survey.projectHeadVerifiedById === user?.id;
                          }
                          return false;
                        })()
                          ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
                          : "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200"
                      }`}>
                        {(() => {
                          // Check if CURRENT USER has approved (not just any user of that role)
                          if (isDistrictManager(user?.role)) {
                            return survey.districtManagerVerifiedById === user?.id ? "Approved" : "Pending";
                          } else if (isProjectManager(user?.role)) {
                            return survey.projectManagerVerifiedById === user?.id ? "Approved" : "Pending";
                          } else if (isProjectHead(user?.role)) {
                            return survey.projectHeadVerifiedById === user?.id ? "Approved" : "Pending";
                          }
                          return "Pending";
                        })()}
                      </span>
                    </div>
                    <Button 
                      variant="secondary" 
                      size="sm" 
                      className="w-full mt-2"
                      onClick={() => setSelectedSurvey(survey)}
                    >
                      View Details
                    </Button>
                  </div>
                </div>
              );
              })}
            </div>
          </div>
        ) : null;
      })()}

      {/* Approved Surveys Section - View-Only Cards with PIA Information */}
      {approvedSurveys.length > 0 && (
        <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
          <h2 className="text-lg font-semibold mb-4">
            Approved Surveys - View Only ({approvedSurveys.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {approvedSurveys.map((survey) => {
              // Get ROW information from surveyData or master relation
              const spanId = survey.master?.spanId || survey.surveyData?.spanId || "N/A";
              const trenchId = survey.master?.trenchId || survey.surveyData?.trenchId || "N/A";
              const fromGpName = survey.master?.fromGpName || survey.surveyData?.fromGpName || "N/A";
              const toGpName = survey.master?.toGpName || survey.surveyData?.toGpName || "N/A";
              const stateName = survey.surveyData?.stateName || survey.master?.state?.name || "N/A";
              const districtName = survey.surveyData?.districtName || survey.master?.district?.name || "N/A";
              const contactName = survey.contactName || "N/A";
              const contactPhone = survey.contactPhone || "N/A";
              
              return (
                <div
                  key={survey.id}
                  className="border border-black/10 dark:border-white/10 rounded-xl p-4 bg-neutral-50 dark:bg-neutral-900"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Span ID</span>
                      <span className="text-sm font-medium">{spanId}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Trench ID</span>
                      <span className="text-sm font-medium">{trenchId}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">State</span>
                      <span className="text-sm">{stateName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">District</span>
                      <span className="text-sm">{districtName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">From GP</span>
                      <span className="text-sm">{fromGpName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">To GP</span>
                      <span className="text-sm">{toGpName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Contact</span>
                      <span className="text-sm">{contactName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Phone</span>
                      <span className="text-sm">{contactPhone}</span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-black/10 dark:border-white/10">
                      <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Approval Status</span>
                      <span className="text-xs px-2 py-1 rounded bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                        {isDistrictManager(user?.role) && survey.districtManagerApproved
                          ? "Approved by DM"
                          : isProjectManager(user?.role) && survey.projectManagerApproved
                          ? "Approved by PM"
                          : isProjectHead(user?.role) && survey.projectHeadApproved
                          ? "Approved by PH"
                          : "Approved"}
                      </span>
                    </div>
                    {survey.districtManagerVerifiedAt && (
                      <p className="text-xs text-neutral-500">
                        DM Approved: {new Date(survey.districtManagerVerifiedAt).toLocaleDateString()}
                      </p>
                    )}
                    {survey.projectManagerVerifiedAt && (
                      <p className="text-xs text-neutral-500">
                        PM Approved: {new Date(survey.projectManagerVerifiedAt).toLocaleDateString()}
                      </p>
                    )}
                    {survey.projectHeadVerifiedAt && (
                      <p className="text-xs text-neutral-500">
                        PH Approved: {new Date(survey.projectHeadVerifiedAt).toLocaleDateString()}
                      </p>
                    )}
                    <Button 
                      variant="secondary" 
                      size="sm" 
                      className="w-full mt-2"
                      onClick={() => setSelectedSurvey(survey)}
                    >
                      View Details (Read Only)
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Approval Modal - Detailed Survey View */}
      {selectedSurvey && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="w-full max-w-6xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 text-sm shadow-2xl dark:bg-black border border-black/10 dark:border-white/10">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold">{isEditing ? "Edit Survey Details" : "Review Survey Details"}</h3>
              <div className="flex gap-2">
                {/* Allow editing based on role and status */}
                {(() => {
                  const canEdit = 
                    (isDistrictManager(user?.role) && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "SUBMITTED" || selectedSurvey.status === "REJECTED")) ||
                    (isProjectManager(user?.role) && (selectedSurvey.status === "SUBMITTED" || selectedSurvey.status === "VERIFIED" || selectedSurvey.status === "DRAFT")) ||
                    (isProjectHead(user?.role)) ||
                    (user?.role?.toUpperCase() === RoleName.Supervisor.toUpperCase() && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "REJECTED"));
                  
                  if (!canEdit) return null;
                  
                  return (
                    <Button 
                      variant="secondary" 
                      onClick={() => {
                        if (isEditing) {
                          setIsEditing(false);
                          setEditFormData({});
                        } else {
                          setIsEditing(true);
                          // Only copy editable fields, exclude stateId, districtId, masterId, id, createdAt, updatedAt, etc.
                          // Also remove location fields from surveyData immediately
                          const editableSurveyData = selectedSurvey.surveyData ? { ...selectedSurvey.surveyData } : undefined;
                          if (editableSurveyData) {
                            // Remove location fields that shouldn't be editable
                            const locationFields = ['stateId', 'districtId', 'spanId', 'trenchId', 'fromGpName', 'toGpName',
                              'stateName', 'districtName'];
                            locationFields.forEach(field => {
                              delete (editableSurveyData as any)[field];
                            });
                          }
                          setEditFormData({
                            contactName: selectedSurvey.contactName,
                            contactPhone: selectedSurvey.contactPhone,
                            remarks: selectedSurvey.remarks,
                            surveyData: editableSurveyData
                          });
                        }
                      }}
                    >
                      {isEditing ? "Cancel Edit" : "Edit"}
                    </Button>
                  );
                })()}
                <Button variant="ghost" onClick={() => {
                  setSelectedSurvey(null);
                  setComments("");
                  setIsEditing(false);
                  setEditFormData({});
                }}>
                  Close
                </Button>
              </div>
            </div>

            <div className="space-y-6">
              {/* Helper: Determine if editing is allowed */}
              {(() => {
                // District Managers and Project Managers can edit submitted/verified surveys
                // Project Heads can edit surveys
                // Supervisors can only edit DRAFT or REJECTED surveys
                const canEditSurvey = isEditing && (
                  isDistrictManager(user?.role) || 
                  isProjectManager(user?.role) || 
                  isProjectHead(user?.role) ||
                  selectedSurvey.status === "DRAFT" || 
                  (selectedSurvey.status === "REJECTED" && user?.role?.toUpperCase() === RoleName.Supervisor.toUpperCase())
                );
                // Only supervisors have view-only restriction
                const isViewOnly = !isEditing && (
                  (selectedSurvey.status === "SUBMITTED" || selectedSurvey.status === "VERIFIED") &&
                  user?.role?.toUpperCase() === RoleName.Supervisor.toUpperCase()
                );
                
                return (
                  <>
              {/* Basic Information */}
              <div className="border-b border-black/10 dark:border-white/10 pb-4">
                <h4 className="text-base font-semibold mb-3">Basic Information</h4>
                {isViewOnly && (
                  <div className="mb-3 p-2 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded text-sm text-blue-800 dark:text-blue-200">
                    This survey is view-only. It has been submitted and cannot be edited.
                  </div>
                )}
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="text-xs text-neutral-600 dark:text-neutral-400">Status</label>
                    <p className="text-sm font-medium capitalize">{selectedSurvey.status.toLowerCase()}</p>
                  </div>
                  <div>
                    <label className="text-xs text-neutral-600 dark:text-neutral-400">Created</label>
                    <p className="text-sm">{new Date(selectedSurvey.createdAt).toLocaleString()}</p>
                  </div>
                  {selectedSurvey.submittedAt && (
                    <div>
                      <label className="text-xs text-neutral-600 dark:text-neutral-400">Submitted</label>
                      <p className="text-sm">{new Date(selectedSurvey.submittedAt).toLocaleString()}</p>
                    </div>
                  )}
                  {/* Approval History */}
                  {selectedSurvey.districtManagerVerifiedAt && (
                    <div>
                      <label className="text-xs text-neutral-600 dark:text-neutral-400">Approved by District Manager</label>
                      <p className="text-sm">{new Date(selectedSurvey.districtManagerVerifiedAt).toLocaleString()}</p>
                    </div>
                  )}
                  {selectedSurvey.projectManagerVerifiedAt && (
                    <div>
                      <label className="text-xs text-neutral-600 dark:text-neutral-400">Approved by Project Manager</label>
                      <p className="text-sm">{new Date(selectedSurvey.projectManagerVerifiedAt).toLocaleString()}</p>
                    </div>
                  )}
                  {selectedSurvey.projectHeadVerifiedAt && (
                    <div>
                      <label className="text-xs text-neutral-600 dark:text-neutral-400">Approved by Project Head</label>
                      <p className="text-sm">{new Date(selectedSurvey.projectHeadVerifiedAt).toLocaleString()}</p>
                    </div>
                  )}
                  {selectedSurvey.rejectedAt && selectedSurvey.rejectedBy && (
                    <div>
                      <label className="text-xs text-neutral-600 dark:text-neutral-400">Rejected</label>
                      <p className="text-sm text-red-600 dark:text-red-400 font-medium">
                        Rejected by: {selectedSurvey.rejectedBy.firstName} {selectedSurvey.rejectedBy.lastName}
                      </p>
                      <p className="text-xs text-neutral-500 mt-1">
                        Role: {selectedSurvey.rejectedBy.role?.name || "Unknown"}
                      </p>
                      <p className="text-xs text-neutral-500 mt-1">
                        Date: {new Date(selectedSurvey.rejectedAt).toLocaleString()}
                      </p>
                    </div>
                  )}
                  <div>
                    <label className="text-xs text-neutral-600 dark:text-neutral-400">Contact Name</label>
                    {canEditSurvey ? (
                      <TextInput
                        value={getTopLevelFieldValue("contactName", "")}
                        onChange={(e) => setEditFormData(prev => ({ ...prev, contactName: e.target.value }))}
                        className="mt-1"
                      />
                    ) : (
                      <p className="text-sm">{selectedSurvey.contactName || "N/A"}</p>
                    )}
                  </div>
                  <div>
                    <label className="text-xs text-neutral-600 dark:text-neutral-400">Contact Phone</label>
                    {canEditSurvey ? (
                      <TextInput
                        value={getTopLevelFieldValue("contactPhone", "")}
                        onChange={(e) => setEditFormData(prev => ({ ...prev, contactPhone: e.target.value }))}
                        className="mt-1"
                      />
                    ) : (
                      <p className="text-sm">{selectedSurvey.contactPhone || "N/A"}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Survey Data - Location Information */}
              {selectedSurvey.surveyData && (
                <>
                  <div className="border-b border-black/10 dark:border-white/10 pb-4">
                    <h4 className="text-base font-semibold mb-3">Location Information</h4>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {selectedSurvey.surveyData.stateName && (
                        <div>
                          <label className="text-xs text-neutral-600 dark:text-neutral-400">State</label>
                          <p className="text-sm">{selectedSurvey.surveyData.stateName}</p>
                        </div>
                      )}
                      {selectedSurvey.surveyData.districtName && (
                        <div>
                          <label className="text-xs text-neutral-600 dark:text-neutral-400">District</label>
                          <p className="text-sm">{selectedSurvey.surveyData.districtName}</p>
                        </div>
                      )}
                      {selectedSurvey.surveyData.spanId && (
                        <div>
                          <label className="text-xs text-neutral-600 dark:text-neutral-400">Span ID</label>
                          <p className="text-sm">{selectedSurvey.surveyData.spanId}</p>
                        </div>
                      )}
                      {selectedSurvey.surveyData.trenchId && (
                        <div>
                          <label className="text-xs text-neutral-600 dark:text-neutral-400">Trench ID</label>
                          <p className="text-sm">{selectedSurvey.surveyData.trenchId}</p>
                        </div>
                      )}
                      {selectedSurvey.surveyData.fromGpName && (
                        <div>
                          <label className="text-xs text-neutral-600 dark:text-neutral-400">From GP Name</label>
                          <p className="text-sm">{selectedSurvey.surveyData.fromGpName}</p>
                        </div>
                      )}
                      {selectedSurvey.surveyData.toGpName && (
                        <div>
                          <label className="text-xs text-neutral-600 dark:text-neutral-400">To GP Name</label>
                          <p className="text-sm">{selectedSurvey.surveyData.toGpName}</p>
                        </div>
                      )}
                      {selectedSurvey.surveyData.oltLocation && (
                        <div>
                          <label className="text-xs text-neutral-600 dark:text-neutral-400">OLT Location</label>
                          <p className="text-sm">{selectedSurvey.surveyData.oltLocation}</p>
                        </div>
                      )}
                      {selectedSurvey.surveyData.lgdCode && (
                        <div>
                          <label className="text-xs text-neutral-600 dark:text-neutral-400">LGD Code</label>
                          <p className="text-sm">{selectedSurvey.surveyData.lgdCode}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Availability & Infrastructure */}
                  <div className="border-b border-black/10 dark:border-white/10 pb-4">
                    <h4 className="text-base font-semibold mb-3">Availability & Infrastructure</h4>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <label className="text-xs text-neutral-600 dark:text-neutral-400">Pucca Bhawan Availability</label>
                        {isEditing && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "REJECTED") ? (
                          <Toggle
                            checked={getFieldValue("puccaBhawanAvailability", false) as boolean}
                            onChange={(checked) => updateSurveyDataField("puccaBhawanAvailability", checked)}
                            className="mt-1"
                          />
                        ) : (
                          <p className="text-sm">{selectedSurvey.surveyData.puccaBhawanAvailability ? "Yes" : "No"}</p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-neutral-600 dark:text-neutral-400">Security</label>
                        {isEditing && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "REJECTED") ? (
                          <Toggle
                            checked={getFieldValue("security", false) as boolean}
                            onChange={(checked) => updateSurveyDataField("security", checked)}
                            className="mt-1"
                          />
                        ) : (
                          <p className="text-sm">{selectedSurvey.surveyData.security ? "Yes" : "No"}</p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-neutral-600 dark:text-neutral-400">Electricity</label>
                        {isEditing && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "REJECTED") ? (
                          <Toggle
                            checked={getFieldValue("electricity", false) as boolean}
                            onChange={(checked) => updateSurveyDataField("electricity", checked)}
                            className="mt-1"
                          />
                        ) : (
                          <p className="text-sm">{selectedSurvey.surveyData.electricity ? "Yes" : "No"}</p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-neutral-600 dark:text-neutral-400">Electricity / EB availability</label>
                        {isEditing && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "REJECTED") ? (
                          <Toggle
                            checked={(() => {
                              const val = getFieldValue("electricityEBAvailability", false);
                              return typeof val === 'boolean' ? val : val === "Yes" || val === "true";
                            })()}
                            onChange={(checked) => updateSurveyDataField("electricityEBAvailability", checked)}
                            className="mt-1"
                          />
                        ) : (
                          <p className="text-sm">
                            {typeof selectedSurvey.surveyData.electricityEBAvailability === 'boolean' 
                              ? (selectedSurvey.surveyData.electricityEBAvailability ? "Yes" : "No")
                              : selectedSurvey.surveyData.electricityEBAvailability || "No"}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-neutral-600 dark:text-neutral-400">Earthing</label>
                        {isEditing && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "REJECTED") ? (
                          <Toggle
                            checked={(() => {
                              const val = getFieldValue("earthingAvailable", false);
                              return typeof val === 'boolean' ? val : val === "Yes" || val === "true";
                            })()}
                            onChange={(checked) => updateSurveyDataField("earthingAvailable", checked)}
                            className="mt-1"
                          />
                        ) : (
                          <p className="text-sm">
                            {typeof selectedSurvey.surveyData.earthingAvailable === 'boolean' 
                              ? (selectedSurvey.surveyData.earthingAvailable ? "Yes" : "No")
                              : selectedSurvey.surveyData.earthingAvailable || "No"}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-neutral-600 dark:text-neutral-400">Diesel Generator Available</label>
                        {isEditing && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "REJECTED") ? (
                          <Toggle
                            checked={getFieldValue("dieselGeneratorAvailable", false) as boolean}
                            onChange={(checked) => updateSurveyDataField("dieselGeneratorAvailable", checked)}
                            className="mt-1"
                          />
                        ) : (
                          <p className="text-sm">{selectedSurvey.surveyData.dieselGeneratorAvailable ? "Yes" : "No"}</p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-neutral-600 dark:text-neutral-400">SMPS Available</label>
                        {isEditing && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "REJECTED") ? (
                          <Toggle
                            checked={getFieldValue("smpsAvailable", false) as boolean}
                            onChange={(checked) => updateSurveyDataField("smpsAvailable", checked)}
                            className="mt-1"
                          />
                        ) : (
                          <p className="text-sm">{selectedSurvey.surveyData.smpsAvailable ? "Yes" : "No"}</p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-neutral-600 dark:text-neutral-400">Battery Bank Available</label>
                        {isEditing && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "REJECTED") ? (
                          <Toggle
                            checked={getFieldValue("batteryBankAvailable", false) as boolean}
                            onChange={(checked) => updateSurveyDataField("batteryBankAvailable", checked)}
                            className="mt-1"
                          />
                        ) : (
                          <p className="text-sm">{selectedSurvey.surveyData.batteryBankAvailable ? "Yes" : "No"}</p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-neutral-600 dark:text-neutral-400">UPS Available</label>
                        {isEditing && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "REJECTED") ? (
                          <Toggle
                            checked={getFieldValue("upsAvailable", false) as boolean}
                            onChange={(checked) => updateSurveyDataField("upsAvailable", checked)}
                            className="mt-1"
                          />
                        ) : (
                          <p className="text-sm">{selectedSurvey.surveyData.upsAvailable ? "Yes" : "No"}</p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-neutral-600 dark:text-neutral-400">PIA Sign Off</label>
                        {isEditing && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "REJECTED") ? (
                          <Toggle
                            checked={getFieldValue("piaSignOff", false) as boolean}
                            onChange={(checked) => updateSurveyDataField("piaSignOff", checked)}
                            className="mt-1"
                          />
                        ) : (
                          <p className="text-sm">{selectedSurvey.surveyData.piaSignOff ? "Yes" : "No"}</p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-neutral-600 dark:text-neutral-400">SIA Sign off</label>
                        {isEditing && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "REJECTED") ? (
                          <Toggle
                            checked={getFieldValue("siaSignOff", false) as boolean}
                            onChange={(checked) => updateSurveyDataField("siaSignOff", checked)}
                            className="mt-1"
                          />
                        ) : (
                          <p className="text-sm">{selectedSurvey.surveyData.siaSignOff ? "Yes" : "No"}</p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-neutral-600 dark:text-neutral-400">TPA Sign off</label>
                        {isEditing && (selectedSurvey.status === "DRAFT" || selectedSurvey.status === "REJECTED") ? (
                          <Toggle
                            checked={getFieldValue("tpaSignOff", false) as boolean}
                            onChange={(checked) => updateSurveyDataField("tpaSignOff", checked)}
                            className="mt-1"
                          />
                        ) : (
                          <p className="text-sm">{selectedSurvey.surveyData.tpaSignOff ? "Yes" : "No"}</p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Electricity / EB availability Card - Only show if toggle is Yes */}
                  {(selectedSurvey.surveyData.electricityEBAvailability) && (
                    <div className="border-b border-black/10 dark:border-white/10 pb-4">
                      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-900/20">
                        <h4 className="text-base font-semibold mb-3 text-blue-900 dark:text-blue-100">Electricity / EB availability</h4>
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                          {selectedSurvey.surveyData.electricityEBAvailability !== undefined && (
                            <div>
                              <label className="text-xs text-neutral-600 dark:text-neutral-400">Electricity / EB availability</label>
                              <p className="text-sm">
                                {typeof selectedSurvey.surveyData.electricityEBAvailability === 'boolean' 
                                  ? (selectedSurvey.surveyData.electricityEBAvailability ? "Yes" : "No")
                                  : selectedSurvey.surveyData.electricityEBAvailability}
                              </p>
                            </div>
                          )}
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Phase</label>
                            {canEditSurvey ? (
                              <div className="mt-1 flex gap-4">
                                <label className="flex items-center gap-2">
                                  <input
                                    type="radio"
                                    name="phase"
                                    value="Single"
                                    checked={getFieldValue("phase", "") === "Single"}
                                    onChange={(e) => updateSurveyDataField("phase", e.target.value)}
                                    className="rounded border-black dark:border-white"
                                  />
                                  <span className="text-sm">Single</span>
                                </label>
                                <label className="flex items-center gap-2">
                                  <input
                                    type="radio"
                                    name="phase"
                                    value="Three"
                                    checked={getFieldValue("phase", "") === "Three"}
                                    onChange={(e) => updateSurveyDataField("phase", e.target.value)}
                                    className="rounded border-black dark:border-white"
                                  />
                                  <span className="text-sm">Three</span>
                                </label>
                              </div>
                            ) : selectedSurvey.surveyData.phase ? (
                              <p className="text-sm">{selectedSurvey.surveyData.phase}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">In Hours</label>
                            {canEditSurvey ? (
                              <TextInput
                                type="number"
                                value={getFieldValue("electricityHours", "")}
                                onChange={(e) => updateSurveyDataField("electricityHours", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.electricityHours ? (
                              <p className="text-sm">{selectedSurvey.surveyData.electricityHours}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Switch Board Type</label>
                            {canEditSurvey ? (
                              <Toggle
                                checked={(() => {
                                  const val = getFieldValue("switchBoardType", false);
                                  return typeof val === 'boolean' ? val : val === "Yes" || val === "true";
                                })()}
                                onChange={(checked) => updateSurveyDataField("switchBoardType", checked)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.switchBoardType !== undefined ? (
                              <p className="text-sm">
                                {typeof selectedSurvey.surveyData.switchBoardType === 'boolean' 
                                  ? (selectedSurvey.surveyData.switchBoardType ? "Yes" : "No")
                                  : selectedSurvey.surveyData.switchBoardType}
                              </p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Power Sockets</label>
                            {canEditSurvey ? (
                              <Toggle
                                checked={(() => {
                                  const val = getFieldValue("powerSockets", false);
                                  return typeof val === 'boolean' ? val : val === "Yes" || val === "true";
                                })()}
                                onChange={(checked) => updateSurveyDataField("powerSockets", checked)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.powerSockets !== undefined ? (
                              <p className="text-sm">
                                {typeof selectedSurvey.surveyData.powerSockets === 'boolean' 
                                  ? (selectedSurvey.surveyData.powerSockets ? "Yes" : "No")
                                  : selectedSurvey.surveyData.powerSockets}
                              </p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Power Interruption Frequency</label>
                            {canEditSurvey ? (
                              <Toggle
                                checked={(() => {
                                  const val = getFieldValue("powerInterruptionFrequency", false);
                                  return typeof val === 'boolean' ? val : val === "Yes" || val === "true";
                                })()}
                                onChange={(checked) => updateSurveyDataField("powerInterruptionFrequency", checked)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.powerInterruptionFrequency !== undefined ? (
                              <p className="text-sm">
                                {typeof selectedSurvey.surveyData.powerInterruptionFrequency === 'boolean' 
                                  ? (selectedSurvey.surveyData.powerInterruptionFrequency ? "Yes" : "No")
                                  : selectedSurvey.surveyData.powerInterruptionFrequency}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Earthing Card - Only show if toggle is Yes */}
                  {(selectedSurvey.surveyData.earthingAvailable) && (
                    <div className="border-b border-black/10 dark:border-white/10 pb-4">
                      <div className="rounded-xl border border-green-200 bg-green-50 p-4 dark:border-green-800 dark:bg-green-900/20">
                        <h4 className="text-base font-semibold mb-3 text-green-900 dark:text-green-100">Earthing</h4>
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">If Earthing point No, Requirement of Earthing accessories</label>
                            {canEditSurvey ? (
                              <Toggle
                                checked={(() => {
                                  const val = getFieldValue("earthingAccessoriesRequirement", false);
                                  return typeof val === 'boolean' ? val : val === "Yes" || val === "true";
                                })()}
                                onChange={(checked) => updateSurveyDataField("earthingAccessoriesRequirement", checked)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.earthingAccessoriesRequirement !== undefined ? (
                              <p className="text-sm">
                                {typeof selectedSurvey.surveyData.earthingAccessoriesRequirement === 'boolean' 
                                  ? (selectedSurvey.surveyData.earthingAccessoriesRequirement ? "Yes" : "No")
                                  : selectedSurvey.surveyData.earthingAccessoriesRequirement}
                              </p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Rack Space Available</label>
                            {canEditSurvey ? (
                              <Toggle
                                checked={(() => {
                                  const val = getFieldValue("rackSpaceAvailable", false);
                                  return typeof val === 'boolean' ? val : val === "Yes" || val === "true";
                                })()}
                                onChange={(checked) => updateSurveyDataField("rackSpaceAvailable", checked)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.rackSpaceAvailable !== undefined ? (
                              <p className="text-sm">
                                {typeof selectedSurvey.surveyData.rackSpaceAvailable === 'boolean' 
                                  ? (selectedSurvey.surveyData.rackSpaceAvailable ? "Yes" : "No")
                                  : selectedSurvey.surveyData.rackSpaceAvailable}
                              </p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Details</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("rackSpaceDetails", "")}
                                onChange={(e) => updateSurveyDataField("rackSpaceDetails", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.rackSpaceDetails ? (
                              <p className="text-sm">{selectedSurvey.surveyData.rackSpaceDetails}</p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Diesel Generator Card - Only show if toggle is Yes */}
                  {(selectedSurvey.surveyData.dieselGeneratorAvailable) && (
                    <div className="border-b border-black/10 dark:border-white/10 pb-4">
                      <div className="rounded-xl border border-purple-200 bg-purple-50 p-4 dark:border-purple-800 dark:bg-purple-900/20">
                        <h4 className="text-base font-semibold mb-3 text-purple-900 dark:text-purple-100">Diesel Generator</h4>
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Name and Model</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("dgNameAndModel", "")}
                                onChange={(e) => updateSurveyDataField("dgNameAndModel", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.dgNameAndModel ? (
                              <p className="text-sm">{selectedSurvey.surveyData.dgNameAndModel}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Capacity in KVA</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("dgCapacityInKVA", "")}
                                onChange={(e) => updateSurveyDataField("dgCapacityInKVA", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.dgCapacityInKVA ? (
                              <p className="text-sm">{selectedSurvey.surveyData.dgCapacityInKVA}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">DG runtime (meter reading)</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("dgRuntimeInHours", "")}
                                onChange={(e) => updateSurveyDataField("dgRuntimeInHours", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.dgRuntimeInHours ? (
                              <p className="text-sm">{selectedSurvey.surveyData.dgRuntimeInHours}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">DG consumption / hour</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("dgConsumptionPerHour", "")}
                                onChange={(e) => updateSurveyDataField("dgConsumptionPerHour", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.dgConsumptionPerHour ? (
                              <p className="text-sm">{selectedSurvey.surveyData.dgConsumptionPerHour}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">DG automatic start or manual start</label>
                            {canEditSurvey ? (
                              <Toggle
                                checked={(() => {
                                  const val = getFieldValue("dgAutomaticOrManualStart", false);
                                  return typeof val === 'boolean' ? val : val === "Yes" || val === "true";
                                })()}
                                onChange={(checked) => updateSurveyDataField("dgAutomaticOrManualStart", checked)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.dgAutomaticOrManualStart !== undefined ? (
                              <p className="text-sm">
                                {typeof selectedSurvey.surveyData.dgAutomaticOrManualStart === 'boolean' 
                                  ? (selectedSurvey.surveyData.dgAutomaticOrManualStart ? "Yes" : "No")
                                  : selectedSurvey.surveyData.dgAutomaticOrManualStart}
                              </p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Details if any</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("dgDetails", "")}
                                onChange={(e) => updateSurveyDataField("dgDetails", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.dgDetails ? (
                              <p className="text-sm">{selectedSurvey.surveyData.dgDetails}</p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SMPS Card - Only show if toggle is Yes */}
                  {(selectedSurvey.surveyData.smpsAvailable) && (
                    <div className="border-b border-black/10 dark:border-white/10 pb-4">
                      <div className="rounded-xl border border-orange-200 bg-orange-50 p-4 dark:border-orange-800 dark:bg-orange-900/20">
                        <h4 className="text-base font-semibold mb-3 text-orange-900 dark:text-orange-100">SMPS</h4>
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Name and Model</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("smpsNameAndModel", "")}
                                onChange={(e) => updateSurveyDataField("smpsNameAndModel", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.smpsNameAndModel ? (
                              <p className="text-sm">{selectedSurvey.surveyData.smpsNameAndModel}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Power capacity in Watts</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("smpsPowerCapacityInWatts", "")}
                                onChange={(e) => updateSurveyDataField("smpsPowerCapacityInWatts", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.smpsPowerCapacityInWatts ? (
                              <p className="text-sm">{selectedSurvey.surveyData.smpsPowerCapacityInWatts}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Total no. of rectifiers</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("totalNoOfRectifiers", "")}
                                onChange={(e) => updateSurveyDataField("totalNoOfRectifiers", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.totalNoOfRectifiers ? (
                              <p className="text-sm">{selectedSurvey.surveyData.totalNoOfRectifiers}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Low Voltage Directive available</label>
                            {canEditSurvey ? (
                              <Toggle
                                checked={(() => {
                                  const val = getFieldValue("lowVoltageDirectiveAvailable", false);
                                  return typeof val === 'boolean' ? val : val === "Yes" || val === "true";
                                })()}
                                onChange={(checked) => updateSurveyDataField("lowVoltageDirectiveAvailable", checked)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.lowVoltageDirectiveAvailable !== undefined ? (
                              <p className="text-sm">
                                {typeof selectedSurvey.surveyData.lowVoltageDirectiveAvailable === 'boolean' 
                                  ? (selectedSurvey.surveyData.lowVoltageDirectiveAvailable ? "Yes" : "No")
                                  : selectedSurvey.surveyData.lowVoltageDirectiveAvailable}
                              </p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Details if any</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("smpsDetails", "")}
                                onChange={(e) => updateSurveyDataField("smpsDetails", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.smpsDetails ? (
                              <p className="text-sm">{selectedSurvey.surveyData.smpsDetails}</p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Battery Bank Card - Only show if toggle is Yes */}
                  {(selectedSurvey.surveyData.batteryBankAvailable) && (
                    <div className="border-b border-black/10 dark:border-white/10 pb-4">
                      <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-4 dark:border-yellow-800 dark:bg-yellow-900/20">
                        <h4 className="text-base font-semibold mb-3 text-yellow-900 dark:text-yellow-100">Battery Bank</h4>
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Name and Model</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("batteryNameAndModel", "")}
                                onChange={(e) => updateSurveyDataField("batteryNameAndModel", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.batteryNameAndModel ? (
                              <p className="text-sm">{selectedSurvey.surveyData.batteryNameAndModel}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Capacity of battery in AH</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("batteryCapacityInAH", "")}
                                onChange={(e) => updateSurveyDataField("batteryCapacityInAH", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.batteryCapacityInAH ? (
                              <p className="text-sm">{selectedSurvey.surveyData.batteryCapacityInAH}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">No. of Batteries</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("noOfBatteries", "")}
                                onChange={(e) => updateSurveyDataField("noOfBatteries", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.noOfBatteries ? (
                              <p className="text-sm">{selectedSurvey.surveyData.noOfBatteries}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Dimension of battery</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("dimensionOfBattery", "")}
                                onChange={(e) => updateSurveyDataField("dimensionOfBattery", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.dimensionOfBattery ? (
                              <p className="text-sm">{selectedSurvey.surveyData.dimensionOfBattery}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Details if any</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("batteryDetails", "")}
                                onChange={(e) => updateSurveyDataField("batteryDetails", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.batteryDetails ? (
                              <p className="text-sm">{selectedSurvey.surveyData.batteryDetails}</p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* UPS Card - Only show if toggle is Yes */}
                  {(selectedSurvey.surveyData.upsAvailable) && (
                    <div className="border-b border-black/10 dark:border-white/10 pb-4">
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-800 dark:bg-indigo-900/20">
                        <h4 className="text-base font-semibold mb-3 text-indigo-900 dark:text-indigo-100">UPS</h4>
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Name and Model</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("upsNameAndModel", "")}
                                onChange={(e) => updateSurveyDataField("upsNameAndModel", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.upsNameAndModel ? (
                              <p className="text-sm">{selectedSurvey.surveyData.upsNameAndModel}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Capacity of battery in AH</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("upsCapacityInAH", "")}
                                onChange={(e) => updateSurveyDataField("upsCapacityInAH", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.upsCapacityInAH ? (
                              <p className="text-sm">{selectedSurvey.surveyData.upsCapacityInAH}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Backup in hours</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("backupInHours", "")}
                                onChange={(e) => updateSurveyDataField("backupInHours", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.backupInHours ? (
                              <p className="text-sm">{selectedSurvey.surveyData.backupInHours}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Site photographs attached</label>
                            {canEditSurvey ? (
                              <Toggle
                                checked={getFieldValue("sitePhotographsAttached", false) as boolean}
                                onChange={(checked) => updateSurveyDataField("sitePhotographsAttached", checked)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.sitePhotographsAttached !== undefined ? (
                              <p className="text-sm">
                                {typeof selectedSurvey.surveyData.sitePhotographsAttached === 'boolean' 
                                  ? (selectedSurvey.surveyData.sitePhotographsAttached ? "Yes" : "No")
                                  : selectedSurvey.surveyData.sitePhotographsAttached}
                              </p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Details if any</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("upsDetails", "")}
                                onChange={(e) => updateSurveyDataField("upsDetails", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.upsDetails ? (
                              <p className="text-sm">{selectedSurvey.surveyData.upsDetails}</p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Site Survey Action Register Card */}
                  {(selectedSurvey.surveyData.surveyEngineerName ||
                    selectedSurvey.surveyData.signature ||
                    selectedSurvey.surveyData.surveyDate ||
                    selectedSurvey.surveyData.surveyForwardDateForTPAAndSIAAssessment ||
                    selectedSurvey.remarks) && (
                    <div className="border-b border-black/10 dark:border-white/10 pb-4">
                      <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 dark:border-teal-800 dark:bg-teal-900/20">
                        <h4 className="text-base font-semibold mb-3 text-teal-900 dark:text-teal-100">Site Survey Action Register</h4>
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Survey Engineer Name</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("surveyEngineerName", "")}
                                onChange={(e) => updateSurveyDataField("surveyEngineerName", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.surveyEngineerName ? (
                              <p className="text-sm">{selectedSurvey.surveyData.surveyEngineerName}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Signature</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("signature", "")}
                                onChange={(e) => updateSurveyDataField("signature", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.signature ? (
                              <p className="text-sm">{selectedSurvey.surveyData.signature}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Survey Date</label>
                            {canEditSurvey ? (
                              <TextInput
                                type="date"
                                value={(() => {
                                  const date = getFieldValue("surveyDate", "");
                                  if (!date) return "";
                                  try {
                                    return new Date(date).toISOString().split('T')[0];
                                  } catch {
                                    return "";
                                  }
                                })()}
                                onChange={(e) => updateSurveyDataField("surveyDate", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.surveyDate ? (
                              <p className="text-sm">{new Date(selectedSurvey.surveyData.surveyDate).toLocaleDateString()}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Survey Forward Date for TPA and SIA assessment</label>
                            {canEditSurvey ? (
                              <TextInput
                                type="date"
                                value={(() => {
                                  const date = getFieldValue("surveyForwardDateForTPAAndSIAAssessment", "");
                                  if (!date) return "";
                                  try {
                                    return new Date(date).toISOString().split('T')[0];
                                  } catch {
                                    return "";
                                  }
                                })()}
                                onChange={(e) => updateSurveyDataField("surveyForwardDateForTPAAndSIAAssessment", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.surveyForwardDateForTPAAndSIAAssessment ? (
                              <p className="text-sm">{new Date(selectedSurvey.surveyData.surveyForwardDateForTPAAndSIAAssessment).toLocaleDateString()}</p>
                            ) : null}
                          </div>
                          <div className="md:col-span-2 lg:col-span-3">
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Remarks (If Any)</label>
                            {canEditSurvey ? (
                              <textarea
                                value={getTopLevelFieldValue("remarks", "")}
                                onChange={(e) => setEditFormData(prev => ({ ...prev, remarks: e.target.value }))}
                                className="mt-1 w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                                rows={3}
                              />
                            ) : selectedSurvey.remarks ? (
                              <p className="text-sm mt-1">{selectedSurvey.remarks}</p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SIA use only Card */}
                  {(selectedSurvey.surveyData.siaName ||
                    selectedSurvey.surveyData.siaSignature ||
                    selectedSurvey.surveyData.siaDate ||
                    selectedSurvey.surveyData.siaRemarks) && (
                    <div className="border-b border-black/10 dark:border-white/10 pb-4">
                      <div className="rounded-xl border border-cyan-200 bg-cyan-50 p-4 dark:border-cyan-800 dark:bg-cyan-900/20">
                        <h4 className="text-base font-semibold mb-3 text-cyan-900 dark:text-cyan-100">SIA use only</h4>
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">SIA Name</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("siaName", "")}
                                onChange={(e) => updateSurveyDataField("siaName", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.siaName ? (
                              <p className="text-sm">{selectedSurvey.surveyData.siaName}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Signature</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("siaSignature", "")}
                                onChange={(e) => updateSurveyDataField("siaSignature", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.siaSignature ? (
                              <p className="text-sm">{selectedSurvey.surveyData.siaSignature}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Date</label>
                            {canEditSurvey ? (
                              <TextInput
                                type="date"
                                value={(() => {
                                  const date = getFieldValue("siaDate", "");
                                  if (!date) return "";
                                  try {
                                    return new Date(date).toISOString().split('T')[0];
                                  } catch {
                                    return "";
                                  }
                                })()}
                                onChange={(e) => updateSurveyDataField("siaDate", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.siaDate ? (
                              <p className="text-sm">{new Date(selectedSurvey.surveyData.siaDate).toLocaleDateString()}</p>
                            ) : null}
                          </div>
                          <div className="md:col-span-2 lg:col-span-3">
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Remarks (If any)</label>
                            {canEditSurvey ? (
                              <textarea
                                value={getFieldValue("siaRemarks", "")}
                                onChange={(e) => updateSurveyDataField("siaRemarks", e.target.value)}
                                className="mt-1 w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                                rows={3}
                              />
                            ) : selectedSurvey.surveyData.siaRemarks ? (
                              <p className="text-sm mt-1">{selectedSurvey.surveyData.siaRemarks}</p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TPA use only Card */}
                  {(selectedSurvey.surveyData.tpaName ||
                    selectedSurvey.surveyData.tpaSignature ||
                    selectedSurvey.surveyData.tpaDate ||
                    selectedSurvey.surveyData.tpaRemarks) && (
                    <div className="border-b border-black/10 dark:border-white/10 pb-4">
                      <div className="rounded-xl border border-pink-200 bg-pink-50 p-4 dark:border-pink-800 dark:bg-pink-900/20">
                        <h4 className="text-base font-semibold mb-3 text-pink-900 dark:text-pink-100">TPA use only</h4>
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">TPA Name</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("tpaName", "")}
                                onChange={(e) => updateSurveyDataField("tpaName", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.tpaName ? (
                              <p className="text-sm">{selectedSurvey.surveyData.tpaName}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Signature</label>
                            {canEditSurvey ? (
                              <TextInput
                                value={getFieldValue("tpaSignature", "")}
                                onChange={(e) => updateSurveyDataField("tpaSignature", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.tpaSignature ? (
                              <p className="text-sm">{selectedSurvey.surveyData.tpaSignature}</p>
                            ) : null}
                          </div>
                          <div>
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Date</label>
                            {canEditSurvey ? (
                              <TextInput
                                type="date"
                                value={(() => {
                                  const date = getFieldValue("tpaDate", "");
                                  if (!date) return "";
                                  try {
                                    return new Date(date).toISOString().split('T')[0];
                                  } catch {
                                    return "";
                                  }
                                })()}
                                onChange={(e) => updateSurveyDataField("tpaDate", e.target.value)}
                                className="mt-1"
                              />
                            ) : selectedSurvey.surveyData.tpaDate ? (
                              <p className="text-sm">{new Date(selectedSurvey.surveyData.tpaDate).toLocaleDateString()}</p>
                            ) : null}
                          </div>
                          <div className="md:col-span-2 lg:col-span-3">
                            <label className="text-xs text-neutral-600 dark:text-neutral-400">Remarks (If any)</label>
                            {canEditSurvey ? (
                              <textarea
                                value={getFieldValue("tpaRemarks", "")}
                                onChange={(e) => updateSurveyDataField("tpaRemarks", e.target.value)}
                                className="mt-1 w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                                rows={3}
                              />
                            ) : selectedSurvey.surveyData.tpaRemarks ? (
                              <p className="text-sm mt-1">{selectedSurvey.surveyData.tpaRemarks}</p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Remarks & Comments */}
                  <div className="border-b border-black/10 dark:border-white/10 pb-4">
                    <h4 className="text-base font-semibold mb-3">Remarks & Comments</h4>
                    <div className="space-y-3">
                      {selectedSurvey.remarks && (
                        <div>
                          <label className="text-xs text-neutral-600 dark:text-neutral-400">Remarks</label>
                          <p className="text-sm mt-1">{selectedSurvey.remarks}</p>
                        </div>
                      )}
                      {selectedSurvey.districtManagerComments && (
                        <div>
                          <label className="text-xs text-neutral-600 dark:text-neutral-400">District Manager Comments</label>
                          <p className="text-sm mt-1">{selectedSurvey.districtManagerComments}</p>
                        </div>
                      )}
                      {selectedSurvey.projectManagerComments && (
                        <div>
                          <label className="text-xs text-neutral-600 dark:text-neutral-400">Project Manager Comments</label>
                          <p className="text-sm mt-1">{selectedSurvey.projectManagerComments}</p>
                        </div>
                      )}
                      {selectedSurvey.projectHeadComments && (
              <div>
                          <label className="text-xs text-neutral-600 dark:text-neutral-400">Project Head Comments</label>
                          <p className="text-sm mt-1">{selectedSurvey.projectHeadComments}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* Approval Actions */}
              <div className="pt-4 border-t border-black/10 dark:border-white/10">
                <div className="mb-4">
                <label className="text-sm font-medium text-black dark:text-white mb-2 block">
                    Your Comments
                </label>
                <textarea
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                  rows={3}
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                    placeholder="Enter your comments for approval or rejection..."
                />
              </div>
                <div className="flex justify-end gap-3">
                  {isEditing ? (
                    <>
                      <Button variant="ghost" onClick={() => {
                        setIsEditing(false);
                        setEditFormData({});
                      }}>
                        Cancel Edit
                      </Button>
                      <Button
                        onClick={() => {
                          // Filter out location fields that shouldn't be updated
                          const surveyDataToUpdate = editFormData.surveyData ? { ...editFormData.surveyData } as Record<string, any> : undefined;
                          if (surveyDataToUpdate) {
                            // Remove location fields that are set at creation and shouldn't be updated
                            // These fields are immutable after survey creation
                            const fieldsToRemove = [
                              'stateId', 'districtId', 'blockName', 'oltLocation', 'panchayatName',
                              'districtCode', 'blockCode', 'lgdCode', 'stateName', 'districtName'
                            ];
                            fieldsToRemove.forEach(field => {
                              delete surveyDataToUpdate[field];
                            });
                          }
                          
                          // Build the update DTO with ONLY allowed fields - create a completely clean object
                          // Explicitly exclude stateId, districtId, masterId, id, createdAt, updatedAt, etc.
                          // Start with an empty object and only add explicitly allowed fields
                          const updateDto: UpdateRightOfWaySurveyDto = {};
                          
                          // Only add fields that are explicitly allowed in UpdateRightOfWaySurveyDto
                          // Allowed fields: contactName, contactPhone, remarks, districtManagerComments,
                          // projectManagerComments, projectHeadComments, status, surveyData
                          if (editFormData.remarks !== undefined && editFormData.remarks !== null && editFormData.remarks !== "") {
                            updateDto.remarks = editFormData.remarks;
                          }
                          if (editFormData.contactName !== undefined && editFormData.contactName !== null && editFormData.contactName !== "") {
                            updateDto.contactName = editFormData.contactName;
                          }
                          if (editFormData.contactPhone !== undefined && editFormData.contactPhone !== null && editFormData.contactPhone !== "") {
                            updateDto.contactPhone = editFormData.contactPhone;
                          }
                          
                          // Only include surveyData if it has fields to update (and ensure no location fields)
                          if (surveyDataToUpdate && Object.keys(surveyDataToUpdate).length > 0) {
                            // Double-check: remove any location fields that might have been missed
                            const locationFields = ['stateId', 'districtId', 'spanId', 'trenchId', 'fromGpName', 'toGpName',
                              'stateName', 'districtName'];
                            locationFields.forEach(field => {
                              delete surveyDataToUpdate[field];
                            });
                            // Verify no location fields remain
                            const hasLocationFields = locationFields.some(field => field in surveyDataToUpdate);
                            if (!hasLocationFields) {
                              updateDto.surveyData = surveyDataToUpdate as any;
                            }
                          }
                          
                          // Add role-specific comments
                          if (isDistrictManager(user?.role) && comments) {
                            updateDto.districtManagerComments = comments;
                          }
                          if (isProjectManager(user?.role) && comments) {
                            updateDto.projectManagerComments = comments;
                          }
                          if (isProjectHead(user?.role) && comments) {
                            updateDto.projectHeadComments = comments;
                          }
                          
                          // Final safety check: ensure no disallowed fields are in the DTO
                          const disallowedFields = ['stateId', 'districtId', 'masterId', 'id', 'createdAt', 'updatedAt', 'status', 'submittedAt', 'createdById'];
                          disallowedFields.forEach(field => {
                            if (field in updateDto) {
                              delete (updateDto as any)[field];
                            }
                          });
                          
                          // Verify surveyData doesn't have location fields
                          if (updateDto.surveyData) {
                            const surveyData = updateDto.surveyData as Record<string, any>;
                            disallowedFields.forEach(field => {
                              if (field in surveyData) {
                                delete surveyData[field];
                              }
                            });
                            // Also remove location-specific fields from surveyData
                            const locationFields = ['stateId', 'districtId', 'spanId', 'trenchId', 'fromGpName', 'toGpName',
                              'stateName', 'districtName'];
                            locationFields.forEach(field => {
                              if (field in surveyData) {
                                delete surveyData[field];
                              }
                            });
                          }
                          
                          // Final verification: ensure updateDto only contains allowed fields
                          const allowedFields = ['contactName', 'contactPhone', 'remarks', 'districtManagerComments', 
                            'projectManagerComments', 'projectHeadComments', 'status', 'surveyData'];
                          const finalDto: any = {};
                          allowedFields.forEach(field => {
                            if (field in updateDto && (updateDto as any)[field] !== undefined && (updateDto as any)[field] !== null) {
                              finalDto[field] = (updateDto as any)[field];
                            }
                          });
                          
                          console.log("[RightOfWaySurveyApprovalPage] Final updateDto before sending:", JSON.stringify(finalDto, null, 2));
                          console.log("[RightOfWaySurveyApprovalPage] Has stateId in finalDto?", 'stateId' in finalDto);
                          console.log("[RightOfWaySurveyApprovalPage] Has stateId in surveyData?", finalDto.surveyData && 'stateId' in (finalDto.surveyData || {}));
                          
                          updateMutation.mutate({ 
                            id: selectedSurvey.id, 
                            dto: finalDto as UpdateRightOfWaySurveyDto
                          });
                        }}
                        disabled={updateMutation.isPending}
                      >
                        {updateMutation.isPending ? "Saving..." : "Save Changes"}
                      </Button>
                    </>
                  ) : (
                    <>
              <Button variant="ghost" onClick={() => {
                setSelectedSurvey(null);
                setComments("");
                        setIsEditing(false);
                        setEditFormData({});
              }}>
                Cancel
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                          // Exit edit mode if active before rejecting
                          if (isEditing) {
                            setIsEditing(false);
                            setEditFormData({});
                          }
                  if (!comments.trim()) {
                    setToast({ message: "Please provide comments for rejection.", tone: "error" });
                    return;
                  }
                  rejectMutation.mutate({ id: selectedSurvey.id, comments });
                }}
                        disabled={rejectMutation.isPending || isEditing}
              >
                Reject
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                          console.log("[RightOfWaySurveyApprovalPage] ========== APPROVE BUTTON CLICKED ==========");
                          console.log("[RightOfWaySurveyApprovalPage] Button click state:", {
                            isEditing,
                            selectedSurveyId: selectedSurvey?.id,
                            userRole: user?.role,
                            userId: user?.id,
                            comments: comments || "none",
                            isPending: approveMutation.isPending,
                            buttonDisabled: approveMutation.isPending || isEditing
                          });
                          
                          // Exit edit mode if active before approving
                          if (isEditing) {
                            console.log("[RightOfWaySurveyApprovalPage] Exiting edit mode before approval");
                            setIsEditing(false);
                            setEditFormData({});
                          }
                          
                          // Show confirmation popup for Project Head
                          if (isProjectHead(user?.role)) {
                            console.log("[RightOfWaySurveyApprovalPage] Showing Project Head confirmation modal");
                            setShowProjectHeadConfirm(true);
                          } else {
                            console.log("[RightOfWaySurveyApprovalPage] Calling approveMutation.mutate with:", {
                              id: selectedSurvey.id,
                              comments: comments || undefined
                            });
                            approveMutation.mutate({ 
                              id: selectedSurvey.id, 
                              comments: comments || undefined 
                            });
                          }
                }}
                        disabled={approveMutation.isPending || isEditing}
              >
                {approveMutation.isPending ? "Approving..." : "Approve"}
              </Button>
                    </>
                  )}
                </div>
              </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Project Head Approval Confirmation Popup */}
      {showProjectHeadConfirm && selectedSurvey && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-black border border-black/10 dark:border-white/10">
            <h3 className="text-lg font-semibold mb-4">Approve and Update Master Data</h3>
            <p className="text-sm text-neutral-600 dark:text-neutral-300 mb-4">
              As Project Head, approving this survey will:
            </p>
            <ul className="list-disc list-inside text-sm text-neutral-600 dark:text-neutral-300 mb-6 space-y-2">
              <li>Mark the survey as approved by Project Head</li>
              <li>Update the Master Data table with all survey information</li>
              <li>All Yes/No fields and data fields will be updated in Master Data</li>
              <li>This action cannot be undone</li>
            </ul>
            {(selectedSurvey.master?.spanId || selectedSurvey.master?.trenchId) && (
              <div className="text-sm font-medium mb-4 space-y-1">
                {selectedSurvey.master?.spanId && (
                  <p>Span ID: <span className="text-black dark:text-white">{selectedSurvey.master.spanId}</span></p>
                )}
                {selectedSurvey.master?.trenchId && (
                  <p>Trench ID: <span className="text-black dark:text-white">{selectedSurvey.master.trenchId}</span></p>
                )}
              </div>
            )}
            <div className="flex gap-3 justify-end">
              <Button
                variant="ghost"
                onClick={() => setShowProjectHeadConfirm(false)}
                disabled={approveMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                onClick={() => {
                  setShowProjectHeadConfirm(false);
                  approveMutation.mutate({ 
                    id: selectedSurvey.id, 
                    comments: comments || undefined 
                  });
                }}
                disabled={approveMutation.isPending}
              >
                {approveMutation.isPending ? "Approving..." : "Yes, Approve and Update Master Data"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

