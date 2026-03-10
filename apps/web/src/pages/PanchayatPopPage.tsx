import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Seo } from "@/components/seo/Seo";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { Toggle } from "@/components/ui/Toggle";
import { Toast } from "@/components/ui/Toast";
import { ConfirmModal } from "@/components/ui/Modal";
import { useAuth } from "@/hooks/useAuth";
import { RoleName } from "@/types/roles";
import { AuthUser } from "@/types/auth";
import { STORAGE_KEYS } from "@/constants/storage";
import { 
  isSupervisor, 
  isSuperUser, 
  isProjectHead, 
  isProjectManager, 
  isDistrictManager 
} from "@/utils/roleUtils";
import { listStates } from "@/api/states";
import { listDistricts } from "@/api/districts";
import { listPanchayatPopMaster, getAssignedPanchayatPopRecords } from "@/api/masterData";
import { getCurrentUser } from "@/api/auth";
import { listUsers } from "@/api/users";
import {
  getBlocks,
  getOltLocations,
  getPanchayatNames,
  getDistrictCode,
  getBlockCode,
  getLgdCode
} from "@/api/masterDataDropdowns";
import {
  listPanchayatPopSurveys,
  createPanchayatPopSurvey,
  updatePanchayatPopSurvey,
  deletePanchayatPopSurvey,
  verifyPanchayatPopSurvey,
  rejectPanchayatPopSurvey,
  type PanchayatPopSurvey,
  type CreatePanchayatPopSurveyDto,
  type UpdatePanchayatPopSurveyDto
} from "@/api/surveys";

