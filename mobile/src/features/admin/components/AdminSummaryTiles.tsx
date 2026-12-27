import React from 'react';
import { View } from 'react-native';
import { MetricTile } from '@/shared/components';
import { rowStart } from '@/shared/theme/rtl';

export interface AdminSummaryTilesProps {
  /** `group_count` — `GET /me/dashboard`, Admin payload (API-009, UF §10). */
  groupCount?: number | null;
  /** `staff_count` — Teachers in scope. */
  staffCount?: number | null;
  /** `student_count` — across every group. */
  studentCount?: number | null;
  /** UF §10 tap target of the group tile — the Groups list (SCR-27). */
  onGroupsPress?: () => void;
  /** UF §10 tap target of the staff tile — the users list (SCR-32). */
  onStaffPress?: () => void;
  testID?: string;
}

/** Counts for groups, teachers and students in the current scope. */
export function AdminSummaryTiles({
  groupCount = null,
  staffCount = null,
  studentCount = null,
  onGroupsPress,
  onStaffPress,
  testID = 'admin-summary-tiles',
}: AdminSummaryTilesProps) {
  return (
    <View className="w-full gap-2.5" testID={testID}>
      <View className={`${rowStart} gap-2.5 w-full`}>
        <MetricTile
          label="الحلقات"
          value={groupCount}
          onPress={onGroupsPress}
          testID={`${testID}-groups`}
        />
        <MetricTile
          label="المعلّمون"
          value={staffCount}
          onPress={onStaffPress}
          testID={`${testID}-staff`}
        />

        <MetricTile
          label="الطلاب"
          value={studentCount}
          testID={`${testID}-students`}
        />
      </View>
    </View>
  );
}
