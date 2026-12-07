import React from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
export default function LegacyTeacherReportRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Redirect
      href={{
        pathname: '/(app)/teacher/memberships/[id]/performance',
        params: { id: id ?? '' },
      }}
    />
  );
}
