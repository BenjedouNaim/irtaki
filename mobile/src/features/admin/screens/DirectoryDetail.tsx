import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Banner,
  Button,
  ConfirmationDialog,
  ListRow,
  SkeletonLoader,
  TopBar,
} from '@/shared/components';
import { useAuthStore } from '@/shared/auth';
import { listGroups } from '@/shared/api/groups.client';
import {
  reviewRegistration,
  placeStudent,
  UserListItem,
} from '@/shared/api/users.client';
import { typography } from '@/shared/theme/typography';
import { PromoteUserAction } from '../components/PromoteUserAction';
import { accountRoles } from '../components/UserDirectoryRow';
import { PROMOTE_USER_ROLE_INVALIDATES } from '../hooks/usePromoteUserRole';
type Destination = { name: string; id: string };
export function DirectoryDetail({
  user,
  back,
  destination,
}: {
  user: UserListItem;
  back: () => void;
  destination?: Destination;
}) {
  const router = useRouter(),
    client = useQueryClient();
  const both = useAuthStore((s) => s.supervisorScope === 'Both');
  const [choosing, choose] = useState(false);
  const [target, setTarget] = useState<Destination | null>(null);
  const request = user.role === 'User';
  const review = useQuery({
    queryKey: ['registration', user.id],
    queryFn: () => reviewRegistration(user.id),
    enabled: request,
    staleTime: 0,
  });
  const groups = useQuery({
    queryKey: ['placement-groups'],
    queryFn: listGroups,
    enabled: choosing,
    staleTime: 0,
  });
  const placement = useMutation({
    mutationFn: (group: Destination) => placeStudent(user, group.id),
    onSettled: () => setTarget(null),
    onSuccess: async () => {
      await Promise.all(
        [
          ...PROMOTE_USER_ROLE_INVALIDATES,
          ['teacher-group-activity'],
          ['teacher-attendance'],
          ['teacher-student-activity'],
        ].map((queryKey) => client.invalidateQueries({ queryKey })),
      );
      if (destination) router.back();
      else back();
    },
  });
  const p = review.data;
  const info = [
    user.email,
    user.gender === 'Male' ? 'ذكر' : user.gender === 'Female' ? 'أنثى' : '',
    accountRoles(user),
    ...(p
      ? [
          p.existing_student ? 'طالب سابق' : 'تسجيل جديد',
          p.phone_number,
          'تاريخ الميلاد · ' + p.birth_date,
          p.occupation,
          p.country_code + ' · ' + p.city,
          'اتجاه الحفظ · ' +
            (p.memorization_direction === 'forward' ? 'تصاعدي' : 'تنازلي'),
          'المحفوظ السابق · ' + (p.old_coverage.join('، ') || 'لا يوجد'),
          'محفوظ البرنامج · ' + (p.program_coverage.join('، ') || 'لا يوجد'),
        ]
      : []),
  ];
  const options = groups.data?.data.filter(
    (g) =>
      'gender' in g &&
      g.gender === user.gender &&
      g.lifecycle_state === 'Active' &&
      g.id !== user.group?.id,
  );
  const group = user.group;
  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <TopBar
        title={choosing ? 'اختيار حلقة' : user.full_name || user.email}
        onBack={() => (choosing ? choose(false) : back())}
      />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        {placement.isError && (
          <Banner
            tone="error"
            message="تعذّر الإسناد. راجع الحلقة والدور ثم أعد المحاولة."
          />
        )}
        {choosing ? (
          groups.isLoading ? (
            <SkeletonLoader variant="row" count={3} />
          ) : groups.isError ? (
            <Banner
              tone="error"
              message="تعذّر تحميل الحلقات"
              onRetry={() => void groups.refetch()}
            />
          ) : options?.length ? (
            options.map((g) => (
              <ListRow
                key={g.id}
                leadingIcon="book"
                title={g.name}
                onPress={() => setTarget(g)}
              />
            ))
          ) : (
            <Banner tone="error" message="لا توجد حلقة أخرى متاحة" />
          )
        ) : (
          <>
            <View className="gap-2 rounded-lg bg-surface dark:bg-surface-dark border border-line dark:border-line-dark p-4">
              {info.filter(Boolean).map((value, index) => (
                <Text
                  key={index}
                  selectable
                  className={`${typography.bodyMd} text-right text-fg dark:text-fg-dark`}
                >
                  {value}
                </Text>
              ))}
            </View>
            {request && review.isLoading ? (
              <SkeletonLoader variant="row" count={3} />
            ) : request && review.isError ? (
              <Banner
                tone="error"
                message="تعذّر تحميل بيانات التسجيل"
                onRetry={() => void review.refetch()}
              />
            ) : (
              <>
                {group && (
                  <>
                    <ListRow
                      title="النشاط والتقدّم"
                      leadingIcon="chart"
                      onPress={() =>
                        router.push({
                          pathname:
                            '/(app)/teacher/memberships/[id]/performance',
                          params: { id: group.membership_id },
                        })
                      }
                    />
                    <ListRow
                      title={'التنقل للحلقة · ' + group.name}
                      leadingIcon="book"
                      onPress={() =>
                        router.push({
                          pathname: '/(app)/admin/groups/[id]',
                          params: { id: group.id },
                        })
                      }
                    />
                  </>
                )}
                {user.onboarded &&
                  (request ||
                    group ||
                    (both && user.role === 'Supervisor')) && (
                    <Button
                      label={
                        destination
                          ? 'إسناد إلى ' + destination.name
                          : group
                            ? 'نقل إلى حلقة أخرى'
                            : 'إسناد إلى حلقة'
                      }
                      onPress={() =>
                        destination ? setTarget(destination) : choose(true)
                      }
                    />
                  )}
                {!destination && user.onboarded && (
                  <PromoteUserAction user={user} onPromoted={back} />
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
      <ConfirmationDialog
        visible={!!target}
        weight="standard"
        title={group ? 'تأكيد النقل' : 'تأكيد الإسناد'}
        message={`${user.full_name || user.email} · ${group ? 'من ' + group.name + ' ' : ''}إلى حلقة ${target?.name ?? ''}`}
        loading={placement.isPending}
        onConfirm={() => target && placement.mutate(target)}
        onCancel={() => setTarget(null)}
      />
    </View>
  );
}
