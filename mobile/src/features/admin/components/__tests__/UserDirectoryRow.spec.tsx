import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as usersApi from '@/shared/api/users.client';
import { UserDirectoryRow, roleLabel } from '../UserDirectoryRow';

jest.mock('@/shared/api/users.client');

function renderRow(user: usersApi.UserListItem, onOpen = jest.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <UserDirectoryRow user={user} onOpen={onOpen} />
    </QueryClientProvider>,
  );
}

function user(
  overrides: Partial<usersApi.UserListItem> = {},
): usersApi.UserListItem {
  return {
    id: 'u1',
    email: 'mounir@example.com',
    full_name: 'منير الغربي',
    role: 'User',
    ...overrides,
  };
}

describe('UserDirectoryRow (SCR-32, Figma 42:437)', () => {
  it('opens one detail for a dual-role account and shows both roles', () => {
    const open = jest.fn();
    const { getByTestId } = renderRow(
      user({ role: 'Student', supervisor_scope: 'Female' }),
      open,
    );
    expect(getByTestId('user-row-u1-subtitle')).toHaveTextContent(
      'طالب · مشرف · إناث · mounir@example.com',
    );
    fireEvent.press(getByTestId('user-row-u1'));
    expect(open).toHaveBeenCalledTimes(1);
  });
  it.each([
    ['Teacher', 'معلّم'],
    ['Student', 'طالب'],
    ['Supervisor', 'مشرف'],
  ])('labels %s', (role, label) => {
    expect(roleLabel(role)).toBe(label);
  });
  it('titles the row with the full name and puts the role and email underneath', () => {
    const { getByTestId } = renderRow(user({ role: 'Teacher' }));

    expect(getByTestId('user-row-u1-title').props.children).toBe('منير الغربي');
    expect(getByTestId('user-row-u1-subtitle').props.children).toBe(
      'معلّم · mounir@example.com',
    );
  });

  it('falls back to the email as the title when the account has no name yet', () => {
    const { getByTestId } = renderRow(user({ full_name: null }));

    expect(getByTestId('user-row-u1-title').props.children).toBe(
      'mounir@example.com',
    );
    // The email is already the title — the meta line stays the role alone.
    expect(getByTestId('user-row-u1-subtitle').props.children).toBe('مستخدم');
  });

  it('never clips its text when the OS font scale is raised (UF §32)', () => {
    const { getByTestId } = renderRow(user());

    expect(
      getByTestId('user-row-u1-title').props.maxFontSizeMultiplier,
    ).toBeDefined();
    expect(
      getByTestId('user-row-u1-subtitle').props.maxFontSizeMultiplier,
    ).toBeDefined();
  });
});

it('keeps supervision visible when only student membership is archived', () => {
  const { getByTestId } = renderRow(
    user({
      role: 'Supervisor',
      supervisor_scope: 'Female',
      archived_on: '2027-01-02',
      group: { id: 'g', membership_id: 'm', name: 'الفجر' },
    }),
  );
  expect(getByTestId('user-row-u1-subtitle')).toHaveTextContent(
    'مشرف · إناث · عضوية الطالب مؤرشفة · الفجر',
  );
});
