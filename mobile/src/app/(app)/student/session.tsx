import { Redirect, useLocalSearchParams } from 'expo-router';
import { StudentSessionScreen } from '@/features/studentActivities/student-session-screen';

export default function StudentSessionRoute() {
  const { kind, date } = useLocalSearchParams<{
    kind?: string;
    date?: string;
  }>();
  if (!date || (kind !== 'memorization' && kind !== 'repetition')) {
    return <Redirect href="/(app)/student" />;
  }
  return <StudentSessionScreen kind={kind} date={date} />;
}
