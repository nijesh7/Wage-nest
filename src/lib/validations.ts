import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters"),
  householdName: z
    .string()
    .trim()
    .min(2, "Household name must be at least 2 characters"),
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
});

export const resetPasswordSchema = z
  .object({
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string().min(8, "Confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const workerSchema = z
  .object({
    full_name: z.string().trim().min(2, "Worker name is required"),
    phone: z.string().trim().max(30, "Phone number is too long").default(""),
    category: z.enum([
      "caretaker",
      "cook",
      "driver",
      "cleaner",
      "housekeeping",
      "security",
      "other",
    ]),
    address: z.string().trim().max(300).optional().default(""),
    employment_type: z.enum(["daily", "hourly", "monthly"]),
    daily_wage: z.coerce.number().min(0, "Daily wage cannot be negative"),
    hourly_wage: z.coerce.number().min(0, "Hourly wage cannot be negative"),
    monthly_wage: z.coerce.number().min(0, "Monthly wage cannot be negative"),
    joining_date: z.string().min(1, "Joining date is required"),
    status: z.enum(["active", "inactive"]).default("active"),
    notes: z.string().trim().max(1000).optional().default(""),
    shift_ids: z.array(z.string().uuid()).optional().default([]),
  })
  .superRefine((data, ctx) => {
    if (data.employment_type === "daily" && data.daily_wage <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Daily wage must be greater than 0 for daily workers",
        path: ["daily_wage"],
      });
    }
    if (data.employment_type === "hourly" && data.hourly_wage <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Hourly wage must be greater than 0 for hourly workers",
        path: ["hourly_wage"],
      });
    }
    if (data.employment_type === "monthly" && data.monthly_wage <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Monthly wage must be greater than 0 for monthly workers",
        path: ["monthly_wage"],
      });
    }
  });

export const shiftSchema = z.object({
  shift_name: z.string().trim().min(2, "Shift name is required"),
  start_time: z.string().min(4, "Start time is required"),
  end_time: z.string().min(4, "End time is required"),
});

export const advanceSchema = z.object({
  worker_id: z.string().uuid("Please select a worker"),
  amount: z.coerce.number().positive("Advance amount must be greater than 0"),
  payment_date: z.string().min(1, "Payment date is required"),
  payment_method: z.enum(["cash", "upi", "bank_transfer", "other"]),
  notes: z.string().trim().max(500).optional().default(""),
});

export const salaryPaymentSchema = z.object({
  salary_record_id: z.string().uuid("Please select a salary record"),
  amount: z.coerce.number().positive("Payment amount must be greater than 0"),
  payment_date: z.string().min(1, "Payment date is required"),
  payment_method: z.enum(["cash", "upi", "bank_transfer", "other"]),
  reference: z.string().trim().max(120).optional().default(""),
  notes: z.string().trim().max(500).optional().default(""),
});

export const householdSettingsSchema = z.object({
  household_name: z
    .string()
    .trim()
    .min(2, "Household name must be at least 2 characters"),
  currency: z.string().trim().min(3).max(5),
  half_day_multiplier: z.coerce
    .number()
    .min(0, "Must be at least 0")
    .max(1, "Cannot exceed 1"),
  monthly_working_days: z.coerce
    .number()
    .int()
    .min(1, "Must be at least 1")
    .max(31, "Cannot exceed 31"),
  monthly_proration_mode: z.enum([
    "fixed",
    "deduct_absent",
    "prorate_present",
  ]),
  payroll_cycle_start_day: z.coerce
    .number()
    .int()
    .min(1, "Must be between 1 and 28")
    .max(28, "Must be between 1 and 28"),
});
