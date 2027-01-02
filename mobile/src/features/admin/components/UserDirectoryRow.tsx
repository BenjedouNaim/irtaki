import { SCOPE_LABELS } from '@/shared/auth/types';
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Icon, IconName } from '@/shared/components';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';
import { UserListItem } from '@/shared/api/users.client';

const ROLE_LABELS: Record<string, string> = {
  Supervisor: 'مشرف',
  Teacher: 'معلّم',
  Student: 'طالب',
  User: 'مستخدم',
};

/** Figma 42:437 — staff wear the shield, a Student the cap, a User the bust. */
const ROLE_ICONS: Record<string, IconName> = {
  Supervisor: 'shield',
  Teacher: 'shield',
  Student: 'graduation',
  User: 'user',
};

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role;
}

export interface UserDirectoryRowProps {
  user: UserListItem;
  onOpen: () => void;
  testID?: string;
}

export function UserDirectoryRow({
  user,
  onOpen,
  testID = `user-row-${user.id}`,
}: UserDirectoryRowProps) {
  const label =
    user.archived_on && !user.supervisor_scope ? 'مؤرشف' : accountRoles(user);
  const hasName = Boolean(user.full_name?.trim());
  const title = user.full_name?.trim() || user.email;
  const subtitle = user.group
    ? label + ' · ' + user.group.name
    : hasName
      ? label + ' · ' + user.email
      : label;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onOpen}
      className={`${rowStart} items-center gap-3 rounded-md bg-surface dark:bg-surface-dark border border-line dark:border-line-dark px-3 py-3`}
    >
      <View className="w-10 h-10 rounded-full items-center justify-center bg-primary-subtle dark:bg-primary-subtle-dark">
        <Icon
          name={
            user.archived_on ? 'archive' : (ROLE_ICONS[user.role] ?? 'user')
          }
          tone="brand"
        />
      </View>
      <View className="flex-1">
        <Text
          maxFontSizeMultiplier={1.6}
          testID={`${testID}-title`}
          className={`${typography.bodyMdMedium} text-right text-fg dark:text-fg-dark`}
        >
          {title}
        </Text>
        <Text
          maxFontSizeMultiplier={1.6}
          testID={`${testID}-subtitle`}
          className={`${typography.caption} text-right text-fg-secondary dark:text-fg-secondary-dark`}
        >
          {subtitle}
        </Text>
      </View>
      <Icon name="chevron-left" tone="brand" size={16} />
    </Pressable>
  );
}

export function accountRoles(user: UserListItem) {
  if (user.archived_on && user.supervisor_scope)
    return (
      'مشرف · ' + SCOPE_LABELS[user.supervisor_scope] + ' · عضوية الطالب مؤرشفة'
    );
  return user.supervisor_scope
    ? `${user.role !== 'Supervisor' ? roleLabel(user.role) + ' · ' : ''}مشرف · ${SCOPE_LABELS[user.supervisor_scope]}`
    : roleLabel(user.role);
}
