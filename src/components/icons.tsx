import { HugeiconsIcon } from "@hugeicons/react";
import {
  Doc01Icon,
  File01Icon,
  FileZipIcon,
  MusicNote01Icon,
  PackageIcon,
  Video01Icon,
} from "@hugeicons/core-free-icons";
import type { Category } from "../api";
import { extension } from "../api";

export type IconData = typeof File01Icon;

/** Hugeicons with the app's default weight. */
export function Icon({ icon, size = 16, className }: { icon: IconData; size?: number; className?: string }) {
  return <HugeiconsIcon icon={icon} size={size} strokeWidth={1.9} className={className} />;
}

export const categoryIcon: Record<Category, IconData> = {
  general: File01Icon,
  compressed: FileZipIcon,
  documents: Doc01Icon,
  music: MusicNote01Icon,
  programs: PackageIcon,
  video: Video01Icon,
};

export const categoryLabel: Record<Category, string> = {
  general: "General",
  compressed: "Compressed",
  documents: "Documents",
  music: "Music",
  programs: "Programs",
  video: "Video",
};

/** The file's type as a tile: its extension, or the category's icon when it has none. */
export function FileTile({ name, category }: { name: string; category: Category }) {
  const ext = extension(name);
  return <span className="file-tile">{ext || <Icon icon={categoryIcon[category]} size={18} />}</span>;
}
