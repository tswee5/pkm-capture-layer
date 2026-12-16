import Link from "next/link";

export function AppNav({ current }: { current: "feed" | "folders" }) {
  const tab = (key: "feed" | "folders", href: string, label: string) => (
    <Link
      href={href}
      aria-current={current === key ? "page" : undefined}
      className={`flex min-h-[36px] items-center rounded-control px-2.5 text-sm font-medium ${
        current === key ? "bg-surface text-text-primary" : "text-text-secondary hover:text-text-primary"
      }`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Main" className="flex gap-1">
      {tab("feed", "/dashboard", "Feed")}
      {tab("folders", "/folders", "Folders")}
    </nav>
  );
}
