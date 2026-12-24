import {
  Activity,
  BarChart3,
  Boxes,
  Briefcase,
  Calendar,
  Database,
  Factory,
  FileBarChart,
  FileSpreadsheet,
  Gauge,
  Globe,
  Landmark,
  Layers,
  LineChart,
  Package,
  PieChart,
  ShieldCheck,
  ShoppingCart,
  Table2,
  Target,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import type { ReportIconId } from "@/lib/portal-data";

const ICONS: Record<string, LucideIcon> = {
  sales: TrendingUp,
  inventory: Boxes,
  procurement: ShoppingCart,
  finance: Landmark,
  production: Factory,
  quality: ShieldCheck,
  distribution: Truck,
  management: Briefcase,
};

export interface ReportIconOption {
  id: ReportIconId;
  label: string;
  icon: LucideIcon;
}

export const REPORT_ICON_OPTIONS: readonly ReportIconOption[] = [
  { id: "bar-chart", label: "Bar chart", icon: BarChart3 },
  { id: "line-chart", label: "Line chart", icon: LineChart },
  { id: "pie-chart", label: "Pie chart", icon: PieChart },
  { id: "trending-up", label: "Trending up", icon: TrendingUp },
  { id: "activity", label: "Activity", icon: Activity },
  { id: "gauge", label: "KPI / Gauge", icon: Gauge },
  { id: "file-bar-chart", label: "Report", icon: FileBarChart },
  { id: "file-spreadsheet", label: "Spreadsheet", icon: FileSpreadsheet },
  { id: "table", label: "Table", icon: Table2 },
  { id: "database", label: "Database", icon: Database },
  { id: "boxes", label: "Inventory", icon: Boxes },
  { id: "shopping-cart", label: "Procurement", icon: ShoppingCart },
  { id: "landmark", label: "Finance", icon: Landmark },
  { id: "wallet", label: "Wallet", icon: Wallet },
  { id: "factory", label: "Production", icon: Factory },
  { id: "shield-check", label: "Quality", icon: ShieldCheck },
  { id: "truck", label: "Distribution", icon: Truck },
  { id: "briefcase", label: "Management", icon: Briefcase },
  { id: "users", label: "Customers / Team", icon: Users },
  { id: "target", label: "Targets", icon: Target },
  { id: "calendar", label: "Schedule", icon: Calendar },
  { id: "globe", label: "Regional", icon: Globe },
  { id: "layers", label: "Overview", icon: Layers },
  { id: "package", label: "Package", icon: Package },
];

const REPORT_ICON_MAP: Record<string, LucideIcon> = Object.fromEntries(
  REPORT_ICON_OPTIONS.map((opt) => [opt.id, opt.icon]),
);

export function categoryIcon(categoryId: string): LucideIcon {
  return ICONS[categoryId] ?? FileBarChart;
}

export function reportIcon(report: { icon?: string | undefined; categoryId: string }): LucideIcon {
  const custom = report.icon ? REPORT_ICON_MAP[report.icon] : undefined;
  return custom ?? categoryIcon(report.categoryId);
}
