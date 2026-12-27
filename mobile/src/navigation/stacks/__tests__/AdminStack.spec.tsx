import React from 'react';
import {
  render as rtlRender,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { METRIC_TILE_NULL_VALUE } from '@/shared/components/MetricTile';
import { AdminStack } from '../AdminStack';
import * as dashboardApi from '@/shared/api/dashboard.client';
import { ApiError } from '@/shared/api/types';

jest.mock('@/shared/api/dashboard.client');
jest.mock('@/shared/api/auth.client');
jest.mock('@/shared/api/groups.client', () => ({
  listGroups: async () => ({ data: [] }),
}));
jest.mock('@/shared/api/users.client', () => ({
  listUsers: async () => ({ data: [], pagination: { has_more: false } }),
}));

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: function useFocusEffect(effect: () => void) {
    jest
      .requireActual<typeof import('react')>('react')
      .useEffect(effect, [effect]);
  },
  useRouter: () => ({
    push: mockPush,
  }),
}));

const counts: dashboardApi.AdminDashboardDto = {
  group_count: 4,
  staff_count: 5,
  student_count: 32,
};

let queryClient: QueryClient;

function render(ui: React.ReactElement) {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return rtlRender(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe('AdminStack (SCR-26 Admin Home, Figma 39:2)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(dashboardApi, 'getMyDashboard').mockResolvedValue(counts);
  });

  afterEach(() => {
    queryClient?.clear();
  });

  it('renders the tab-root TopBar and the role line', () => {
    render(<AdminStack />);

    expect(screen.getByTestId('admin-stack')).toBeTruthy();
    expect(screen.getByTestId('admin-top-bar-title').props.children).toBe(
      'الحلقات',
    );
    expect(screen.getByTestId('admin-role-line').props.children).toBe('مشرف');
  });

  it('renders the F-ADM-04 tile shell fed by API-009, not rebuilt', async () => {
    render(<AdminStack />);

    // The shell renders its documented Null state until the call resolves.
    expect(screen.getByTestId('admin-summary-loading')).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByTestId('admin-summary-tiles')).toBeTruthy();
    });

    const expected: [string, string][] = [
      ['groups', '4'],
      ['staff', '5'],
      ['students', '32'],
    ];
    for (const [key, value] of expected) {
      expect(
        screen.getByTestId(`admin-summary-tiles-${key}-value`).props.children,
      ).toBe(value);
    }
    expect(dashboardApi.getMyDashboard).toHaveBeenCalledTimes(1);
  });

  it('keeps the tiles in their Null state and the menu usable when the call fails (UF §24)', async () => {
    jest.spyOn(dashboardApi, 'getMyDashboard').mockRejectedValue(
      new ApiError({
        statusCode: 500,
        error: 'INTERNAL_ERROR',
        message: 'relation "users" does not exist',
      }),
    );

    render(<AdminStack />);

    await waitFor(() => {
      expect(screen.getByTestId('admin-summary-error')).toBeTruthy();
    });
    expect(
      screen.getByText('حدث خطأ أثناء تحميل الصفحة الرئيسية'),
    ).toBeTruthy();
    expect(screen.queryByText(/relation/)).toBeNull();
    for (const key of ['groups', 'staff', 'students']) {
      expect(
        screen.getByTestId(`admin-summary-tiles-${key}-value`).props.children,
      ).toBe(METRIC_TILE_NULL_VALUE);
    }
    expect(screen.getByTestId('supervisor-tabs')).toBeTruthy();
  });
  it('navigates between groups, requests, directory and the shared payment placeholder', async () => {
    render(<AdminStack />);
    expect(await screen.findByTestId('groups-list-screen')).toBeTruthy();
    fireEvent.press(screen.getByTestId('supervisor-tabs-requests'));
    expect(await screen.findByText('لا توجد طلبات حاليًا')).toBeTruthy();
    expect(screen.queryByTestId('staff-users-role-filter')).toBeNull();
    fireEvent.press(screen.getByTestId('supervisor-tabs-users'));
    expect(await screen.findByTestId('staff-users-role-filter')).toBeTruthy();
    fireEvent.press(screen.getByTestId('supervisor-tabs-payment'));
    expect(screen.getByTestId('payment-coming-soon')).toBeTruthy();
    fireEvent.press(screen.getByTestId('supervisor-tabs-groups'));
    expect(await screen.findByTestId('admin-summary-tiles')).toBeTruthy();
    fireEvent.press(screen.getByTestId('admin-summary-tiles-staff'));
    expect(await screen.findByTestId('staff-users-role-filter')).toBeTruthy();
  });
  it('opens SCR-34 Profile from the TopBar trailing slot', () => {
    render(<AdminStack />);

    const profile = screen.getByTestId('profile-button');
    expect(profile.props.accessibilityLabel).toBe('الملف الشخصي');
    fireEvent.press(profile);
    expect(mockPush).toHaveBeenCalledWith('/(app)/profile');
  });
});
