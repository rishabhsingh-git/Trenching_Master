import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Seo } from "@/components/seo/Seo";
import { ROUTES } from "@/constants/routes";
import { STORAGE_KEYS } from "@/constants/storage";
import { useAuth } from "@/hooks/useAuth";
import { login as loginRequest, getCurrentUser } from "@/api/auth";

const LoginSchema = z.object({
  username: z.string().min(3, "Username is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

type LoginForm = z.infer<typeof LoginSchema>;

const RegisterSchema = z
  .object({
    username: z.string().min(3, "Username is required"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string().min(8, "Confirm your password"),
    role: z.enum(["PROJECT_MANAGER", "DISTRICT_MANAGER", "SUPERVISOR"]),
    state: z.string().min(2, "State is required"),
    district: z.string().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type RegisterForm = z.infer<typeof RegisterSchema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const mutation = useMutation({
    mutationFn: loginRequest,
  });
  const [activeTab, setActiveTab] = useState<"signin" | "register">("signin");
  const [registerMessage, setRegisterMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(LoginSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });

  const {
    register: registerField,
    handleSubmit: handleRegister,
    formState: { errors: registerErrors, isSubmitting: isRegistering },
    reset: resetRegister,
  } = useForm<RegisterForm>({
    resolver: zodResolver(RegisterSchema),
    defaultValues: {
      username: "",
      password: "",
      confirmPassword: "",
      role: "PROJECT_MANAGER",
      state: "",
      district: "",
    },
  });

  const onSubmit = async (data: LoginForm) => {
    const response = await mutation.mutateAsync({
      username: data.username,
      password: data.password,
      client: "web",
    });
    
    // Log the response to debug
    console.log("[LoginPage] ========== LOGIN RESPONSE ==========");
    console.log("[LoginPage] Login response:", {
      hasToken: !!response.accessToken,
      user: response.user,
      userKeys: response.user ? Object.keys(response.user) : [],
      firstName: response.user?.firstName,
      lastName: response.user?.lastName,
      phone: response.user?.phone
    });
    console.log("[LoginPage] ========== LOGIN RESPONSE END ==========");
    
    // Store the token first
    login(response.accessToken, response.user);
    
    // Fetch full user profile from /auth/me to get firstName, lastName, phone
    // This ensures we get the data from the JWT token which has the latest fields
    try {
      console.log("[LoginPage] ========== FETCHING /auth/me ==========");
      const fullUserProfile = await getCurrentUser();
      console.log("[LoginPage] Full user profile from /auth/me:", {
        ...fullUserProfile,
        hasFirstName: !!fullUserProfile?.firstName,
        hasLastName: !!fullUserProfile?.lastName,
        hasPhone: !!fullUserProfile?.phone,
        phoneValue: fullUserProfile?.phone,
        phoneType: typeof fullUserProfile?.phone,
        allKeys: fullUserProfile ? Object.keys(fullUserProfile) : []
      });
      
      // Use the profile from /auth/me as the source of truth (it comes from JWT)
      if (fullUserProfile) {
        const updatedUser: AuthUser = {
          id: fullUserProfile.id,
          username: fullUserProfile.username,
          role: fullUserProfile.role,
          stateId: fullUserProfile.stateId ?? null,
          districtId: fullUserProfile.districtId ?? null,
          firstName: fullUserProfile.firstName ?? null,
          lastName: fullUserProfile.lastName ?? null,
          phone: fullUserProfile.phone ?? null, // Explicitly set phone
        };
        console.log("[LoginPage] Updated user with full profile:", {
          ...updatedUser,
          phoneValue: updatedUser.phone,
          phoneType: typeof updatedUser.phone
        });
        
        // Update localStorage and auth store with full profile
        localStorage.setItem(STORAGE_KEYS.authUser, JSON.stringify(updatedUser));
        login(response.accessToken, updatedUser);
        console.log("[LoginPage] ✓ User profile updated in store and localStorage");
        
        // Verify what was stored
        const stored = localStorage.getItem(STORAGE_KEYS.authUser);
        if (stored) {
          const parsed = JSON.parse(stored);
          console.log("[LoginPage] ✓ Verified stored user:", {
            phone: parsed.phone,
            phoneType: typeof parsed.phone
          });
        }
      } else {
        console.log("[LoginPage] ⚠️ No profile returned from /auth/me");
      }
      console.log("[LoginPage] ========== FETCHING /auth/me END ==========");
    } catch (error) {
      console.error("[LoginPage] ❌ Error fetching full user profile:", error);
      // Continue with the login even if profile fetch fails
    }
    
    await navigate({ to: ROUTES.dashboard });
  };

  const onRegister = async (_data: RegisterForm) => {
    setRegisterMessage(
      "Registration requests are reviewed by the Project Head. Your request has been captured."
    );
    resetRegister();
  };

  const inputClass =
    "w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white";

  return (
    <div className="flex min-h-screen items-center justify-center">
      <Seo title="Sign In" description="Access your Trenching Master workspace securely." />
      
    

      {/* Main Login Card */}
      <div className="w-full max-w-md">
        <div className="rounded-2xl border border-black/10 bg-white p-8 shadow-xl dark:border-white/10 dark:bg-black/80">
          {/* Header */}
          <div className="mb-8 text-center">
           
            <h1 className="text-2xl font-bold text-black dark:text-white">
              Trenching Master
            </h1>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              Sign in to your account to continue
            </p>
          </div>

          {/* Tab Switcher */}
          <div className="mb-6 flex gap-2 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-900">
            <button
              type="button"
              onClick={() => setActiveTab("signin")}
              className={`flex-1 rounded-lg px-4 py-2 text-sm font-medium transition ${
                activeTab === "signin"
                  ? "bg-white text-black shadow-sm dark:bg-neutral-800 dark:text-white"
                  : "text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("register")}
              className={`flex-1 rounded-lg px-4 py-2 text-sm font-medium transition ${
                activeTab === "register"
                  ? "bg-white text-black shadow-sm dark:bg-neutral-800 dark:text-white"
                  : "text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white"
              }`}
            >
              Register
            </button>
          </div>

          {/* Sign In Form */}
          {activeTab === "signin" ? (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <TextInput
                label="Username"
                type="text"
                autoComplete="username"
                error={errors.username?.message}
                {...register("username")}
              />
              <TextInput
                label="Password"
                type="password"
                autoComplete="current-password"
                error={errors.password?.message}
                {...register("password")}
              />
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "Signing in..." : "Sign In"}
              </Button>
              {mutation.isError && (
                <p className="text-center text-sm text-rose-500">
                  Login failed. Please check your credentials.
                </p>
              )}
            </form>
          ) : (
            /* Register Form */
            <form onSubmit={handleRegister(onRegister)} className="space-y-4">
              <TextInput
                label="Username"
                type="text"
                autoComplete="username"
                error={registerErrors.username?.message}
                {...registerField("username")}
              />
              <TextInput
                label="Password"
                type="password"
                autoComplete="new-password"
                error={registerErrors.password?.message}
                {...registerField("password")}
              />
              <TextInput
                label="Confirm Password"
                type="password"
                autoComplete="new-password"
                error={registerErrors.confirmPassword?.message}
                {...registerField("confirmPassword")}
              />
              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">
                  Role
                </label>
                <select className={inputClass} {...registerField("role")}>
                  <option value="PROJECT_MANAGER">Project Manager</option>
                  <option value="DISTRICT_MANAGER">District Manager</option>
                  <option value="SUPERVISOR">Supervisor</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">
                  State
                </label>
                <select className={inputClass} {...registerField("state")}>
                  <option value="">Select a state</option>
                  <option value="Andhra Pradesh">Andhra Pradesh</option>
                  <option value="Arunachal Pradesh">Arunachal Pradesh</option>
                  <option value="Assam">Assam</option>
                  <option value="Bihar">Bihar</option>
                  <option value="Chhattisgarh">Chhattisgarh</option>
                  <option value="Goa">Goa</option>
                  <option value="Gujarat">Gujarat</option>
                  <option value="Haryana">Haryana</option>
                  <option value="Himachal Pradesh">Himachal Pradesh</option>
                  <option value="Jharkhand">Jharkhand</option>
                  <option value="Karnataka">Karnataka</option>
                  <option value="Kerala">Kerala</option>
                  <option value="Madhya Pradesh">Madhya Pradesh</option>
                  <option value="Maharashtra">Maharashtra</option>
                  <option value="Manipur">Manipur</option>
                  <option value="Meghalaya">Meghalaya</option>
                  <option value="Mizoram">Mizoram</option>
                  <option value="Nagaland">Nagaland</option>
                  <option value="Odisha">Odisha</option>
                  <option value="Punjab">Punjab</option>
                  <option value="Rajasthan">Rajasthan</option>
                  <option value="Sikkim">Sikkim</option>
                  <option value="Tamil Nadu">Tamil Nadu</option>
                  <option value="Telangana">Telangana</option>
                  <option value="Tripura">Tripura</option>
                  <option value="Uttar Pradesh">Uttar Pradesh</option>
                  <option value="Uttarakhand">Uttarakhand</option>
                  <option value="West Bengal">West Bengal</option>
                </select>
                {registerErrors.state?.message && (
                  <p className="text-xs text-rose-500">{registerErrors.state.message}</p>
                )}
              </div>
              <TextInput
                label="District (optional)"
                type="text"
                error={registerErrors.district?.message}
                {...registerField("district")}
              />
              <Button type="submit" className="w-full" disabled={isRegistering}>
                {isRegistering ? "Submitting..." : "Request Access"}
              </Button>
              {registerMessage && (
                <p className="text-center text-sm text-emerald-600 dark:text-emerald-400">
                  {registerMessage}
                </p>
              )}
            </form>
          )}
        </div>

        {/* Footer Note */}
        <p className="mt-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
          Nationwide trenching survey control system
        </p>
      </div>
    </div>
  );
}
