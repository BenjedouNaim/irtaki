import React from 'react';
import {
  render,
  screen,
  fireEvent,
  cleanup,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TeacherStack } from '../TeacherStack';
import * as dashboardApi from '@/shared/api/dashboard.client';
import * as meApi from '@/shared/api/me.client';
import * as membershipApi from '@/shared/api/memberships.client';
import { useAuthStore } from '@/shared/auth';
import { ApiError } from '@/shared/api/types';
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/shared/api/dashboard.client');
jest.mock('@/shared/api/me.client');
jest.mock('@/shared/api/memberships.client');
const teacherDashboard = {
  groups: [
    { id: 'g1', name: 'حلقة المنستير', recitation_day: 7, student_count: 20 },
    { id: 'g2', name: 'حلقة الفجر', recitation_day: 1, student_count: 0 },
  ],
};
let client: QueryClient;
function launch() {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  render(
    <QueryClientProvider client={client}>
      <TeacherStack />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.getState().setSession('token', 'Teacher', 't1');
  jest.mocked(meApi.getMe).mockResolvedValue({
    id: 't1',
    email: 'teacher@example.com',
    role: 'Teacher',
    full_name: 'محمد',
    gender: 'Male',
    timezone: 'Africa/Tunis',
  });
  jest.mocked(dashboardApi.getMyDashboard).mockResolvedValue(teacherDashboard);
});
afterEach(() => {
  cleanup();
  client?.clear();
});
it('shows groups in server order with no activity stats, and opens the roster', async () => {
  launch();
  const row = await screen.findByTestId('teacher-group-row-g1');
  expect(screen.getByText('يوم التسميع: الأحد · 20 طالب')).toBeTruthy();
  expect(screen.getByText('يوم التسميع: الاثنين · 0 طالب')).toBeTruthy();
  expect(screen.queryByText('نسبة الإرسال')).toBeNull();
  expect(membershipApi.getMyMembership).not.toHaveBeenCalled();
  fireEvent.press(row);
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/(app)/teacher/groups/[id]/roster',
    params: { id: 'g1' },
  });
  fireEvent.press(screen.getByTestId('profile-button'));
  expect(mockPush).toHaveBeenCalledWith('/(app)/profile');
});
it('shows a factual empty state', async () => {
  jest.mocked(dashboardApi.getMyDashboard).mockResolvedValue({ groups: [] });
  launch();
  expect(await screen.findByTestId('teacher-groups-empty')).toBeTruthy();
});
it('shows a generic error without leaking internal details', async () => {
  jest.mocked(dashboardApi.getMyDashboard).mockRejectedValue(
    new ApiError({
      statusCode: 500,
      error: 'INTERNAL_ERROR',
      message: 'SQL error',
    }),
  );
  launch();
  expect(await screen.findByTestId('teacher-groups-error')).toBeTruthy();
  expect(screen.queryByText('SQL error')).toBeNull();
});
