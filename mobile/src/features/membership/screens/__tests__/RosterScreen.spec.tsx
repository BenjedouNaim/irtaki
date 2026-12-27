import React from 'react';
import { render, screen } from '@testing-library/react-native';
import RosterScreen from '../RosterScreen';
import { getGroupMemberships } from '@/shared/api/memberships.client';
jest.mock('@/shared/api/memberships.client');
it('only shows active students without opening historical records', async () => {
  const entry = {
    id: '1',
    user: { id: 'a', full_name: 'أمل', gender: 'Female' },
    started_at: '2026-01-01',
  };
  jest.mocked(getGroupMemberships).mockResolvedValue({
    data: [
      { ...entry, state: 'Active' },
      { ...entry, id: '2', state: 'Terminated' },
    ],
  });
  render(<RosterScreen groupId="g" />);
  expect(await screen.findByTestId('roster-row-1')).toBeTruthy();
  expect(screen.queryByTestId('roster-row-2')).toBeNull();
});
