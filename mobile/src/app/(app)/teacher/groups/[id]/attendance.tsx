import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { TeacherAttendanceScreen } from '@/features/teacherMonitoring/teacher-attendance-screen';

export default function TeacherGroupAttendanceRoute() {
  const { id, offset } = useLocalSearchParams<{
    id: string;
    offset?: string;
  }>();
  const week = Number(offset ?? 0);
  return (
    <TeacherAttendanceScreen
      id={id ?? ''}
      initialOffset={Number.isSafeInteger(week) && week >= 0 ? week : 0}
    />
  );
}
