import { AlarmClock, Archive, Atom, Award, Bell, BellRing, Bookmark, Boxes, Braces, Brain, Briefcase, CalendarCheck, ChartColumnBig, ClipboardCheck, Clock, Code2, Compass, Cpu, Crown, Database, FileType, Flag, Flame, Footprints, GitBranch, Globe, GraduationCap, Hourglass, Layers, LayoutDashboard, Library, LibraryBig, Link2, Map, Mountain, NotebookPen, NotebookText, Package, Palette, PartyPopper, Puzzle, SearchX, Server, Settings, ShieldCheck, Sparkles, Sprout, Target, TrendingUp, Wrench, BookOpen, Coffee, Smartphone, Rocket, HardDrive, Terminal, Zap, Coins, Trophy, Users, CalendarClock, FolderOpen, Gift, House, Lightbulb, Route } from "lucide-react";
import type { LucideIcon, LucideProps } from "lucide-react";

/**
 * Icon theo tên (lưu trong DB / nội dung). Chỉ import icon thực dùng để giữ bundle nhỏ.
 * Thêm icon mới: import từ lucide-react rồi thêm vào ICONS.
 */
const ICONS: Record<string, LucideIcon> = { AlarmClock, Archive, Atom, Award, Bell, BellRing, Bookmark, Boxes, Braces, Brain, Briefcase, CalendarCheck, ChartColumnBig, ClipboardCheck, Clock, Code2, Compass, Cpu, Crown, Database, FileType, Flag, Flame, Footprints, GitBranch, Globe, GraduationCap, Hourglass, Layers, LayoutDashboard, Library, LibraryBig, Link2, Map, Mountain, NotebookPen, NotebookText, Package, Palette, PartyPopper, Puzzle, SearchX, Server, Settings, ShieldCheck, Sparkles, Sprout, Target, TrendingUp, Wrench, BookOpen, Coffee, Smartphone, Rocket, HardDrive, Terminal, Zap, Coins, Trophy, Users, CalendarClock, FolderOpen, Gift, House, Lightbulb, Route };

export function Icon({ name, ...props }: { name: string } & LucideProps) {
  const Cmp = ICONS[name] ?? BookOpen;
  return <Cmp {...props} />;
}
