import { router } from 'expo-router';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView } from 'react-native';
import {
  TopBar,
  Banner,
  ListRow,
  EmptyState,
  SkeletonLoader,
} from '@/shared/components';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';
import {
  getGroupMemberships,
  RosterEntry,
} from '@/shared/api/memberships.client';
import { ApiError } from '@/shared/api/types';
import { formatArabicDate, formatGender } from '@/shared/utils/format';
const NETWORK_ERROR_MESSAGE =
  'تعذر الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت.';
/** UF §23 — factual, no CTA. */
const EMPTY_MESSAGE = 'لا طلاب في هذه المجموعة بعد';

function describeError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    return err.message || fallback;
  }
  return NETWORK_ERROR_MESSAGE;
}

export default function RosterScreen({
  groupId,
  groupName,
}: {
  groupId: string;
  groupName?: string | null;
}) {
  const [entries, setEntries] = useState<RosterEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchRoster = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const response = await getGroupMemberships(groupId);
      setEntries(response.data.filter((entry) => entry.state === 'Active'));
    } catch (err) {
      setErrorMessage(describeError(err, 'تعذر تحميل قائمة الطلاب'));
    } finally {
      setIsLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    fetchRoster();
  }, [fetchRoster]);
  const renderAdminRow = (item: RosterEntry) => {
    const name = item.user.full_name || 'غير محدد';
    const gender = formatGender(item.user.gender);
    const since = formatArabicDate(item.started_at);
    const subtitle = gender ? `${gender} · منذ ${since}` : `منذ ${since}`;
    return (
      <ListRow
        key={item.id}
        title={name}
        subtitle={subtitle}
        leadingIcon="user"
        onPress={() =>
          router.push({
            pathname: '/(app)/teacher/memberships/[id]/performance',
            params: { id: item.id },
          })
        }
        testID={`roster-row-${item.id}`}
      />
    );
  };

  let body: React.ReactElement;
  if (isLoading) {
    body = (
      <SkeletonLoader
        variant="row"
        count={4}
        testID="roster-skeleton"
        className="pt-1"
      />
    );
  } else if (errorMessage) {
    body = (
      <Banner
        tone="error"
        message={errorMessage}
        onRetry={fetchRoster}
        testID="roster-error"
      />
    );
  } else {
    body = (
      <>
        <View className={`${rowStart} items-center justify-between w-full`}>
          <Text
            className={`${typography.headingSm} text-right text-fg dark:text-fg-dark`}
            testID="roster-head"
          >
            {groupName
              ? `${groupName} · ${entries.length} حاليًا`
              : `${entries.length} حاليًا`}
          </Text>
          <Text
            className={`${typography.caption} text-right text-fg-tertiary dark:text-fg-tertiary-dark`}
          >
            الاسم والجنس فقط
          </Text>
        </View>

        {entries.length === 0 ? (
          <EmptyState
            icon="users"
            message={EMPTY_MESSAGE}
            testID="roster-empty"
          />
        ) : (
          <View className="w-full gap-2" testID="roster-list">
            {entries.map(renderAdminRow)}
          </View>
        )}
      </>
    );
  }

  return (
    <View
      className="flex-1 bg-canvas dark:bg-canvas-dark"
      testID="roster-screen"
    >
      <TopBar title={'قائمة الطلاب'} testID="roster-top-bar" />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 4,
          paddingBottom: 24,
          gap: 14,
        }}
        contentInsetAdjustmentBehavior="automatic"
      >
        {body}
      </ScrollView>
    </View>
  );
}
