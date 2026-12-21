import {
  Boxes,
  Briefcase,
  Factory,
  FileBarChart,
  Landmark,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Truck,
  type LucideIcon,
} from "lucide-react";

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

export function categoryIcon(categoryId: string): LucideIcon {
  return ICONS[categoryId] ?? FileBarChart;
}
