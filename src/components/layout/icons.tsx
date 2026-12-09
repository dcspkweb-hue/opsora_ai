import { BarChart3, Bolt, CalendarClock, GraduationCap, HeartHandshake, LayoutGrid, Megaphone, Settings, Users } from "lucide-react";
import type { IconName } from "@/config/navigation";

const map = { home: LayoutGrid, calendar: CalendarClock, users: Users, chart: BarChart3, cap: GraduationCap, megaphone: Megaphone, heart: HeartHandshake, bolt: Bolt, settings: Settings };

export function NavIcon({ name, size = 18 }: { name: IconName; size?: number }) {
  const Icon = map[name];
  return <Icon size={size} strokeWidth={1.8} />;
}
