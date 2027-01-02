import * as groupsApi from '@/shared/api/groups.client';
import React from 'react';
import {
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as usersApi from '@/shared/api/users.client';
import { ApiError, NetworkError } from '@/shared/api/types';
import { StaffUsersListScreen } from '../StaffUsersListScreen';

jest.mock('@/shared/api/users.client');

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: () => mockBack() },
  useRouter: () => ({ back: mockBack, push: jest.fn() }),
}));

function user(
  id: string,
  role: string,
  full_name: string | null = `مستخدم ${id}`,
): usersApi.UserListItem {
  return { id, email: `${id}@example.com`, full_name, role };
}

const firstPage: usersApi.ListUsersResponse = {
  data: [user('u3', 'Teacher'), user('u2', 'User', null)],
  pagination: { next_cursor: 'cursor-2', has_more: true },
};
const lastPage: usersApi.ListUsersResponse = {
  data: [user('u1', 'Student')],
  pagination: { next_cursor: null, has_more: false },
};

let queryClient: QueryClient;

function renderScreen() {
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <StaffUsersListScreen />
    </QueryClientProvider>,
  );
}

describe('StaffUsersListScreen (SCR-32, F-ADM-02, Figma 42:395)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    queryClient?.clear();
  });

  it('opens on "الكل", asking API-053 for the unfiltered first page', async () => {
    jest.spyOn(usersApi, 'listUsers').mockResolvedValue(firstPage);
    renderScreen();

    expect(screen.getByTestId('staff-users-top-bar-title').props.children).toBe(
      'المستخدمون',
    );
    expect(
      screen.getByTestId('users-filter-all').props.accessibilityState.selected,
    ).toBe(true);
    expect(await screen.findByTestId('user-row-u3')).toBeTruthy();
    expect(usersApi.listUsers).toHaveBeenCalledWith({
      view: 'assigned',
      limit: 20,
    });
  });

  it('shows a layout-matched skeleton before the first page arrives (UF §22)', async () => {
    let release: (page: usersApi.ListUsersResponse) => void = () => {};
    jest.spyOn(usersApi, 'listUsers').mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    renderScreen();

    expect(screen.getByTestId('staff-users-list-skeleton')).toBeTruthy();
    expect(screen.queryByTestId('staff-users-list-list')).toBeNull();

    release(firstPage);
    expect(await screen.findByTestId('user-row-u3')).toBeTruthy();
  });

  it('shows completed registration details in the requests tab', async () => {
    jest
      .spyOn(usersApi, 'listUsers')
      .mockResolvedValue({ ...firstPage, data: [user('u2', 'User')] });
    jest.spyOn(usersApi, 'reviewRegistration').mockResolvedValue({
      existing_student: false,
      phone_number: '+21621111111',
      birth_date: '2000-01-01',
      occupation: 'طالب',
      country_code: 'TN',
      city: 'تونس',
      old_coverage: [],
      program_coverage: [],
      memorization_direction: 'forward',
    });
    const client = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity } },
    });
    render(
      <QueryClientProvider client={client}>
        <StaffUsersListScreen requests />
      </QueryClientProvider>,
    );
    fireEvent.press(await screen.findByTestId('user-row-u2'));
    expect(await screen.findByText('+21621111111')).toBeTruthy();
    expect(usersApi.listUsers).toHaveBeenCalledWith(
      expect.objectContaining({ view: 'requests', role: 'User' }),
    );
    client.clear();
  });
  it('re-reads the directory with the APIS §9.3 role filter when a chip is tapped', async () => {
    jest.spyOn(usersApi, 'listUsers').mockResolvedValue(firstPage);
    renderScreen();
    await screen.findByTestId('user-row-u3');

    jest.spyOn(usersApi, 'listUsers').mockResolvedValue(lastPage);
    fireEvent.press(screen.getByTestId('users-filter-Teacher'));

    await waitFor(() =>
      expect(usersApi.listUsers).toHaveBeenLastCalledWith({
        role: 'Teacher',
        view: 'assigned',
        limit: 20,
      }),
    );
    expect(
      screen.getByTestId('users-filter-Teacher').props.accessibilityState
        .selected,
    ).toBe(true);
  });

  it('loads the next page from the server cursor when the list reaches its end', async () => {
    jest
      .spyOn(usersApi, 'listUsers')
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(lastPage);
    renderScreen();
    await screen.findByTestId('user-row-u3');

    fireEvent(screen.getByTestId('staff-users-list-list'), 'onEndReached');

    expect(await screen.findByTestId('user-row-u1')).toBeTruthy();
    expect(usersApi.listUsers).toHaveBeenLastCalledWith({
      view: 'assigned',
      limit: 20,
      cursor: 'cursor-2',
    });
  });

  it('shows the factual empty state when a role filter matches nobody (UF §23)', async () => {
    jest.spyOn(usersApi, 'listUsers').mockResolvedValue({
      data: [],
      pagination: { next_cursor: null, has_more: false },
    });
    renderScreen();
    await screen.findByTestId('staff-users-list-empty');

    expect(screen.getByText('لا مستخدمين بعد')).toBeTruthy();

    fireEvent.press(screen.getByTestId('users-filter-Supervisor'));
    expect(await screen.findByText('لا مستخدمين بهذا الدور بعد')).toBeTruthy();
  });

  it('shows the generic Arabic copy on a 5xx, never the server message (UF §24)', async () => {
    jest.spyOn(usersApi, 'listUsers').mockRejectedValue(
      new ApiError({
        statusCode: 500,
        error: 'INTERNAL_ERROR',
        message: 'relation "users" does not exist',
      }),
    );
    renderScreen();

    expect(await screen.findByTestId('staff-users-list-error')).toBeTruthy();
    expect(
      screen.getByText('حدث خطأ أثناء تحميل قائمة المستخدمين'),
    ).toBeTruthy();
    expect(screen.queryByText('relation "users" does not exist')).toBeNull();
  });

  it('shows the network retry copy and retries on demand (UF §24)', async () => {
    const listUsers = jest
      .spyOn(usersApi, 'listUsers')
      .mockRejectedValueOnce(new NetworkError())
      .mockResolvedValue(firstPage);
    renderScreen();

    await screen.findByTestId('staff-users-list-error');
    expect(
      screen.getByText('تعذر الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت.'),
    ).toBeTruthy();

    fireEvent.press(screen.getByTestId('staff-users-list-error-retry-button'));

    expect(await screen.findByTestId('user-row-u3')).toBeTruthy();
    expect(listUsers).toHaveBeenCalledTimes(2);
  });
  it('archives only on confirmation and restores to a selected active group', async () => {
    const group = { id: 'first', name: 'الفجر', membership_id: 'mem' };
    const student = {
      ...user('u1', 'Student', 'عمر سالم'),
      gender: 'Male' as const,
      group,
      onboarded: true,
    };
    const page = (data: usersApi.UserListItem[]) => ({
      data,
      pagination: lastPage.pagination,
    });
    let archived = false;
    jest
      .spyOn(usersApi, 'listUsers')
      .mockImplementation(async (params) =>
        page(
          params?.view === 'archived'
            ? archived
              ? [{ ...student, role: 'User', archived_on: '2027-01-02' }]
              : []
            : archived
              ? []
              : [student],
        ),
      );
    const save = jest
      .spyOn(usersApi, 'setStudentArchived')
      .mockImplementation(async (_id, _m, _g, flag) => {
        archived = flag;
      });
    jest.spyOn(groupsApi, 'listGroups').mockResolvedValue({
      data: [
        { ...group, gender: 'Male', lifecycle_state: 'Active' },
        {
          id: 'other',
          name: 'الفرقان',
          gender: 'Male',
          lifecycle_state: 'Active',
        },
        {
          id: 'inactive',
          name: 'قديمة',
          gender: 'Male',
          lifecycle_state: 'Archived',
        },
      ],
    } as Awaited<ReturnType<typeof groupsApi.listGroups>>);
    renderScreen();
    const press = async (text: string) =>
      fireEvent.press(await screen.findByText(text));
    await press('عمر سالم');
    await press('أرشفة الطالب');
    await press('إلغاء');
    expect(save).not.toHaveBeenCalled();
    await press('أرشفة الطالب');
    await press('أرشفة');
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('u1', 'mem', 'first', true),
    );
    await press('الأرشيف');
    await press('عمر سالم');
    expect(screen.queryByText('نقل إلى حلقة أخرى')).toBeNull();
    await press('استعادة الطالب');
    expect(await screen.findByText('الفجر')).toBeTruthy();
    expect(screen.queryByText('قديمة')).toBeNull();
    await press('الفرقان');
    await press('استعادة');
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('u1', 'mem', 'other', false),
    );
    expect(await screen.findByText('لا يوجد طلاب في الأرشيف')).toBeTruthy();
  });
});
