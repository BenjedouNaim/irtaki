import type { SupervisorScope } from '../../identity/domain/user-role.enum';
export function canPlaceStudent(
  scope: SupervisorScope,
  student: { gender: string; role: string; group_id: string | null },
  destination: { gender: string; id: string },
  from: string | null,
) {
  if (
    student.gender !== destination.gender ||
    (scope !== 'Both' && scope !== student.gender)
  )
    return false;
  if (student.role === 'Student')
    return !!from && student.group_id === from && from !== destination.id;
  return (
    !from &&
    !student.group_id &&
    (student.role === 'User' ||
      (student.role === 'Supervisor' && scope === 'Both'))
  );
}
