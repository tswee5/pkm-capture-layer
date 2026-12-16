"use client";

import { useState } from "react";
import { useAppData } from "@/components/app/AppData";
import { MenuItem, Popover } from "@/components/app/Popover";
import { FolderList } from "@/components/FolderPicker";
import { pathLabel } from "@/lib/folderTree";
import type { Article } from "@/types";

// Everything you can do to a link that isn't a main action.
export function ItemMenu({ item, onEditTitle, onPurge }: {
  item: Article;
  onEditTitle?: () => void;
  onPurge?: () => void; // left out where Purge has its own button
}) {
  return (
    <Popover
      label="More options"
      button="⋯"
      buttonClass="flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-lg text-text-secondary hover:bg-surface hover:text-text-primary"
    >
      {(close) => <Contents item={item} onEditTitle={onEditTitle} onPurge={onPurge} close={close} />}
    </Popover>
  );
}

function Contents({ item, onEditTitle, onPurge, close }: Parameters<typeof ItemMenu>[0] & { close: () => void }) {
  const { folders, setRead, moveItem } = useAppData();
  const [moving, setMoving] = useState(false);
  const then = (run: () => void) => () => {
    close();
    run();
  };

  if (moving) {
    return (
      <FolderList
        folders={folders}
        currentId={item.folder_id}
        onPick={(id) => {
          close();
          if (id !== item.folder_id) moveItem(item.id, id);
        }}
      />
    );
  }
  return (
    <>
      {item.link && <MenuItem href={item.link} onClick={close}>Open original</MenuItem>}
      <MenuItem onClick={then(() => setRead(item.id, !item.read_at))}>
        {item.read_at ? "Mark as unread" : "Mark as read"}
      </MenuItem>
      {onEditTitle && <MenuItem onClick={then(onEditTitle)}>Edit title</MenuItem>}
      <MenuItem onClick={() => setMoving(true)}>
        <span className="min-w-0">
          Move to folder
          <span className="block truncate text-xs text-text-secondary">{pathLabel(folders, item.folder_id)}</span>
        </span>
      </MenuItem>
      {onPurge && <MenuItem danger onClick={then(onPurge)}>Purge</MenuItem>}
    </>
  );
}
