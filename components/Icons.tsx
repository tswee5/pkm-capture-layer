export function FolderIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
      <path d="M2 5.5A1.5 1.5 0 0 1 3.5 4h3.9c.4 0 .78.16 1.06.44L9.5 5.5h7A1.5 1.5 0 0 1 18 7v7.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 2 14.5v-9Z" />
    </svg>
  );
}

export function NoteIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" className={className} aria-hidden="true">
      <path d="M5 3h7l3.5 3.5V17H5V3ZM7.5 9.5h5.5M7.5 12.5h5.5" />
    </svg>
  );
}

export function LinkIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" className={className} aria-hidden="true">
      <path d="M8.5 11.5a3 3 0 0 0 4.3 0l2.6-2.6a3 3 0 0 0-4.3-4.3l-.9.9M11.5 8.5a3 3 0 0 0-4.3 0l-2.6 2.6a3 3 0 0 0 4.3 4.3l.9-.9" />
    </svg>
  );
}

function Outline({ className = "h-5 w-5", d }: { className?: string; d: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

type IconProps = { className?: string };

export const InboxIcon = (p: IconProps) => (
  <Outline {...p} d="M3 11.5 5 4.5h10l2 7v4H3v-4Zm0 0h4l1 2h4l1-2h4" />
);
export const LibraryIcon = (p: IconProps) => <Outline {...p} d="M4 4v12M8 4v12M11.5 4.5l4 11.5" />;
export const PlusIcon = (p: IconProps) => <Outline {...p} d="M10 4v12M4 10h12" />;
export const BackIcon = (p: IconProps) => <Outline {...p} d="M12.5 4.5 7 10l5.5 5.5" />;
export const OpenIcon = (p: IconProps) => <Outline {...p} d="M8 5H5v10h10v-3M11 4.5h4.5V9M15.5 4.5 9.5 10.5" />;
export const FilterIcon = (p: IconProps) => <Outline {...p} d="M3.5 6h13M6 10h8M8.5 14h3" />;
export const SettingsIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="2.5" />
    <circle cx="10" cy="10" r="5.5" />
    <path d="M10 2v2.5M10 15.5V18M2 10h2.5M15.5 10H18M4.3 4.3l1.8 1.8M13.9 13.9l1.8 1.8M4.3 15.7l1.8-1.8M13.9 6.1l1.8-1.8" />
  </svg>
);
