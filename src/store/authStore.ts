import { create } from "zustand";
import type { AppRole, Employee } from "@/types/domain";

interface AuthProfileState {
  userId: string | null;
  roles: AppRole[];
  rolesLoaded: boolean;
  employee: Employee | null;
  employeeLoaded: boolean;
  setRoles: (userId: string, roles: AppRole[]) => void;
  setEmployee: (userId: string, employee: Employee | null) => void;
  clearAuthProfile: () => void;
}

const emptyState = {
  userId: null,
  roles: [],
  rolesLoaded: false,
  employee: null,
  employeeLoaded: false,
};

export const useAuthProfileStore = create<AuthProfileState>((set) => ({
  ...emptyState,
  setRoles: (userId, roles) =>
    set((state) => ({
      userId,
      roles,
      rolesLoaded: true,
      employee: state.userId === userId ? state.employee : null,
      employeeLoaded: state.userId === userId ? state.employeeLoaded : false,
    })),
  setEmployee: (userId, employee) =>
    set((state) => ({
      userId,
      employee,
      employeeLoaded: true,
      roles: state.userId === userId ? state.roles : [],
      rolesLoaded: state.userId === userId ? state.rolesLoaded : false,
    })),
  clearAuthProfile: () => set(emptyState),
}));