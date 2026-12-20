import React from 'react';
import { ActivityDayView } from '@/features/studentActivities/activity-day-view';
import { useTeacherStudent } from './monitoringQueries';

export function TeacherDayScreen({
  id,
  date,
  offset,
}: {
  id: string;
  date: string;
  offset: number;
}) {
  const query = useTeacherStudent(id, offset);
  return (
    <ActivityDayView
      date={date}
      query={query}
      studentName={query.data?.full_name}
    />
  );
}
