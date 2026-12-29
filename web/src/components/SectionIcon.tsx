import {
  Atom,
  BookOpen,
  Box,
  Braces,
  Brain,
  Briefcase,
  Languages,
  Bug,
  Calculator,
  Cloud,
  Code2,
  Coffee,
  Cog,
  Cpu,
  Database,
  GitGraph,
  Infinity as InfinityIcon,
  Landmark,
  Layers,
  type LucideIcon,
  Network,
  Rocket,
  Scale,
  Shapes,
  Terminal,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  coffee: Coffee,
  layers: Layers,
  shapes: Shapes,
  graph: GitGraph,
  network: Network,
  braces: Braces,
  atom: Atom,
  terminal: Terminal,
  box: Box,
  cloud: Cloud,
  rocket: Rocket,
  briefcase: Briefcase,
  book: BookOpen,
  scale: Scale,
  bug: Bug,
  cog: Cog,
  code: Code2,
  database: Database,
  cpu: Cpu,
  calculator: Calculator,
  landmark: Landmark,
  languages: Languages,
  brain: Brain,
  infinity: InfinityIcon,
};

/** Maps the section's icon name (set in the admin console) to an icon. Unknown names fall back to a book. */
export function SectionIcon({ name, size = 22 }: { name: string; size?: number }) {
  const Icon = ICONS[name] ?? BookOpen;
  return <Icon size={size} aria-hidden />;
}

export const ICON_NAMES = Object.keys(ICONS);
