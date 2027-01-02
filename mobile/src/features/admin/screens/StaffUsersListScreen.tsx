import React, { useState } from 'react';
import { View, TextInput } from 'react-native';
import { Chip, ReportHistoryList, TopBar } from '@/shared/components';
import { rowStart } from '@/shared/theme/rtl';
import { UserListItem } from '@/shared/api/users.client';
import { DirectoryDetail } from './DirectoryDetail';
import { UserDirectoryRow } from '../components/UserDirectoryRow';
import { UserRoleFilter, useUsersDirectory } from '../hooks/useUsersDirectory';

/** The server applies the supervisor scope before pagination and filtering. */
const FILTERS: { key: UserRoleFilter | 'archived'; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'Teacher', label: 'معلّمون' },
  { key: 'Supervisor', label: 'مشرفون' },

  { key: 'Student', label: 'طلاب' },
  { key: 'archived', label: 'الأرشيف' },
];

/** UF §24 — 5xx and network never show the server's own message. */
const SERVER_ERROR_MESSAGE = 'حدث خطأ أثناء تحميل قائمة المستخدمين';

export function StaffUsersListScreen({
  requests = false,
  embedded = false,
  destination,
}: {
  requests?: boolean;
  embedded?: boolean;
  destination?: { id: string; gender: 'Male' | 'Female'; name: string };
} = {}) {
  const [selected, select] = useState<UserListItem | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<UserRoleFilter | 'archived'>('all');
  const query = useUsersDirectory(
    requests ? 'User' : filter === 'archived' ? 'all' : filter,
    {
      view: requests
        ? 'requests'
        : filter === 'archived'
          ? 'archived'
          : 'assigned',
      search: search.trim() || undefined,
      gender: destination?.gender,
    },
  );
  if (selected)
    return (
      <DirectoryDetail
        user={selected}
        back={() => select(null)}
        destination={destination}
      />
    );
  return (
    <View
      className="flex-1 bg-canvas dark:bg-canvas-dark"
      testID="staff-users-screen"
    >
      <TopBar
        back={!embedded}
        title={
          destination
            ? 'إسناد إلى ' + destination.name
            : requests
              ? 'الطلبات'
              : 'المستخدمون'
        }
        testID="staff-users-top-bar"
      />

      <View className="flex-1 px-4 pt-1 pb-6 gap-3">
        <TextInput
          placeholder="البحث بالاسم أو البريد"
          accessibilityLabel="البحث بالاسم أو البريد"
          value={search}
          onChangeText={setSearch}
          textAlign="right"
          className="rounded-md border border-line dark:border-line-dark bg-surface dark:bg-surface-dark text-fg dark:text-fg-dark px-3 py-3 font-sans"
        />
        {!requests && (
          <View
            className={`${rowStart} items-start gap-2 w-full flex-wrap`}
            testID="staff-users-role-filter"
          >
            {FILTERS.map((option) => (
              <Chip
                key={option.key}
                type="filter"
                label={option.label}
                selected={filter === option.key}
                onPress={() => setFilter(option.key)}
                testID={`users-filter-${option.key}`}
              />
            ))}
          </View>
        )}

        <ReportHistoryList<UserListItem>
          query={query}
          renderRow={(user) => (
            <UserDirectoryRow user={user} onOpen={() => select(user)} />
          )}
          emptyMessage={
            requests
              ? 'لا توجد طلبات حاليًا'
              : filter === 'archived'
                ? 'لا يوجد طلاب في الأرشيف'
                : filter === 'all'
                  ? 'لا مستخدمين بعد'
                  : 'لا مستخدمين بهذا الدور بعد'
          }
          emptyIcon="users"
          skeletonVariant="row"
          serverErrorMessage={SERVER_ERROR_MESSAGE}
          testID="staff-users-list"
        />
      </View>
    </View>
  );
}
