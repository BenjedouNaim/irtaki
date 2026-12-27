import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { StaffUsersListScreen } from '@/features/admin/screens/StaffUsersListScreen';

export default function AdminUsersRoute() {
  const { group, name, gender } = useLocalSearchParams<{
    group: string;
    name: string;
    gender: 'Male' | 'Female';
  }>();
  return group ? (
    <StaffUsersListScreen requests destination={{ id: group, name, gender }} />
  ) : (
    <StaffUsersListScreen />
  );
}
