import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ActivityWeekPicker } from '@/features/studentActivities/activity-week-picker';
import {
  Banner,
  Button,
  EmptyState,
  Icon,
  SkeletonLoader,
  TopBar,
} from '@/shared/components';
import {
  saveTeacherAttendance,
  type SaveTeacherAttendance,
} from '@/shared/api/teacher-monitoring.client';
import { ApiError } from '@/shared/api/types';
import { useAuthStore } from '@/shared/auth';
import { arabicText } from '@/shared/theme/arabicText';
import { rowStart } from '@/shared/theme/rtl';
import { typography } from '@/shared/theme/typography';
import {
  teacherAttendanceKey,
  useTeacherAttendance,
} from './monitoringQueries';

export function TeacherAttendanceScreen({
  id,
  initialOffset = 0,
}: {
  id: string;
  initialOffset?: number;
}) {
  const [offset, setOffset] = useState(initialOffset);
  const [drafts, setDrafts] = useState<Record<string, Record<string, boolean>>>(
    {},
  );
  const readOnly = useAuthStore((s) => s.role === 'Supervisor');
  const user = useAuthStore((state) => state.userId);
  const client = useQueryClient();
  const query = useTeacherAttendance(id, offset);
  const data = query.data;
  const mutation = useMutation({
    mutationFn: (attendance: SaveTeacherAttendance) =>
      saveTeacherAttendance(id, attendance),
    onSuccess: (saved) => {
      client.setQueryData(
        teacherAttendanceKey(user, id, saved.week_offset),
        saved,
      );
      if (saved.week_offset !== offset) {
        void client.invalidateQueries({
          queryKey: teacherAttendanceKey(user, id, offset),
        });
        setOffset(saved.week_offset);
      }
      setDrafts((previous) => {
        const next = { ...previous };
        delete next[saved.week_start];
        return next;
      });
      void client.invalidateQueries({
        queryKey: ['teacher-student-activity', user],
      });
    },
    onError: (error) => {
      if (
        error instanceof ApiError &&
        error.errorCode === 'ATTENDANCE_ROSTER_CHANGED'
      ) {
        void query.refetch();
      }
    },
  });

  const draft = data ? drafts[data.week_start] : undefined;
  const submitting = new Map(
    mutation.isPending && mutation.variables?.week_start === data?.week_start
      ? mutation.variables?.students.map(
          ({ membership_id, present }) => [membership_id, present] as const,
        )
      : [],
  );
  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <TopBar title={readOnly ? 'حضور التسميع' : 'تسجيل الحضور'} />
      {query.isPending ? (
        <SkeletonLoader variant="row" count={5} />
      ) : query.isError || !data ? (
        <Banner
          tone="error"
          message="تعذّر تحميل قائمة الحضور"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <ScrollView
            className="flex-1"
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingBottom: 12,
              gap: 14,
            }}
          >
            <Text
              className={`${typography.bodyMd} text-center text-fg-secondary dark:text-fg-secondary-dark`}
            >
              {data.group.name}
            </Text>
            <ActivityWeekPicker
              data={data}
              disabled={mutation.isPending}
              onWeekChange={(next) => {
                mutation.reset();
                setOffset(next);
              }}
            />
            <View className="items-center gap-1">
              <Text
                accessibilityLiveRegion="polite"
                className={`${typography.headingSm} text-center ${data.saved ? 'text-brand dark:text-brand-dark' : 'text-fg-secondary dark:text-fg-secondary-dark'}`}
              >
                {data.saved ? 'تمّ تسجيل الحضور' : 'لم يُسجّل الحضور'}
              </Text>
              {!readOnly && data.students.length > 0 && (
                <Text
                  className={`${typography.bodySm} text-center text-fg-secondary dark:text-fg-secondary-dark`}
                >
                  حدّد الطلاب الحاضرين.
                </Text>
              )}
            </View>
            {data.students.length === 0 ? (
              <EmptyState
                icon="user"
                message="لا يوجد طلاب في قائمة هذا الأسبوع"
              />
            ) : (
              <View className="overflow-hidden rounded-lg border border-line dark:border-line-dark bg-surface dark:bg-surface-dark">
                <View
                  className={`${rowStart} items-center gap-3 bg-primary-subtle dark:bg-primary-subtle-dark px-3 py-2.5`}
                >
                  <Text
                    className={`${typography.labelMd} flex-1 text-fg dark:text-fg-dark`}
                    style={arabicText}
                  >
                    الطالب
                  </Text>
                  <Text
                    className={`${typography.labelMd} w-16 text-center text-fg dark:text-fg-dark`}
                  >
                    الحضور
                  </Text>
                </View>
                {data.students.map((student) => {
                  if (readOnly)
                    return (
                      <View
                        key={student.membership_id}
                        className={`${rowStart} items-center gap-3 min-h-14 border-t border-line dark:border-line-dark px-3`}
                      >
                        <Text
                          style={arabicText}
                          className={`${typography.bodyMdMedium} flex-1 text-fg dark:text-fg-dark`}
                        >
                          {student.full_name}
                        </Text>
                        <Text
                          className={`${typography.bodyMd} text-fg-secondary dark:text-fg-secondary-dark`}
                        >
                          {student.present == null
                            ? '—'
                            : student.present
                              ? 'حاضر'
                              : 'غائب'}
                        </Text>
                      </View>
                    );
                  const checked =
                    submitting.get(student.membership_id) ??
                    draft?.[student.membership_id] ??
                    student.present ??
                    false;
                  return (
                    <Pressable
                      key={student.membership_id}
                      accessibilityRole="checkbox"
                      accessibilityLabel={student.full_name}
                      accessibilityState={{
                        checked,
                        disabled: mutation.isPending,
                      }}
                      disabled={mutation.isPending}
                      onPress={() =>
                        setDrafts((previous) => {
                          const week = previous[data.week_start];
                          const checked =
                            week?.[student.membership_id] ??
                            student.present ??
                            false;
                          return {
                            ...previous,
                            [data.week_start]: {
                              ...week,
                              [student.membership_id]: !checked,
                            },
                          };
                        })
                      }
                      className={`${rowStart} min-h-14 items-center gap-3 border-t border-line dark:border-line-dark px-3 py-2 active:bg-subtle dark:active:bg-subtle-dark`}
                    >
                      <Text
                        className={`${typography.bodyMdMedium} flex-1 text-fg dark:text-fg-dark`}
                        style={arabicText}
                      >
                        {student.full_name}
                      </Text>
                      <View className="w-16 items-center">
                        <View
                          className={`h-6 w-6 items-center justify-center rounded-[4px] border-2 ${checked ? 'bg-brand border-brand dark:bg-brand-dark dark:border-brand-dark' : 'border-line-strong dark:border-fg-secondary-dark'}`}
                        >
                          {checked && (
                            <Icon name="check" size={16} tone="inverse" />
                          )}
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </ScrollView>
          {!readOnly && (
            <View className="gap-3 px-4 pt-2 pb-4">
              {mutation.isError && (
                <Banner
                  tone="error"
                  message={
                    mutation.error instanceof ApiError &&
                    mutation.error.errorCode === 'ATTENDANCE_ROSTER_CHANGED'
                      ? 'تغيّرت قائمة الطلاب. راجع القائمة ثم أعد الحفظ.'
                      : 'تعذّر حفظ الحضور. حاول مجددًا.'
                  }
                />
              )}
              <Button
                label="حفظ الحضور"
                loading={mutation.isPending}
                disabled={data.students.length === 0}
                onPress={() =>
                  mutation.mutate({
                    week_start: data.week_start,
                    students: data.students.map((student) => ({
                      membership_id: student.membership_id,
                      present:
                        draft?.[student.membership_id] ??
                        student.present ??
                        false,
                    })),
                  })
                }
              />
            </View>
          )}
        </>
      )}
    </View>
  );
}
