import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { TeacherGroupScreen } from '@/features/teacherMonitoring/TeacherGroupScreen';
export default function TeacherGroupRosterRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TeacherGroupScreen id={id ?? ''} />;
}