export default function PanchayatPopPage() {
  const { user, login: updateAuth } = useAuth();
  const queryClient = useQueryClient();
  
  // Debug: Log user details
  console.log("[PanchayatPopPage] ========== COMPONENT RENDER ==========");
  console.log("[PanchayatPopPage] User details:", {
    id: user?.id,
    email: user?.email,
    role: user?.role,
    roleName: user?.role,
    firstName: user?.firstName,
    lastName: user?.lastName,
    stateId: user?.stateId,
    districtId: user?.districtId
  });
  const [editingSurvey, setEditingSurvey] = useState<PanchayatPopSurvey | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [stateId, setStateId] = useState<string>("");
  const [districtId, setDistrictId] = useState<string>("");
  const [blockName, setBlockName] = useState<string>("");
  const [oltLocation, setOltLocation] = useState<string>("");
  const [panchayatName, setPanchayatName] = useState<string>("");
  const [selectedMasterId, setSelectedMasterId] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"create" | "surveys">("create");
  const [selectedSurvey, setSelectedSurvey] = useState<PanchayatPopSurvey | null>(null);
  
  // Auto-populated fields
  const [districtCode, setDistrictCode] = useState<string>("");
  const [blockCode, setBlockCode] = useState<string>("");
  const [lgdCode, setLgdCode] = useState<string>("");

  // Form data
  const [formData, setFormData] = useState<Partial<CreatePanchayatPopSurveyDto>>({
    contactName: "",
    contactPhone: "",
    remarks: "",
    surveyData: {}
  });

  // Use utility functions for case-insensitive role comparison
  const isSupervisorUser = isSupervisor(user?.role);
  
  // Fetch full user profile if firstName/lastName/phone are missing
  const fetchUserProfileQuery = useQuery({
    queryKey: ["fetch-user-profile", user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      console.log("[PanchayatPopPage] Fetching user profile because firstName/lastName/phone are missing", {
        hasFirstName: !!user?.firstName,
        hasLastName: !!user?.lastName,
        hasPhone: !!user?.phone,
        phoneValue: user?.phone
      });
      return getCurrentUser();
    },
    enabled: Boolean(user?.id && (!user?.firstName || !user?.lastName || !user?.phone)),
    retry: 1,
    onSuccess: (profile) => {
      if (profile && user) {
        console.log("[PanchayatPopPage] User profile fetched:", {
          ...profile,
          phoneValue: profile.phone,
          phoneType: typeof profile.phone,
          hasPhone: !!profile.phone
        });
        // Update the auth store with the full profile
        const updatedUser: AuthUser = {
          ...user,
          firstName: profile.firstName ?? user?.firstName ?? null,
          lastName: profile.lastName ?? user?.lastName ?? null,
          phone: profile.phone ?? user?.phone ?? null, // Explicitly set phone
        };
        console.log("[PanchayatPopPage] Updating auth store with:", {
          ...updatedUser,
          phoneValue: updatedUser.phone,
          phoneType: typeof updatedUser.phone
        });
        // Get token from localStorage
        const token = localStorage.getItem(STORAGE_KEYS.authToken);
        if (token) {
          updateAuth(token, updatedUser);
          console.log("[PanchayatPopPage] ✓ Auth store updated with full profile");
        }
      }
    }
  });
  
  // Use fetched profile if available, otherwise use user from auth
  const effectiveUser = fetchUserProfileQuery.data || user;
  
  // Derive display name and phone from AuthUser payload (firstName/lastName/phone)
  const contactDisplayName = useMemo(() => {
    const name = (effectiveUser?.firstName && effectiveUser?.lastName
      ? `${effectiveUser.firstName} ${effectiveUser.lastName}`.trim()
      : effectiveUser?.firstName || effectiveUser?.username) || "";
    console.log("[PanchayatPopPage] Computed contactDisplayName:", {
      firstName: effectiveUser?.firstName,
      lastName: effectiveUser?.lastName,
      username: effectiveUser?.username,
      result: name,
      usingFetchedProfile: !!fetchUserProfileQuery.data
    });
    return name;
  }, [effectiveUser?.firstName, effectiveUser?.lastName, effectiveUser?.username, fetchUserProfileQuery.data]);

  const contactDisplayPhone = useMemo(() => {
    const phone = effectiveUser?.phone || "";
    console.log("[PanchayatPopPage] Computed contactDisplayPhone:", {
      phone: effectiveUser?.phone,
      result: phone,
      usingFetchedProfile: !!fetchUserProfileQuery.data
    });
    return phone;
  }, [effectiveUser?.phone, fetchUserProfileQuery.data]);
  
  const isStateLocked = Boolean(user?.stateId) && !isSuperUser(user?.role);
  // For supervisors with selected master record, use the record's state; otherwise use locked state or selected state
  const effectiveStateId = isSupervisorUser && selectedMasterId && stateId 
    ? stateId 
    : (isStateLocked ? user?.stateId ?? stateId : stateId);
  const canEdit = isProjectHead(user?.role) || isProjectManager(user?.role) || isSuperUser(user?.role);
  const canDelete = isProjectHead(user?.role) || isProjectManager(user?.role) || isSuperUser(user?.role);
  const canVerify = isDistrictManager(user?.role) || isProjectManager(user?.role) || isProjectHead(user?.role);

  const statesQuery = useQuery({
    queryKey: ["states"],
    queryFn: listStates,
    retry: 2,
    onError: (error: any) => {
      console.error("Error loading states:", error);
      const errorMessage = error?.response?.data?.message || error?.message || "Failed to load states";
      console.error("States error details:", errorMessage, error?.response?.status);
    }
  });

  const districtsQuery = useQuery({
    queryKey: ["districts", effectiveStateId ?? "none"],
    queryFn: () => listDistricts(effectiveStateId || undefined),
    enabled: Boolean(effectiveStateId) && !(isSupervisorUser && selectedMasterId), // Don't fetch districts for supervisors with selected record
    retry: 1,
    onError: (error) => {
      console.error("[PanchayatPopPage] Error loading districts:", error);
    }
  });

  const blocksQuery = useQuery({
    queryKey: ["blocks", effectiveStateId ?? "none", districtId ?? "all"],
    queryFn: () => getBlocks(effectiveStateId || undefined, districtId || undefined),
    enabled: Boolean(effectiveStateId && districtId) && !(isSupervisorUser && selectedMasterId) // Don't fetch for supervisors with selected record
  });

  const oltLocationsQuery = useQuery({
    queryKey: ["olt-locations", effectiveStateId ?? "none", districtId ?? "all"],
    queryFn: () => getOltLocations(effectiveStateId || undefined, districtId || undefined),
    enabled: Boolean(effectiveStateId && districtId) && !(isSupervisorUser && selectedMasterId) // Don't fetch for supervisors with selected record
  });

  const panchayatNamesQuery = useQuery({
    queryKey: ["panchayat-names", effectiveStateId ?? "none", districtId ?? "all", blockName ?? "all"],
    queryFn: () => getPanchayatNames(effectiveStateId || undefined, districtId || undefined, blockName || undefined),
    enabled: Boolean(effectiveStateId && districtId && blockName) && !(isSupervisorUser && selectedMasterId) // Don't fetch for supervisors with selected record
  });

  // Get master data for dropdowns
  // For supervisors, fetch only assigned records; for others, fetch all records
  console.log("[PanchayatPopPage] Setting up masterDataQuery:", {
    isSupervisor: isSupervisorUser,
    userId: user?.id,
    queryKey: isSupervisor ? ["supervisor-assigned-master", user?.id] : ["master-data", effectiveStateId ?? "none", districtId ?? "all"],
    enabled: isSupervisor ? Boolean(user?.id) : Boolean(effectiveStateId)
  });
  
  const masterDataQuery = useQuery({
    queryKey: isSupervisor 
      ? ["supervisor-assigned-master", user?.id]
      : ["master-data", effectiveStateId ?? "none", districtId ?? "all"],
    queryFn: isSupervisor
      ? async () => {
          console.log("[PanchayatPopPage] ========== FETCHING ASSIGNED RECORDS START ==========");
          console.log("[PanchayatPopPage] Supervisor details:", {
            userId: user?.id,
            userEmail: user?.email,
            userRole: user?.role,
            firstName: user?.firstName,
            lastName: user?.lastName,
            stateId: user?.stateId,
            districtId: user?.districtId
          });
          
          const targetUniqueId = "00642201";
          console.log(`[PanchayatPopPage] Looking for target unique ID: ${targetUniqueId}`);
          
          try {
            const data = await getAssignedPanchayatPopRecords();
            console.log("[PanchayatPopPage] API Response received:", {
              count: data?.length || 0,
              isArray: Array.isArray(data),
              dataType: typeof data
            });
            
            // Check for target unique ID
            const targetRecord = data?.find(r => r.uniqueId === targetUniqueId);
            if (targetRecord) {
              console.log(`[PanchayatPopPage] ✓✓✓ TARGET UNIQUE ID ${targetUniqueId} FOUND IN RESPONSE ✓✓✓`);
              console.log("[PanchayatPopPage] Target record details:", {
                id: targetRecord.id,
                uniqueId: targetRecord.uniqueId,
                stateId: targetRecord.stateId,
                districtId: targetRecord.districtId,
                block: targetRecord.block,
                panchayat: targetRecord.gramPanchayat,
                popName: targetRecord.popName,
                extrasCount: targetRecord.extras?.length || 0,
                extras: targetRecord.extras
              });
            } else {
              console.log(`[PanchayatPopPage] ⚠️ WARNING: Target unique ID ${targetUniqueId} NOT FOUND IN RESPONSE`);
              console.log("[PanchayatPopPage] Available unique IDs:", data?.map(r => r.uniqueId).join(', ') || 'NONE');
            }
            
            console.log("[PanchayatPopPage] All records received:", {
              count: data?.length || 0,
              records: data?.map(r => ({
                id: r.id,
                uniqueId: r.uniqueId,
                stateId: r.stateId,
                districtId: r.districtId,
                block: r.block,
                panchayat: r.gramPanchayat,
                popName: r.popName,
                extras: r.extras
              }))
            });
            console.log("[PanchayatPopPage] ========== FETCHING ASSIGNED RECORDS END ==========");
            return data;
          } catch (error) {
            console.error("[PanchayatPopPage] ❌ ERROR fetching assigned records:", error);
            throw error;
          }
        }
      : () => listPanchayatPopMaster(effectiveStateId, districtId || undefined),
    enabled: isSupervisor ? Boolean(user?.id) : Boolean(effectiveStateId),
    retry: 1,
    onError: (error) => {
      console.error("[PanchayatPopPage] ❌ ERROR loading master data:", error);
      const targetUniqueId = "00642201";
      console.error(`[PanchayatPopPage] Error occurred while fetching (looking for ${targetUniqueId}):`, error);
    },
    onSuccess: (data) => {
      const targetUniqueId = "00642201";
      console.log("[PanchayatPopPage] ========== Query onSuccess START ==========");
      if (isSupervisor) {
        console.log("[PanchayatPopPage] onSuccess - Assigned records loaded:", {
          count: data?.length || 0,
          records: data?.map(r => ({
            id: r.id,
            uniqueId: r.uniqueId,
            block: r.block,
            panchayat: r.gramPanchayat
          }))
        });
        
        const hasTarget = data?.some(r => r.uniqueId === targetUniqueId);
        if (hasTarget) {
          console.log(`[PanchayatPopPage] ✓✓✓ TARGET UNIQUE ID ${targetUniqueId} FOUND IN onSuccess ✓✓✓`);
        } else {
          console.log(`[PanchayatPopPage] ⚠️ WARNING: Target unique ID ${targetUniqueId} NOT FOUND in onSuccess`);
          console.log("[PanchayatPopPage] Available unique IDs in onSuccess:", data?.map(r => r.uniqueId).join(', ') || 'NONE');
        }
      }
      console.log("[PanchayatPopPage] ========== Query onSuccess END ==========");
    }
  });
  
  // Log query state changes
  useEffect(() => {
    const targetUniqueId = "00642201";
    console.log("[PanchayatPopPage] Query state changed:", {
      isSupervisor: isSupervisorUser,
      isLoading: masterDataQuery.isLoading,
      isError: masterDataQuery.isError,
      isSuccess: masterDataQuery.isSuccess,
      dataLength: masterDataQuery.data?.length || 0,
      hasTarget: masterDataQuery.data?.some(r => r.uniqueId === targetUniqueId) || false,
      enabled: isSupervisor ? Boolean(user?.id) : Boolean(effectiveStateId)
    });
    
    if (masterDataQuery.data && isSupervisor) {
      const targetRecord = masterDataQuery.data.find(r => r.uniqueId === targetUniqueId);
      if (targetRecord) {
        console.log(`[PanchayatPopPage] ✓✓✓ TARGET ${targetUniqueId} FOUND IN masterDataQuery.data ✓✓✓`);
      }
    }
  }, [masterDataQuery.isLoading, masterDataQuery.isError, masterDataQuery.isSuccess, masterDataQuery.data, isSupervisor, user?.id, effectiveStateId]);

  // Auto-populate district code
  useEffect(() => {
    // For supervisors with selected master, use values from record
    if (isSupervisor && selectedMasterId) {
      const selectedRecord = masterDataQuery.data?.find(r => r.id === selectedMasterId);
      console.log("[PanchayatPopPage] Auto-populate codes effect:", {
        isSupervisor: isSupervisorUser,
        selectedMasterId,
        foundRecord: !!selectedRecord,
        recordUniqueId: selectedRecord?.uniqueId,
        extras: selectedRecord?.extras
      });
      
      if (selectedRecord) {
        const districtCodeValue = selectedRecord.extras?.find(e => e.key === "districtCode")?.value || "";
        const blockCodeValue = selectedRecord.extras?.find(e => e.key === "blockCode")?.value || "";
        const lgdCodeValue = selectedRecord.extras?.find(e => e.key === "lgdCode")?.value || "";
        
        console.log("[PanchayatPopPage] Setting codes:", {
          districtCode: districtCodeValue,
          blockCode: blockCodeValue,
          lgdCode: lgdCodeValue
        });
        
        setDistrictCode(districtCodeValue);
        setBlockCode(blockCodeValue);
        setLgdCode(lgdCodeValue);
        return;
      }
    }
    
    // For non-supervisors or when no record selected, use API calls
    if (effectiveStateId && districtId) {
      getDistrictCode(effectiveStateId, districtId).then((result) => {
        setDistrictCode(result.districtCode || "");
      });
    } else {
      setDistrictCode("");
    }
  }, [effectiveStateId, districtId, isSupervisor, selectedMasterId, masterDataQuery.data]);

  // Auto-populate block code
  useEffect(() => {
    // For supervisors with selected master, use values from record
    if (isSupervisor && selectedMasterId) {
      const selectedRecord = masterDataQuery.data?.find(r => r.id === selectedMasterId);
      if (selectedRecord) {
        const blockCodeValue = selectedRecord.extras?.find(e => e.key === "blockCode")?.value || "";
        setBlockCode(blockCodeValue);
        return;
      }
    }
    
    // For non-supervisors or when no record selected, use API calls
    if (effectiveStateId && districtId && blockName) {
      getBlockCode(effectiveStateId, districtId, blockName).then((result) => {
        setBlockCode(result.blockCode || "");
      });
    } else {
      setBlockCode("");
    }
  }, [effectiveStateId, districtId, blockName, isSupervisor, selectedMasterId, masterDataQuery.data]);

  // Auto-populate LGD code
  useEffect(() => {
    // For supervisors with selected master, use values from record
    if (isSupervisor && selectedMasterId) {
      const selectedRecord = masterDataQuery.data?.find(r => r.id === selectedMasterId);
      if (selectedRecord) {
        const lgdCodeValue = selectedRecord.extras?.find(e => e.key === "lgdCode")?.value || "";
        setLgdCode(lgdCodeValue);
        return;
      }
    }
    
    // For non-supervisors or when no record selected, use API calls
    if (effectiveStateId && districtId && blockName && panchayatName) {
      getLgdCode(effectiveStateId, districtId, blockName, panchayatName).then((result) => {
        setLgdCode(result.lgdCode || "");
      });
    } else {
      setLgdCode("");
    }
  }, [effectiveStateId, districtId, blockName, panchayatName, isSupervisor, selectedMasterId, masterDataQuery.data]);

  // Get unique values from master data
  // For supervisors, show only assigned records
  const uniqueBlocks = useMemo(() => {
    if (!masterDataQuery.data) return [];
    const blocks = new Set(masterDataQuery.data.map(row => row.block).filter(Boolean));
    return Array.from(blocks).sort();
  }, [masterDataQuery.data]);

  const uniqueOltLocations = useMemo(() => {
    if (!masterDataQuery.data) return [];
    const locations = new Set(masterDataQuery.data.map(row => row.popName).filter(Boolean));
    return Array.from(locations).sort();
  }, [masterDataQuery.data]);

  const uniquePanchayatNames = useMemo(() => {
    if (!masterDataQuery.data) return [];
    const filtered = blockName
      ? masterDataQuery.data.filter(row => row.block === blockName)
      : masterDataQuery.data;
    const panchayats = new Set(filtered.map(row => row.gramPanchayat).filter(Boolean));
    return Array.from(panchayats).sort();
  }, [masterDataQuery.data, blockName]);

  // For supervisors: get assigned records grouped by panchayat/block/district
  const assignedRecords = useMemo(() => {
    console.log("[PanchayatPopPage] Computing assignedRecords:", {
      isSupervisor: isSupervisorUser,
      hasData: !!masterDataQuery.data,
      dataLength: masterDataQuery.data?.length || 0,
      isLoading: masterDataQuery.isLoading,
      isError: masterDataQuery.isError
    });
    
    if (!isSupervisor || !masterDataQuery.data) {
      console.log("[PanchayatPopPage] No assigned records (isSupervisor:", isSupervisor, ", hasData:", !!masterDataQuery.data, ")");
      return [];
    }
    
    const records = masterDataQuery.data.map(record => {
      const mapped = {
        id: record.id,
        state: record.stateId,
        district: record.districtId,
        blockName: record.block,
        panchayatName: record.gramPanchayat,
        oltLocation: record.popName,
        lgdCode: record.extras?.find(e => e.key === "lgdCode")?.value || "",
        districtCode: record.extras?.find(e => e.key === "districtCode")?.value || "",
        blockCode: record.extras?.find(e => e.key === "blockCode")?.value || "",
        oldCode: record.extras?.find(e => e.key === "oldCode")?.value || record.uniqueId || "",
        record
      };
      console.log("[PanchayatPopPage] Mapped record:", {
        uniqueId: record.uniqueId,
        id: mapped.id,
        blockName: mapped.blockName,
        panchayatName: mapped.panchayatName,
        state: mapped.state,
        district: mapped.district
      });
      return mapped;
    });
    
    console.log("[PanchayatPopPage] Total assigned records:", records.length);
    return records;
  }, [masterDataQuery.data, isSupervisor, masterDataQuery.isLoading, masterDataQuery.isError]);

  const surveysQuery = useQuery({
    queryKey: ["panchayat-pop-surveys", effectiveStateId ?? "none", districtId ?? "all"],
    queryFn: () => listPanchayatPopSurveys(effectiveStateId || undefined, districtId || undefined),
    enabled: Boolean(effectiveStateId) && !(isSupervisorUser && selectedMasterId), // Don't fetch surveys list for supervisors with selected record
    retry: 1,
    onError: (error) => {
      console.error("[PanchayatPopPage] Error loading surveys:", error);
    }
  });

  const createMutation = useMutation({
    mutationFn: createPanchayatPopSurvey,
    onSuccess: async (data) => {
      console.log("[PanchayatPopPage] ========== SURVEY CREATED ==========");
      console.log("[PanchayatPopPage] Created survey:", data);
      console.log("[PanchayatPopPage] User ID:", user?.id);
      console.log("[PanchayatPopPage] Invalidating queries...");
      
      // Invalidate all relevant queries
      await queryClient.invalidateQueries({ queryKey: ["panchayat-pop-surveys"] });
      await queryClient.invalidateQueries({ queryKey: ["supervisor-surveys", user?.id] });
      await queryClient.invalidateQueries({ queryKey: ["surveys-for-approval"] });
      
      console.log("[PanchayatPopPage] Queries invalidated");
      resetForm();
      setToast({ message: "Survey created successfully.", tone: "success" });
    },
    onError: (error) => {
      console.error("[PanchayatPopPage] Failed to create survey:", error);
      setToast({ message: "Failed to create survey. Please try again.", tone: "error" });
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdatePanchayatPopSurveyDto }) =>
      updatePanchayatPopSurvey(id, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["panchayat-pop-surveys"] });
      setEditingSurvey(null);
      resetForm();
      setToast({ message: "Survey updated successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to update survey. Please try again.", tone: "error" });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: deletePanchayatPopSurvey,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["panchayat-pop-surveys"] });
      setToast({ message: "Survey deleted successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to delete survey. Please try again.", tone: "error" });
    }
  });

  const verifyMutation = useMutation({
    mutationFn: verifyPanchayatPopSurvey,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["panchayat-pop-surveys"] });
      setToast({ message: "Survey verified successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to verify survey. Please try again.", tone: "error" });
    }
  });

  const resetForm = () => {
    setStateId("");
    setDistrictId("");
    setBlockName("");
    setOltLocation("");
    setPanchayatName("");
    setDistrictCode("");
    setBlockCode("");
    setLgdCode("");
    setSelectedMasterId("");
    setFormData({
      contactName: "",
      contactPhone: "",
      remarks: "",
      surveyData: {}
    });
  };

  const handleSubmit = () => {
    // For supervisors, use selectedMasterId; for others, find by filters
    let masterRecord;
    if (isSupervisor && selectedMasterId) {
      masterRecord = masterDataQuery.data?.find(row => row.id === selectedMasterId);
      if (!masterRecord) {
        setToast({ message: "Please select an assigned area.", tone: "error" });
        return;
      }
    } else {
      if (!effectiveStateId || !districtId) {
        setToast({ message: "Please select State and District.", tone: "error" });
        return;
      }

      // Find master record
      masterRecord = masterDataQuery.data?.find(
        row => row.stateId === effectiveStateId &&
          row.districtId === districtId &&
          row.block === blockName &&
          row.popName === oltLocation &&
          row.gramPanchayat === panchayatName
      );

      if (!masterRecord) {
        setToast({ message: "No matching master data found. Please check your selections.", tone: "error" });
        return;
      }
    }

    // Convert boolean fields to "Yes"/"No" strings for backend compatibility
    const processedSurveyData = { ...formData.surveyData };
    if (typeof processedSurveyData.switchBoardType === 'boolean') {
      processedSurveyData.switchBoardType = processedSurveyData.switchBoardType ? "Yes" : "No";
    }
    if (typeof processedSurveyData.powerSockets === 'boolean') {
      processedSurveyData.powerSockets = processedSurveyData.powerSockets ? "Yes" : "No";
    }
    if (typeof processedSurveyData.powerInterruptionFrequency === 'boolean') {
      processedSurveyData.powerInterruptionFrequency = processedSurveyData.powerInterruptionFrequency ? "Yes" : "No";
    }
    if (typeof processedSurveyData.earthingAccessoriesRequirement === 'boolean') {
      processedSurveyData.earthingAccessoriesRequirement = processedSurveyData.earthingAccessoriesRequirement ? "Yes" : "No";
    }
    if (typeof processedSurveyData.dgAutomaticOrManualStart === 'boolean') {
      processedSurveyData.dgAutomaticOrManualStart = processedSurveyData.dgAutomaticOrManualStart ? "Yes" : "No";
    }

    // Clean processedSurveyData - remove fields that shouldn't be in surveyData
    const cleanedProcessedData = { ...processedSurveyData };
    // Remove fields that are not allowed in surveyData according to DTO validation
    delete (cleanedProcessedData as any).stateName;
    delete (cleanedProcessedData as any).districtName;
    delete (cleanedProcessedData as any).oldCode;
    delete (cleanedProcessedData as any).contactName;
    delete (cleanedProcessedData as any).contactPhone;
    
    const surveyData = {
      stateId: effectiveStateId,
      districtId,
      blockName,
      oltLocation,
      panchayatName,
      districtCode,
      blockCode,
      lgdCode,
      ...cleanedProcessedData
    };

    if (editingSurvey) {
      updateMutation.mutate({
        id: editingSurvey.id,
        dto: {
          ...formData,
          surveyData
        }
      });
    } else {
      console.log("[PanchayatPopPage] ========== CALLING CREATE MUTATION ==========");
      console.log("[PanchayatPopPage] Create payload:", {
        masterId: masterRecord.id,
        stateId: effectiveStateId,
        districtId,
        contactName: formData.contactName,
        contactPhone: formData.contactPhone,
        remarks: formData.remarks,
        surveyDataKeys: Object.keys(surveyData || {})
      });
      
      createMutation.mutate({
        masterId: masterRecord.id,
        stateId: effectiveStateId,
        districtId,
        ...formData,
        surveyData
      });
    }
  };

  const handleToggleChange = (field: string, value: boolean) => {
    setFormData(prev => ({
      ...prev,
      surveyData: {
        ...prev.surveyData,
        [field]: value
      }
    }));
  };

  const handleTextChange = (field: string, value: string) => {
    if (field.startsWith("surveyData.")) {
      const surveyField = field.replace("surveyData.", "");
      setFormData(prev => ({
        ...prev,
        surveyData: {
          ...prev.surveyData,
          [surveyField]: value
        }
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        [field]: value
      }));
    }
  };

  useEffect(() => {
    // Only auto-set state if not a supervisor (supervisors get state from assigned records)
    if (user?.stateId && !isSupervisor) {
      setStateId(user.stateId);
    }
  }, [user?.stateId, isSupervisor]);

  // For supervisors: Auto-select first assigned record if only one exists
  useEffect(() => {
    const targetUniqueId = "00642201";
    console.log("[PanchayatPopPage] ========== Auto-select effect START ==========");
    console.log("[PanchayatPopPage] Auto-select effect state:", {
      isSupervisor: isSupervisorUser,
      assignedRecordsLength: assignedRecords.length,
      selectedMasterId,
      hasFirstRecord: assignedRecords[0]?.record ? true : false,
      firstRecordUniqueId: assignedRecords[0]?.record?.uniqueId
    });
    
    // Check if target record is in assignedRecords
    const targetRecord = assignedRecords.find(r => r.record.uniqueId === targetUniqueId);
    if (targetRecord) {
      console.log(`[PanchayatPopPage] ✓✓✓ TARGET RECORD ${targetUniqueId} FOUND IN assignedRecords ✓✓✓`);
    } else {
      console.log(`[PanchayatPopPage] ⚠️ Target record ${targetUniqueId} NOT in assignedRecords`);
      console.log("[PanchayatPopPage] Available unique IDs:", assignedRecords.map(r => r.record.uniqueId).join(', '));
    }
    
    // Auto-select if only one record exists
    if (isSupervisor && assignedRecords.length === 1 && !selectedMasterId && assignedRecords[0].record) {
      const firstRecord = assignedRecords[0];
      const record = firstRecord.record;
      const isTarget = record.uniqueId === targetUniqueId;
      
      console.log(`[PanchayatPopPage] ${isTarget ? '✓✓✓' : ''} Auto-selecting first record${isTarget ? ' (TARGET)' : ''}:`, {
        uniqueId: record.uniqueId,
        id: firstRecord.id,
        stateId: record.stateId,
        districtId: record.districtId,
        block: record.block,
        panchayat: record.gramPanchayat,
        popName: record.popName
      });
      
      setSelectedMasterId(firstRecord.id);
      setStateId(record.stateId || "");
      setDistrictId(record.districtId || "");
      setBlockName(record.block || "");
      setOltLocation(record.popName || "");
      setPanchayatName(record.gramPanchayat || "");
      // Codes will be set by useEffect when selectedMasterId changes
      setFormData(prev => ({
        ...prev,
        contactName: contactDisplayName,
        contactPhone: contactDisplayPhone
      }));
      
      console.log(`[PanchayatPopPage] ${isTarget ? '✓✓✓' : ''} Auto-selection complete${isTarget ? ' (TARGET RECORD SELECTED)' : ''}`);
    } else if (isSupervisor && assignedRecords.length > 1) {
      console.log("[PanchayatPopPage] Multiple records available, user must select manually");
    } else if (isSupervisor && assignedRecords.length === 0) {
      console.log("[PanchayatPopPage] ⚠️ No assigned records available for auto-selection");
    }
    console.log("[PanchayatPopPage] ========== Auto-select effect END ==========");
  }, [isSupervisor, assignedRecords, selectedMasterId, user, contactDisplayName, contactDisplayPhone]);

  // Update contact info when user data becomes available and a record is selected
  useEffect(() => {
    if (isSupervisorUser && selectedMasterId) {
      console.log("[PanchayatPopPage] ========== Update Contact Info Effect ==========");
      console.log("[PanchayatPopPage] User data:", {
        firstName: user?.firstName,
        lastName: user?.lastName,
        phone: user?.phone,
        username: user?.username
      });
      console.log("[PanchayatPopPage] Computed values:", {
        contactDisplayName,
        contactDisplayPhone
      });
      
      if (contactDisplayName || contactDisplayPhone) {
        setFormData(prev => ({
          ...prev,
          contactName: contactDisplayName,
          contactPhone: contactDisplayPhone
        }));
        console.log("[PanchayatPopPage] ✓ Contact info updated in formData:", {
          contactName: contactDisplayName,
          contactPhone: contactDisplayPhone
        });
      } else {
        console.log("[PanchayatPopPage] ⚠️ No contact info available to update");
      }
      console.log("[PanchayatPopPage] ========== Update Contact Info Effect END ==========");
    }
  }, [isSupervisorUser, selectedMasterId, contactDisplayName, contactDisplayPhone, user?.firstName, user?.lastName, user?.phone, user?.username]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Load editing survey data
  useEffect(() => {
    if (editingSurvey) {
      setStateId(editingSurvey.stateId);
      setDistrictId(editingSurvey.districtId);
      setSelectedMasterId(editingSurvey.masterId);
      
      // Convert string "Yes"/"No" back to booleans for toggle fields
      const processedSurveyData = editingSurvey.surveyData ? { ...editingSurvey.surveyData } : {};
      if (typeof processedSurveyData.switchBoardType === 'string') {
        processedSurveyData.switchBoardType = processedSurveyData.switchBoardType === "Yes";
      }
      if (typeof processedSurveyData.powerSockets === 'string') {
        processedSurveyData.powerSockets = processedSurveyData.powerSockets === "Yes";
      }
      if (typeof processedSurveyData.powerInterruptionFrequency === 'string') {
        processedSurveyData.powerInterruptionFrequency = processedSurveyData.powerInterruptionFrequency === "Yes";
      }
      if (typeof processedSurveyData.earthingAccessoriesRequirement === 'string') {
        processedSurveyData.earthingAccessoriesRequirement = processedSurveyData.earthingAccessoriesRequirement === "Yes";
      }
      if (typeof processedSurveyData.dgAutomaticOrManualStart === 'string') {
        processedSurveyData.dgAutomaticOrManualStart = processedSurveyData.dgAutomaticOrManualStart === "Yes" || processedSurveyData.dgAutomaticOrManualStart === "true";
      }
      
      setFormData({
        contactName: editingSurvey.contactName || "",
        contactPhone: editingSurvey.contactPhone || "",
        remarks: editingSurvey.remarks || "",
        projectManagerComments: editingSurvey.projectManagerComments || "",
        projectHeadComments: editingSurvey.projectHeadComments || "",
        surveyData: processedSurveyData
      });
      if (editingSurvey.surveyData) {
        setBlockName(editingSurvey.surveyData.blockName || "");
        setOltLocation(editingSurvey.surveyData.oltLocation || "");
        setPanchayatName(editingSurvey.surveyData.panchayatName || "");
        setDistrictCode(editingSurvey.surveyData.districtCode || "");
        setBlockCode(editingSurvey.surveyData.blockCode || "");
        setLgdCode(editingSurvey.surveyData.lgdCode || "");
      }
    }
  }, [editingSurvey]);

  return (
    <div className="space-y-6">
      {toast ? <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <Seo title="Panchayat POP" description="Multi-step survey workflows for POP." />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Panchayat POP Surveys</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Create, edit, verify, and track POP survey submissions.
          </p>
        </div>
        {editingSurvey && (
          <Button variant="ghost" onClick={() => {
            setEditingSurvey(null);
            resetForm();
          }}>
            Cancel Edit
          </Button>
        )}
      </div>

      <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold">
            {editingSurvey ? "Edit Survey" : "Create New Survey"}
          </h2>
        </div>
          
          {statesQuery.isError && (
            <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 rounded-xl">
              <p className="text-sm text-rose-600 dark:text-rose-400 mb-2">
                Error loading states: {(() => {
                  const error = statesQuery.error as any;
                  if (error?.response?.status === 401) {
                    return "Authentication failed. Please sign out and sign in again.";
                  }
                  if (error?.response?.status === 403) {
                    return "You don't have permission to access states.";
                  }
                  return error?.response?.data?.message || error?.message || "Please refresh the page.";
                })()}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => statesQuery.refetch()}
                  className="text-xs"
                >
                  Retry
                </Button>
                {(statesQuery.error as any)?.response?.status === 401 && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      window.location.href = "/login";
                    }}
                    className="text-xs"
                  >
                    Sign In Again
                  </Button>
                )}
              </div>
            </div>
          )}

          <div className="space-y-6">
            {/* For Supervisors: Show assigned records selector */}
            {isSupervisor && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-900/20">
                <h3 className="text-base font-semibold mb-3 text-blue-900 dark:text-blue-100">
                  My Assigned Areas
                </h3>
                {masterDataQuery.isLoading ? (
                  <p className="text-sm text-blue-700 dark:text-blue-300">Loading assigned areas...</p>
                ) : masterDataQuery.isError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-800 dark:bg-red-900/20">
                    <p className="text-sm text-red-700 dark:text-red-300">
                      Error loading assigned areas. Please try again.
                    </p>
                  </div>
                ) : assignedRecords.length > 0 ? (
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-blue-900 dark:text-blue-100">
                      Assigned Panchayat/Block/District
                    </label>
                    <select
                      className="w-full rounded-xl border border-blue-300 bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-blue-500 dark:border-blue-700 dark:bg-black dark:text-white dark:focus:ring-blue-400"
                      value={selectedMasterId || ""}
                      onChange={(e) => {
                        const selectedId = e.target.value;
                        const selected = assignedRecords.find(r => r.id === selectedId);
                        if (selected && selected.record) {
                          const record = selected.record;
                          console.log("Selected record:", record);
                          setSelectedMasterId(selectedId);
                          setStateId(record.stateId || "");
                          setDistrictId(record.districtId || "");
                          setBlockName(record.block || "");
                          setOltLocation(record.popName || "");
                          setPanchayatName(record.gramPanchayat || "");
                          // Codes will be auto-populated by useEffect when selectedMasterId changes
                          setFormData(prev => ({
                            ...prev,
                            contactName: contactDisplayName,
                            contactPhone: contactDisplayPhone
                          }));
                        } else {
                          setSelectedMasterId("");
                          setStateId("");
                          setDistrictId("");
                          setBlockName("");
                          setOltLocation("");
                          setPanchayatName("");
                          setDistrictCode("");
                          setBlockCode("");
                          setLgdCode("");
                        }
                      }}
                    >
                      <option value="">Select an assigned area</option>
                      {assignedRecords.map((record) => (
                        <option key={record.id} value={record.id}>
                          {record.blockName} - {record.panchayatName} ({record.oltLocation})
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">
                      {assignedRecords.length} assigned area{assignedRecords.length !== 1 ? 's' : ''} available
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-900/20">
                    <p className="text-sm text-amber-700 dark:text-amber-300">
                      No areas assigned to you yet. Please contact your District Manager.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Dropdown Fields Section */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">State</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={stateId}
                  onChange={(e) => {
                    setStateId(e.target.value);
                    setDistrictId("");
                    setBlockName("");
                    setOltLocation("");
                    setPanchayatName("");
                    setSelectedMasterId("");
                  }}
                  disabled={isStateLocked || (isSupervisor && selectedMasterId)}
                >
                  <option value="">Select a state</option>
                  {statesQuery.isLoading && <option disabled>Loading states...</option>}
                  {statesQuery.data?.map((state) => (
                    <option key={state.id} value={state.id}>
                      {state.name}
                    </option>
                  ))}
                  {statesQuery.isError && <option disabled>Error loading states</option>}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">District</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={districtId}
                  onChange={(e) => {
                    setDistrictId(e.target.value);
                    setBlockName("");
                    setOltLocation("");
                    setPanchayatName("");
                    setSelectedMasterId("");
                  }}
                  disabled={!stateId || (isSupervisor && selectedMasterId)}
                >
                  <option value="">Select a district</option>
                  {districtsQuery.data?.map((district) => (
                    <option key={district.id} value={district.id}>
                      {district.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">District Code</label>
                <TextInput
                  value={districtCode}
                  readOnly
                  className="bg-neutral-100 dark:bg-neutral-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">Block Name</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={blockName}
                  onChange={(e) => {
                    setBlockName(e.target.value);
                    setPanchayatName("");
                    setSelectedMasterId("");
                  }}
                  disabled={!districtId || (isSupervisor && selectedMasterId)}
                >
                  <option value="">Select a block</option>
                  {uniqueBlocks.map((block) => (
                    <option key={block} value={block}>
                      {block}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">Block Code</label>
                <TextInput
                  value={blockCode}
                  readOnly
                  className="bg-neutral-100 dark:bg-neutral-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">OLT Location</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={oltLocation}
                  onChange={(e) => {
                    setOltLocation(e.target.value);
                    setSelectedMasterId("");
                  }}
                  disabled={!districtId || (isSupervisor && selectedMasterId)}
                >
                  <option value="">Select OLT location</option>
                  {uniqueOltLocations.map((location) => (
                    <option key={location} value={location}>
                      {location}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">Panchayat Name</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={panchayatName}
                  onChange={(e) => {
                    setPanchayatName(e.target.value);
                    setSelectedMasterId("");
                  }}
                  disabled={!blockName || (isSupervisor && selectedMasterId)}
                >
                  <option value="">Select panchayat</option>
                  {uniquePanchayatNames.map((panchayat) => (
                    <option key={panchayat} value={panchayat}>
                      {panchayat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">LGD Code</label>
                <TextInput
                  value={lgdCode}
                  readOnly
                  className="bg-neutral-100 dark:bg-neutral-900"
                />
              </div>
              {isSupervisor && selectedMasterId && (
                <div className="space-y-1">
                  <label className="text-sm font-medium text-black dark:text-white">Old Code</label>
                  <TextInput
                    value={masterDataQuery.data?.find(m => m.id === selectedMasterId)?.uniqueId || ""}
                    readOnly
                    className="bg-neutral-100 dark:bg-neutral-900"
                  />
                </div>
              )}
            </div>

            {/* Contact Information */}
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <h3 className="text-base font-semibold mb-4">Contact Information</h3>
              <div className="grid gap-4 md:grid-cols-2">
                <TextInput
                  label="Contact Name"
                  value={formData.contactName || ""}
                  onChange={(e) => handleTextChange("contactName", e.target.value)}
                />
                <TextInput
                  label="Contact Phone"
                  value={formData.contactPhone || ""}
                  onChange={(e) => handleTextChange("contactPhone", e.target.value)}
                />
              </div>
            </div>

            {/* Yes/No Toggle Fields */}
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <h3 className="text-base font-semibold mb-4">Availability & Infrastructure</h3>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <Toggle
                  label="Pucca Bhawan Availability"
                  checked={formData.surveyData?.puccaBhawanAvailability || false}
                  onChange={(e) => handleToggleChange("puccaBhawanAvailability", e.target.checked)}
                />
                <Toggle
                  label="Security"
                  checked={formData.surveyData?.security || false}
                  onChange={(e) => handleToggleChange("security", e.target.checked)}
                />
                <Toggle
                  label="Electricity / EB availability"
                  checked={formData.surveyData?.electricityEBAvailability || false}
                  onChange={(e) => handleToggleChange("electricityEBAvailability", e.target.checked)}
                />
                <Toggle
                  label="Earthing"
                  checked={formData.surveyData?.earthingAvailable || false}
                  onChange={(e) => handleToggleChange("earthingAvailable", e.target.checked)}
                />
                <Toggle
                  label="Diesel Generator Available"
                  checked={formData.surveyData?.dieselGeneratorAvailable || false}
                  onChange={(e) => handleToggleChange("dieselGeneratorAvailable", e.target.checked)}
                />
                <Toggle
                  label="SMPS Available"
                  checked={formData.surveyData?.smpsAvailable || false}
                  onChange={(e) => handleToggleChange("smpsAvailable", e.target.checked)}
                />
                <Toggle
                  label="Battery Bank Available"
                  checked={formData.surveyData?.batteryBankAvailable || false}
                  onChange={(e) => handleToggleChange("batteryBankAvailable", e.target.checked)}
                />
                <Toggle
                  label="UPS Available"
                  checked={formData.surveyData?.upsAvailable || false}
                  onChange={(e) => handleToggleChange("upsAvailable", e.target.checked)}
                />
                <Toggle
                  label="PIA Sign Off"
                  checked={formData.surveyData?.piaSignOff || false}
                  onChange={(e) => handleToggleChange("piaSignOff", e.target.checked)}
                />
                <Toggle
                  label="SIA Sign off"
                  checked={formData.surveyData?.siaSignOff || false}
                  onChange={(e) => handleToggleChange("siaSignOff", e.target.checked)}
                />
                <Toggle
                  label="TPA Sign off"
                  checked={formData.surveyData?.tpaSignOff || false}
                  onChange={(e) => handleToggleChange("tpaSignOff", e.target.checked)}
                />
              </div>
            </div>

            {/* Electricity / EB availability Card - Only show if toggle is Yes */}
            {(formData.surveyData?.electricityEBAvailability) && (
              <div className="border-t border-black/10 dark:border-white/10 pt-6">
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-6 dark:border-blue-800 dark:bg-blue-900/20">
                  <h3 className="text-base font-semibold mb-4 text-blue-900 dark:text-blue-100">Electricity / EB availability</h3>
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-2">
                    <label className="text-sm font-medium text-black dark:text-white">Phase (Single or Three phase)</label>
                    <div className="flex gap-4">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="phase"
                          value="Single"
                          checked={formData.surveyData?.phase === "Single"}
                          onChange={(e) => handleTextChange("surveyData.phase", e.target.value)}
                          className="h-4 w-4 text-blue-600 focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400"
                        />
                        <span className="text-sm text-black dark:text-white">Single</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="phase"
                          value="Three"
                          checked={formData.surveyData?.phase === "Three"}
                          onChange={(e) => handleTextChange("surveyData.phase", e.target.value)}
                          className="h-4 w-4 text-blue-600 focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400"
                        />
                        <span className="text-sm text-black dark:text-white">Three</span>
                      </label>
                    </div>
                  </div>
                  <TextInput
                    label="In Hours"
                    type="number"
                    value={formData.surveyData?.electricityHours || ""}
                    onChange={(e) => handleTextChange("surveyData.electricityHours", e.target.value)}
                  />
                  <Toggle
                    label="Switch board type"
                    checked={formData.surveyData?.switchBoardType || false}
                    onChange={(e) => handleToggleChange("switchBoardType", e.target.checked)}
                  />
                  <Toggle
                    label="Power sockets"
                    checked={formData.surveyData?.powerSockets || false}
                    onChange={(e) => handleToggleChange("powerSockets", e.target.checked)}
                  />
                  <Toggle
                    label="Power interruption frequency in a month"
                    checked={formData.surveyData?.powerInterruptionFrequency || false}
                    onChange={(e) => handleToggleChange("powerInterruptionFrequency", e.target.checked)}
                  />
                </div>
              </div>
            </div>
            )}

            {/* Earthing Card - Only show if toggle is Yes */}
            {(formData.surveyData?.earthingAvailable) && (
              <div className="border-t border-black/10 dark:border-white/10 pt-6">
                <div className="rounded-xl border border-green-200 bg-green-50 p-6 dark:border-green-800 dark:bg-green-900/20">
                  <h3 className="text-base font-semibold mb-4 text-green-900 dark:text-green-100">Earthing</h3>
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    <Toggle
                      label="If Earthing point No, Requirement of Earthing accessories"
                      checked={formData.surveyData?.earthingAccessoriesRequirement || false}
                      onChange={(e) => handleToggleChange("earthingAccessoriesRequirement", e.target.checked)}
                    />
                    <Toggle
                      label="Rack Space Available"
                      checked={formData.surveyData?.rackSpaceAvailable || false}
                      onChange={(e) => handleToggleChange("rackSpaceAvailable", e.target.checked)}
                    />
                    <TextInput
                      label="Details"
                      value={formData.surveyData?.rackSpaceDetails || ""}
                      onChange={(e) => handleTextChange("surveyData.rackSpaceDetails", e.target.value)}
                      placeholder="Enter rack space details..."
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Diesel Generator Card - Only show if toggle is Yes */}
            {(formData.surveyData?.dieselGeneratorAvailable) && (
              <div className="border-t border-black/10 dark:border-white/10 pt-6">
                <div className="rounded-xl border border-purple-200 bg-purple-50 p-6 dark:border-purple-800 dark:bg-purple-900/20">
                  <h3 className="text-base font-semibold mb-4 text-purple-900 dark:text-purple-100">Diesel Generator</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <TextInput
                    label="Name and Model"
                    value={formData.surveyData?.dgNameAndModel || ""}
                    onChange={(e) => handleTextChange("surveyData.dgNameAndModel", e.target.value)}
                  />
                  <TextInput
                    label="Capacity in KVA"
                    value={formData.surveyData?.dgCapacityInKVA || ""}
                    onChange={(e) => handleTextChange("surveyData.dgCapacityInKVA", e.target.value)}
                  />
                  <TextInput
                    label="DG runtime (meter reading)"
                    type="number"
                    value={formData.surveyData?.dgRuntimeInHours || ""}
                    onChange={(e) => handleTextChange("surveyData.dgRuntimeInHours", e.target.value)}
                  />
                  <TextInput
                    label="DG consumption / hour"
                    value={formData.surveyData?.dgConsumptionPerHour || ""}
                    onChange={(e) => handleTextChange("surveyData.dgConsumptionPerHour", e.target.value)}
                  />
                  <Toggle
                    label="DG automatic start or manual start"
                    checked={typeof formData.surveyData?.dgAutomaticOrManualStart === 'boolean' 
                      ? formData.surveyData.dgAutomaticOrManualStart 
                      : formData.surveyData?.dgAutomaticOrManualStart === "Yes" || formData.surveyData?.dgAutomaticOrManualStart === "true"}
                    onChange={(e) => handleToggleChange("dgAutomaticOrManualStart", e.target.checked)}
                  />
                </div>
              </div>
            </div>
            )}

            {/* SMPS Card - Only show if toggle is Yes */}
            {(formData.surveyData?.smpsAvailable) && (
              <div className="border-t border-black/10 dark:border-white/10 pt-6">
                <div className="rounded-xl border border-orange-200 bg-orange-50 p-6 dark:border-orange-800 dark:bg-orange-900/20">
                  <h3 className="text-base font-semibold mb-4 text-orange-900 dark:text-orange-100">SMPS</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <TextInput
                    label="Name and Model"
                    value={formData.surveyData?.smpsNameAndModel || ""}
                    onChange={(e) => handleTextChange("surveyData.smpsNameAndModel", e.target.value)}
                  />
                  <TextInput
                    label="Power capacity in Watts"
                    value={formData.surveyData?.smpsPowerCapacityInWatts || ""}
                    onChange={(e) => handleTextChange("surveyData.smpsPowerCapacityInWatts", e.target.value)}
                  />
                  <TextInput
                    label="Total no. of rectifiers"
                    value={formData.surveyData?.totalNoOfRectifiers || ""}
                    onChange={(e) => handleTextChange("surveyData.totalNoOfRectifiers", e.target.value)}
                  />
                  <Toggle
                    label="Low Voltage Directive available"
                    checked={formData.surveyData?.lowVoltageDirectiveAvailable || false}
                    onChange={(e) => handleToggleChange("lowVoltageDirectiveAvailable", e.target.checked)}
                  />
                </div>
              </div>
            </div>
            )}

            {/* Battery Bank Card - Only show if toggle is Yes */}
            {(formData.surveyData?.batteryBankAvailable) && (
              <div className="border-t border-black/10 dark:border-white/10 pt-6">
                <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-6 dark:border-yellow-800 dark:bg-yellow-900/20">
                  <h3 className="text-base font-semibold mb-4 text-yellow-900 dark:text-yellow-100">Battery Bank</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <TextInput
                    label="Name and Model"
                    value={formData.surveyData?.batteryNameAndModel || ""}
                    onChange={(e) => handleTextChange("surveyData.batteryNameAndModel", e.target.value)}
                  />
                  <TextInput
                    label="Capacity of battery in AH"
                    value={formData.surveyData?.batteryCapacityInAH || ""}
                    onChange={(e) => handleTextChange("surveyData.batteryCapacityInAH", e.target.value)}
                  />
                  <TextInput
                    label="No. of Batteries"
                    value={formData.surveyData?.noOfBatteries || ""}
                    onChange={(e) => handleTextChange("surveyData.noOfBatteries", e.target.value)}
                  />
                  <TextInput
                    label="Dimension of battery"
                    value={formData.surveyData?.dimensionOfBattery || ""}
                    onChange={(e) => handleTextChange("surveyData.dimensionOfBattery", e.target.value)}
                  />
                </div>
              </div>
            </div>
            )}

            {/* UPS Card - Only show if toggle is Yes */}
            {(formData.surveyData?.upsAvailable) && (
              <div className="border-t border-black/10 dark:border-white/10 pt-6">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-6 dark:border-indigo-800 dark:bg-indigo-900/20">
                  <h3 className="text-base font-semibold mb-4 text-indigo-900 dark:text-indigo-100">UPS</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <TextInput
                    label="Name and Model"
                    value={formData.surveyData?.upsNameAndModel || ""}
                    onChange={(e) => handleTextChange("surveyData.upsNameAndModel", e.target.value)}
                  />
                  <TextInput
                    label="Capacity of battery in AH"
                    value={formData.surveyData?.upsCapacityInAH || ""}
                    onChange={(e) => handleTextChange("surveyData.upsCapacityInAH", e.target.value)}
                  />
                  <TextInput
                    label="Backup in hours"
                    value={formData.surveyData?.backupInHours || ""}
                    onChange={(e) => handleTextChange("surveyData.backupInHours", e.target.value)}
                  />
                  <Toggle
                    label="Site photographs attached"
                    checked={formData.surveyData?.sitePhotographsAttached || false}
                    onChange={(e) => handleToggleChange("sitePhotographsAttached", e.target.checked)}
                  />
                </div>
              </div>
            </div>
            )}

            {/* Site Survey Action Register Card */}
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <div className="rounded-xl border border-teal-200 bg-teal-50 p-6 dark:border-teal-800 dark:bg-teal-900/20">
                <h3 className="text-base font-semibold mb-4 text-teal-900 dark:text-teal-100">Site Survey Action Register</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <TextInput
                    label="Survey Engineer Name"
                    value={formData.surveyData?.surveyEngineerName || ""}
                    onChange={(e) => handleTextChange("surveyData.surveyEngineerName", e.target.value)}
                  />
                  <TextInput
                    label="Signature"
                    value={formData.surveyData?.signature || ""}
                    onChange={(e) => handleTextChange("surveyData.signature", e.target.value)}
                  />
                  <TextInput
                    label="Survey Date"
                    type="date"
                    value={formData.surveyData?.surveyDate || ""}
                    onChange={(e) => handleTextChange("surveyData.surveyDate", e.target.value)}
                  />
                  <TextInput
                    label="Survey Forward Date for TPA and SIA assessment"
                    type="date"
                    value={formData.surveyData?.surveyForwardDateForTPAAndSIAAssessment || ""}
                    onChange={(e) => handleTextChange("surveyData.surveyForwardDateForTPAAndSIAAssessment", e.target.value)}
                  />
                  <div className="md:col-span-2 lg:col-span-3">
                    <label className="text-sm font-medium text-black dark:text-white mb-2 block">
                      Remarks (If Any)
                    </label>
                    <textarea
                      className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                      rows={3}
                      value={formData.remarks || ""}
                      onChange={(e) => handleTextChange("remarks", e.target.value)}
                      placeholder="Enter remarks..."
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* SIA use only Card */}
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <div className="rounded-xl border border-cyan-200 bg-cyan-50 p-6 dark:border-cyan-800 dark:bg-cyan-900/20">
                <h3 className="text-base font-semibold mb-4 text-cyan-900 dark:text-cyan-100">SIA use only</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <TextInput
                    label="SIA Name"
                    value={formData.surveyData?.siaName || ""}
                    onChange={(e) => handleTextChange("surveyData.siaName", e.target.value)}
                  />
                  <TextInput
                    label="Signature"
                    value={formData.surveyData?.siaSignature || ""}
                    onChange={(e) => handleTextChange("surveyData.siaSignature", e.target.value)}
                  />
                  <TextInput
                    label="Date"
                    type="date"
                    value={formData.surveyData?.siaDate || ""}
                    onChange={(e) => handleTextChange("surveyData.siaDate", e.target.value)}
                  />
                  <div className="md:col-span-2 lg:col-span-3">
                    <label className="text-sm font-medium text-black dark:text-white mb-2 block">
                      Remarks (If any)
                    </label>
                    <textarea
                      className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                      rows={3}
                      value={formData.surveyData?.siaRemarks || ""}
                      onChange={(e) => handleTextChange("surveyData.siaRemarks", e.target.value)}
                      placeholder="Enter SIA remarks..."
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* TPA use only Card */}
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <div className="rounded-xl border border-pink-200 bg-pink-50 p-6 dark:border-pink-800 dark:bg-pink-900/20">
                <h3 className="text-base font-semibold mb-4 text-pink-900 dark:text-pink-100">TPA use only</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <TextInput
                    label="TPA Name"
                    value={formData.surveyData?.tpaName || ""}
                    onChange={(e) => handleTextChange("surveyData.tpaName", e.target.value)}
                  />
                  <TextInput
                    label="Signature"
                    value={formData.surveyData?.tpaSignature || ""}
                    onChange={(e) => handleTextChange("surveyData.tpaSignature", e.target.value)}
                  />
                  <TextInput
                    label="Date"
                    type="date"
                    value={formData.surveyData?.tpaDate || ""}
                    onChange={(e) => handleTextChange("surveyData.tpaDate", e.target.value)}
                  />
                  <div className="md:col-span-2 lg:col-span-3">
                    <label className="text-sm font-medium text-black dark:text-white mb-2 block">
                      Remarks (If any)
                    </label>
                    <textarea
                      className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                      rows={3}
                      value={formData.surveyData?.tpaRemarks || ""}
                      onChange={(e) => handleTextChange("surveyData.tpaRemarks", e.target.value)}
                      placeholder="Enter TPA remarks..."
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Project Manager and Project Head Comments */}
            {canEdit && (
              <div className="border-t border-black/10 dark:border-white/10 pt-6">
                <h3 className="text-base font-semibold mb-4">Approval Comments</h3>
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium text-black dark:text-white mb-2 block">
                      Project Manager Comments
                    </label>
                    <textarea
                      className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                      rows={3}
                      value={formData.projectManagerComments || ""}
                      onChange={(e) => handleTextChange("projectManagerComments", e.target.value)}
                      placeholder="Enter project manager comments..."
                      disabled={user?.role !== RoleName.ProjectManager && user?.role !== RoleName.SuperUser}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-black dark:text-white mb-2 block">
                      Project Head Comments
                    </label>
                    <textarea
                      className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                      rows={3}
                      value={formData.projectHeadComments || ""}
                      onChange={(e) => handleTextChange("projectHeadComments", e.target.value)}
                      placeholder="Enter project head comments..."
                      disabled={user?.role !== RoleName.ProjectHead && user?.role !== RoleName.SuperUser}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Submit Buttons */}
            <div className="flex justify-end gap-3 pt-4 border-t border-black/10 dark:border-white/10">
              {editingSurvey && (
                <Button variant="ghost" onClick={() => {
                  setEditingSurvey(null);
                  resetForm();
                }}>
                  Cancel
                </Button>
              )}
              <Button
                onClick={handleSubmit}
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {editingSurvey ? "Update Survey" : "Create Survey"}
              </Button>
            </div>
          </div>
        </div>

      {/* Surveys List */}
      <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
          <h2 className="text-lg font-semibold mb-4">Surveys</h2>
          {surveysQuery.isLoading ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-300">Loading surveys...</p>
          ) : surveysQuery.data && surveysQuery.data.length > 0 ? (
            <div className="space-y-4">
              {surveysQuery.data.map((survey) => (
                <div
                  key={survey.id}
                  className="border border-black/10 dark:border-white/10 rounded-xl p-4"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium">
                        Status: <span className="capitalize">{survey.status.toLowerCase()}</span>
                      </p>
                      <p className="text-sm text-neutral-600 dark:text-neutral-300">
                        Created: {new Date(survey.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {canEdit && (
                        <Button variant="secondary" onClick={() => setEditingSurvey(survey)}>
                          Edit
                        </Button>
                      )}
                      {canVerify && survey.status !== "VERIFIED" && (
                        <Button
                          variant="secondary"
                          onClick={() => verifyMutation.mutate(survey.id)}
                        >
                          Verify
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            if (window.confirm("Delete this survey?")) {
                              deleteMutation.mutate(survey.id);
                            }
                          }}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-neutral-600 dark:text-neutral-300">No surveys found.</p>
          )}
        </div>
    </div>
  );
}
