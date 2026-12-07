import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { TeacherStudentScreen } from '@/features/teacherMonitoring/TeacherStudentScreen';
export default function TeacherMembershipPerformanceRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TeacherStudentScreen id={id ?? ''} />;
}
