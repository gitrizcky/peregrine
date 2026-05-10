export function mapLinearStateType(type: string) {
  if (type === "completed") return "completed" as const;
  if (type === "canceled" || type === "cancelled") return "cancelled" as const;
  if (type === "started") return "started" as const;
  return "backlog" as const;
}

export function mapLinearProjectStatus(status?: string | null) {
  if (status === "completed") return "Completed" as const;
  if (status === "canceled" || status === "cancelled") return "Cancelled" as const;
  if (status === "started" || status === "inProgress") return "In Progress" as const;
  return "Planned" as const;
}

export function mapLinearPriority(priority?: string | null) {
  if (priority === "Urgent") return "Urgent" as const;
  if (priority === "High") return "High" as const;
  if (priority === "Medium") return "Medium" as const;
  if (priority === "Low") return "Low" as const;
  return "No Priority" as const;
}
