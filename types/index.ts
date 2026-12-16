export type Source = "tldr" | "tldr_ai" | "twitter" | "manual" | "note";
// DB values are the historical "surface"/"deep" strings; the UI presents them
// as "Surface" / "Deep Dive" (see READING_MODE_LABELS in lib/depth.ts).
export type DepthFlag = "surface" | "deep";
export type Status = "pending" | "keep" | "purge";
export type TweetType = "like" | "bookmark";

export interface Topic {
  id: string;
  user_id: string;
  name: string;
  parent_id: string | null; // "AI - Models" nests under "AI"
  description: string | null;
  created_at: string;
  article_count?: number;
}

export interface Folder {
  id: string;
  name: string;
  parent_id: string | null;
  item_count: number;
}

export interface Highlight {
  id: string;
  text: string;
  created_at: string;
}

export interface Article {
  id: string;
  user_id: string;
  source: Source;
  link: string | null;
  headline: string;
  summary: string | null;
  personal_notes: string | null;
  chat_summary: string | null;
  depth_flag: DepthFlag | null;
  status: Status;
  newsletter_date: string | null;
  order_index: number;
  section_label: string | null;
  purged_at: string | null;
  created_at: string;
  updated_at: string;
  tweet_id: string | null;
  tweet_type: TweetType | null;
  tweet_author_name: string | null;
  tweet_author_handle: string | null;
  tweet_author_avatar_url: string | null;
  tweet_posted_at: string | null;
  og_image_url: string | null;
  og_description: string | null;
  domain: string | null;
  origin: string | null; // "substack"; null = a plain website (see lib/itemSource.ts)
  extracted_text?: string | null; // left out of list responses
  canonical_url: string | null;
  last_captured_at: string;
  highlights_text?: string | null;
  read_at: string | null;
  note_edited_at: string | null;
  note_revision: number; // goes up with every change to a note's text
  folder_id: string | null; // null = General
  feed_hidden: boolean;
  deleted_at: string | null; // set = purged, still restorable
  topics?: Topic[];
  highlights?: Highlight[];
}

export interface TriageUpdate {
  article_id: string;
  status?: Status;
  depth_flag?: DepthFlag | null;
  personal_notes?: string | null;
  chat_summary?: string | null;
  headline?: string;
  read?: boolean;
}

export interface CaptureInput {
  url: string;
  notes?: string;
  quote?: string;
  depth_flag?: DepthFlag | null;
  tag_ids?: string[];
}
