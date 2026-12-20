import React from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { ActivityDayView } from '@/features/studentActivities/activity-day-view';
import { useStudentHistory } from '@/features/studentActivities/use-student-history';

function StudentActivityDay({
  date,
  offset,
}: {
  date: string;
  offset: number;
}) {
  const query = useStudentHistory(offset);
  return <ActivityDayView date={date} query={query} />;
}

export default function StudentActivityDayRoute() {
  const { date, offset } = useLocalSearchParams<{
    date?: string;
    offset?: string;
  }>();
  const week = Number(offset ?? 0);
  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isSafeInteger(week) ||
    week < 0
  ) {
    return <Redirect href="/(app)/student" />;
  }
  return <StudentActivityDay date={date} offset={week} />;
}
