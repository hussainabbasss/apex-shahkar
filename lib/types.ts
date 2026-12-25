export const STATUSES = [
  { value: "backlog", label: "Backlog" },
  { value: "todo", label: "To do" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
] as const;
export const TYPES = ["task", "bug", "story"] as const;
export const PRIORITIES = ["urgent", "high", "medium", "low"] as const;

export type Status = (typeof STATUSES)[number]["value"];
export type TicketType = (typeof TYPES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Member = { id: string; login: string };
export type Comment = { id: string; author_id: string | null; body: string; created_at: string };
export type Ticket = {
  id: string;
  number: number;
  title: string;
  description: string;
  type: TicketType;
  status: Status;
  priority: Priority;
  assignee_id: string | null;
  created_by: string | null;
  source: "flag" | "feedback" | null;
  source_id: string | null;
  source_status: string | null;
  source_label: string | null;
  reply: string | null;
  created_at: string;
};
export type Result = { error?: string };
