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

export interface CategoryTone {
  /** Soft icon-container background and icon color, tuned for both light and dark modes. */
  badge: string;
  /** Subtle accent text color for category labels and headings. */
  text: string;
  /** Small swatch dot color for category indicators. */
  dot: string;
  /** Subtle hover border tint matching the category accent. */
  hoverBorder: string;
}

const DEFAULT_TONE: CategoryTone = {
  badge: "bg-accent text-accent-foreground",
  text: "text-primary/90",
  dot: "bg-primary",
  hoverBorder: "hover:border-primary/40",
};

const CATEGORY_TONES: Record<string, CategoryTone> = {
  sales: {
    badge: "bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
    text: "text-amber-700 dark:text-amber-300",
    dot: "bg-amber-500 dark:bg-amber-400",
    hoverBorder: "hover:border-amber-500/45 dark:hover:border-amber-400/45",
  },
  inventory: {
    badge: "bg-teal-500/12 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300",
    text: "text-teal-700 dark:text-teal-300",
    dot: "bg-teal-500 dark:bg-teal-400",
    hoverBorder: "hover:border-teal-500/45 dark:hover:border-teal-400/45",
  },
  procurement: {
    badge: "bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300",
    text: "text-indigo-700 dark:text-indigo-300",
    dot: "bg-indigo-500 dark:bg-indigo-400",
    hoverBorder: "hover:border-indigo-500/45 dark:hover:border-indigo-400/45",
  },
  finance: {
    badge: "bg-blue-500/12 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300",
    text: "text-blue-700 dark:text-blue-300",
    dot: "bg-blue-500 dark:bg-blue-400",
    hoverBorder: "hover:border-blue-500/45 dark:hover:border-blue-400/45",
  },
  production: {
    badge: "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
    text: "text-emerald-700 dark:text-emerald-300",
    dot: "bg-emerald-500 dark:bg-emerald-400",
    hoverBorder: "hover:border-emerald-500/45 dark:hover:border-emerald-400/45",
  },
  quality: {
    badge: "bg-violet-500/12 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
    text: "text-violet-700 dark:text-violet-300",
    dot: "bg-violet-500 dark:bg-violet-400",
    hoverBorder: "hover:border-violet-500/45 dark:hover:border-violet-400/45",
  },
  distribution: {
    badge: "bg-sky-500/12 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
    text: "text-sky-700 dark:text-sky-300",
    dot: "bg-sky-500 dark:bg-sky-400",
    hoverBorder: "hover:border-sky-500/45 dark:hover:border-sky-400/45",
  },
  management: {
    badge: "bg-rose-500/12 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
    text: "text-rose-700 dark:text-rose-300",
    dot: "bg-rose-500 dark:bg-rose-400",
    hoverBorder: "hover:border-rose-500/45 dark:hover:border-rose-400/45",
  },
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

export function categoryTone(categoryId: string): CategoryTone {
  return CATEGORY_TONES[categoryId] ?? DEFAULT_TONE;
}

export function reportIcon(report: { icon?: string | undefined; categoryId: string }): LucideIcon {
  const custom = report.icon ? REPORT_ICON_MAP[report.icon] : undefined;
  return custom ?? categoryIcon(report.categoryId);
}
