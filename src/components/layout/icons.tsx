import { BarChart3, Bolt, CalendarClock, Clock3, GraduationCap, HeartHandshake, KanbanSquare, LayoutGrid, Megaphone, MessagesSquare, Settings, Ticket, Users, Wallet } from "lucide-react";
import type { IconName } from "@/config/navigation";

const map = { home: LayoutGrid, calendar: CalendarClock, users: Users, chart: BarChart3, cap: GraduationCap, megaphone: Megaphone, heart: HeartHandshake, bolt: Bolt, settings: Settings, kanban: KanbanSquare, chat: MessagesSquare, ticket: Ticket, clock: Clock3, wallet: Wallet };

export function NavIcon({ name, size = 18 }: { name: IconName; size?: number }) {
  const Icon = map[name];
  return <Icon size={size} strokeWidth={1.8} />;
}
