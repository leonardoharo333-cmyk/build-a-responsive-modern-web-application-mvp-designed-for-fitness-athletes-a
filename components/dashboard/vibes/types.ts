import type { DashboardModel } from "@/lib/useDashboard";

export interface VibeLayoutProps {
  model: DashboardModel & { data: NonNullable<DashboardModel["data"]> };
  onRestDayPermission: (v: boolean) => void;
}
