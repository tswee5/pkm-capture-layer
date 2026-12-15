import { redirect } from "next/navigation";
import { FoldersClient } from "@/app/folders/FoldersClient";
import { createClient } from "@/lib/supabase/server";

// /folders                top-level folders + General
// /folders?folder=<id>    one folder ("general" = items in no folder)
// /folders?note=<id>      read a note
// /folders?title=<title>  where [[Title]] links point; resolves to ?note=
export default async function FoldersPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/");

  const params = await searchParams;
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) || null;
  };
  return <FoldersClient folderId={one("folder")} noteId={one("note")} linkTitle={one("title")} />;
}
