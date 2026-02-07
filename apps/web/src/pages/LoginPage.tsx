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
import { useAuth } from "@/hooks/useAuth";
import { login as loginRequest } from "@/api/auth";
import trenchingBg from "@/assets/trenching-bg.png";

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
    login(response.accessToken, response.user);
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
    <div className="flex min-h-screen items-start justify-center px-4 py-4 sm:px-6 lg:px-8">
      <div className="relative mx-auto w-full max-w-6xl overflow-hidden rounded-[36px] border border-black bg-neutral-300 p-5 shadow-[0_14px_36px_-28px_rgba(0,0,0,0.35),_0_0_20px_rgba(255,255,255,0.22)] ring-1 ring-black/40 backdrop-blur dark:border-white/20 dark:bg-black/70 dark:ring-white/15 md:p-8">
        <Seo title="Sign in" description="Access your Trenching Master workspace securely." />
        <div className="grid gap-6 lg:gap-10 lg:grid-cols-[1.1fr_0.9fr]">
        <div
          className="relative min-h-[260px] overflow-hidden rounded-[28px] border border-transparent bg-center bg-cover p-5 text-black shadow-[0_12px_30px_-26px_rgba(0,0,0,0.4),_0_0_18px_rgba(255,255,255,0.18)] ring-1 ring-transparent grayscale-[0.35] dark:border-transparent dark:text-white dark:ring-transparent sm:min-h-[520px] sm:p-8"
          style={{ backgroundImage: `url(${trenchingBg})` }}
        >
          <div className="absolute inset-0 bg-white/70 backdrop-blur-[1px] dark:bg-black/60" />
          <div className="relative z-10 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs uppercase tracking-[0.4em] text-neutral-500 dark:text-neutral-300">
                Trenching master
              </p>
           
            </div>
            <h1 className="text-3xl font-semibold sm:text-4xl">
              Nationwide trenching survey control.
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-300">
              Securely manage master data, right of way, and Panchayat POP workflows across
              all states with verified, audit-ready updates.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant={activeTab === "signin" ? "primary" : "secondary"}
                onClick={() => setActiveTab("signin")}
              >
                Sign in
              </Button>
              <Button
                type="button"
                variant={activeTab === "register" ? "primary" : "secondary"}
                onClick={() => setActiveTab("register")}
              >
                Register
              </Button>
            </div>

          </div>
        </div>
        <div className="rounded-[28px] border border-black bg-neutral-200 p-6 shadow-[0_12px_32px_-26px_rgba(0,0,0,0.45),_0_0_18px_rgba(255,255,255,0.2)] ring-1 ring-black/40 backdrop-blur dark:border-white/20 dark:bg-black/80 dark:ring-white/15">
          {activeTab === "signin" ? (
            <div className="space-y-4">
              <form
                onSubmit={handleSubmit(onSubmit)}
                className="mx-auto mt-16 flex w-full max-w-sm flex-col items-stretch space-y-4 text-left"
              >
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
                  {isSubmitting ? "Signing in..." : "Sign in"}
                </Button>
                {mutation.isError ? (
                  <p className="text-xs text-rose-500">Login failed. Check credentials.</p>
                ) : null}
              </form>
            </div>
          ) : (
            <div className="space-y-4">
             
              <form
                onSubmit={handleRegister(onRegister)}
                className="mx-auto mt-4 flex w-full max-w-sm flex-col items-stretch space-y-4 text-left"
              >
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
                  label="Confirm password"
                  type="password"
                  autoComplete="new-password"
                  error={registerErrors.confirmPassword?.message}
                  {...registerField("confirmPassword")}
                />
                <div className="space-y-1">
                  <label className="text-sm font-medium text-black dark:text-white">Role</label>
                  <select className={inputClass} {...registerField("role")}>
                    <option value="PROJECT_MANAGER">Project Manager</option>
                    <option value="DISTRICT_MANAGER">District Manager</option>
                    <option value="SUPERVISOR">Supervisor</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-black dark:text-white">State</label>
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
                  {registerErrors.state?.message ? (
                    <p className="text-xs text-rose-500">{registerErrors.state.message}</p>
                  ) : null}
                </div>
                <TextInput
                  label="District (optional)"
                  type="text"
                  error={registerErrors.district?.message}
                  {...registerField("district")}
                />
                <Button type="submit" className="w-full" disabled={isRegistering}>
                  {isRegistering ? "Submitting..." : "Request access"}
                </Button>
                {registerMessage ? (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400">
                    {registerMessage}
                  </p>
                ) : null}
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  </div>
  );
}

