import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { TeacherDayScreen } from '@/features/teacherMonitoring/TeacherDayScreen';
export default function TeacherDayRoute() {
  const { id, date, offset } = useLocalSearchParams<{
    id: string;
    date: string;
    offset: string;
  }>();
  return (
    <TeacherDayScreen
      id={id ?? ''}
      date={date ?? ''}
      offset={Number(offset) || 0}
    />
  );
}
