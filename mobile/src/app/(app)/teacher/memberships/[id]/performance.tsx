import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { TeacherStudentScreen } from '@/features/teacherMonitoring/TeacherStudentScreen';
export default function TeacherMembershipPerformanceRoute() {
  const { id, offset } = useLocalSearchParams<{
    id: string;
    offset?: string;
  }>();
  const week = Number(offset ?? 0);
  return (
    <TeacherStudentScreen
      id={id ?? ''}
      initialOffset={Number.isSafeInteger(week) && week >= 0 ? week : 0}
    />
  );
}
