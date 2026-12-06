import React from 'react';
import { Redirect } from 'expo-router';

// Student reports were replaced by daily activities. Redirect old deep links.
export default function LegacyReportRoute() {
  return <Redirect href="/(app)/student" />;
}
