export interface StudentArchiveChange {
  membership_id: string;
  group_id: string;
  archived: boolean;
}

export function canChangeArchive(
  actor: string,
  student: { id: string; role: string; group_id: string; archived: boolean },
  change: StudentArchiveChange,
) {
  if (actor === student.id || student.archived === change.archived)
    return false;
  return change.archived
    ? student.role === 'Student' && student.group_id === change.group_id
    : student.role === 'User' || student.role === 'Supervisor';
}
