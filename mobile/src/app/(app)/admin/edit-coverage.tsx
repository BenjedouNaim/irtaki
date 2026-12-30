import { Redirect, useLocalSearchParams } from 'expo-router';
import { useAuthStore } from '@/shared/auth';
import { SupervisorCoverageScreen } from '@/features/studentActivities/EditCoverageScreen';

export default function SupervisorCoverageRoute() {
  const { id, date } = useLocalSearchParams<{ id: string; date: string }>();
  const role = useAuthStore((s) => s.role);
  if (
    role !== 'Supervisor' ||
    typeof id !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      id,
    ) ||
    typeof date !== 'string'
  )
    return <Redirect href="/" />;
  return <SupervisorCoverageScreen membershipId={id} date={date} />;
}
