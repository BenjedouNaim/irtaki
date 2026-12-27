import React from 'react';
import { render, fireEvent, act } from '@testing-library/react-native';
import { ProfileScreen } from '../ProfileScreen';
import * as meApi from '@/shared/api/me.client';
import * as authApi from '@/shared/api/auth.client';
import { ApiError } from '@/shared/api/types';
import { useAuthStore } from '@/shared/auth/authStore';

jest.mock('@/shared/api/me.client');
jest.mock('@/shared/api/auth.client');

const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: jest.fn(),
    canDismiss: () => false,
    replace: mockReplace,
  }),
  router: { back: jest.fn() },
}));
jest.mock('@/shared/auth/authStore', () => {
  const original = jest.requireActual('@/shared/auth/authStore');
  return {
    ...original,
  };
});

describe('ProfileScreen (SCR-34)', () => {
  const sampleProfile: meApi.MeResponse = {
    id: '01912345-6789-7000-8000-000000000001',
    role: 'Student',
    email: 'student@example.com',
    full_name: 'أحمد بن علي',
    gender: 'Male',
    timezone: 'Africa/Tunis',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each(['Student', 'Teacher'] as const)(
    'switches %s to supervisor and back from the shared profile',
    async (role) => {
      useAuthStore.getState().setSession('token', role, sampleProfile.id);
      for (const target of ['Supervisor', role] as const) {
        jest.spyOn(meApi, 'getMe').mockResolvedValueOnce({
          ...sampleProfile,
          role,
          supervisor_scope: 'Female',
        });
        const view = render(<ProfileScreen />);
        fireEvent.press(await view.findByTestId('profile-switch-role'));
        expect(useAuthStore.getState().role).toBe(target);
        expect(useAuthStore.getState().supervisorScope).toBe(
          target === 'Supervisor' ? 'Female' : null,
        );
        expect(mockReplace).toHaveBeenCalledWith(
          '/(app)/' + (target === 'Supervisor' ? 'admin' : role.toLowerCase()),
        );
        view.unmount();
      }
      useAuthStore.getState().clearSession();
    },
  );
  it('renders loading skeleton initially while fetching profile', async () => {
    // Return pending promise to keep component in loading state
    jest.spyOn(meApi, 'getMe').mockImplementation(() => new Promise(() => {}));

    const { getByTestId } = await render(<ProfileScreen />);
    expect(getByTestId('profile-loading-skeleton')).toBeTruthy();
  });

  it('renders profile data with read-only displays and editable timezone on successful load', async () => {
    jest.spyOn(meApi, 'getMe').mockResolvedValueOnce(sampleProfile);

    const { findByText, getByText, getByTestId, getByDisplayValue } =
      await render(<ProfileScreen />);

    expect(await findByText('الحساب')).toBeTruthy();
    // Header — avatar initial, name, role badge (Figma 43:73)
    expect(getByText('أ')).toBeTruthy();
    expect(getByText('أحمد بن علي')).toBeTruthy();
    expect(getByText('طالب')).toBeTruthy();
    // Info card — read-only rows (Figma 43:80)
    expect(getByText('student@example.com')).toBeTruthy();
    expect(getByText('ذكر')).toBeTruthy();
    // Timezone stays the single editable field (UF SCR-34)
    expect(getByDisplayValue('Africa/Tunis')).toBeTruthy();
    expect(getByTestId('profile-submit-button')).toBeTruthy();
    expect(getByTestId('profile-logout-button')).toBeTruthy();
    expect(() => getByTestId('profile-switch-role')).toThrow();
    expect(() => getByTestId('privacy-policy-link')).toThrow();
    expect(() => getByTestId('delete-account-link')).toThrow();
  });

  it('renders fallback placeholders when full_name and gender are null', async () => {
    const preEnrollProfile: meApi.MeResponse = {
      id: '01912345-6789-7000-8000-000000000002',
      role: 'User',
      email: 'newuser@example.com',
      full_name: null,
      gender: null,
      timezone: 'Africa/Tunis',
    };
    jest.spyOn(meApi, 'getMe').mockResolvedValueOnce(preEnrollProfile);

    const { findByText, getAllByText, getByText } = await render(
      <ProfileScreen />,
    );

    expect(await findByText('الحساب')).toBeTruthy();
    expect(getByText('newuser@example.com')).toBeTruthy();
    expect(getByText('مستخدم جديد')).toBeTruthy();
    // Both full_name (header) and gender (info row) show 'غير محدد بعد'
    const placeholders = getAllByText('غير محدد بعد');
    expect(placeholders.length).toBe(2);
  });

  it('shows error banner with retry button on fetch failure and retries successfully', async () => {
    jest
      .spyOn(meApi, 'getMe')
      .mockRejectedValueOnce(new Error('Network failure'))
      .mockResolvedValueOnce(sampleProfile);

    const { findByTestId, getByTestId, findByText } = await render(
      <ProfileScreen />,
    );

    expect(await findByTestId('profile-load-error-banner')).toBeTruthy();
    expect(getByTestId('profile-load-error-banner-icon')).toBeTruthy();
    expect(getByTestId('profile-load-error-banner-retry-button')).toBeTruthy();

    await act(async () => {
      fireEvent.press(getByTestId('profile-load-error-banner-retry-button'));
    });

    expect(await findByText('الحساب')).toBeTruthy();
    expect(meApi.getMe).toHaveBeenCalledTimes(2);
  });

  it('validates timezone presence on submit (client validation)', async () => {
    jest.spyOn(meApi, 'getMe').mockResolvedValueOnce(sampleProfile);

    const { findByTestId, getByTestId, findByText } = await render(
      <ProfileScreen />,
    );

    await findByTestId('profile-screen');

    await act(async () => {
      fireEvent.changeText(getByTestId('profile-timezone-input'), '');
    });

    await act(async () => {
      fireEvent.press(getByTestId('profile-submit-button'));
    });

    expect(await findByText('المنطقة الزمنية مطلوبة')).toBeTruthy();
    expect(meApi.updateProfile).not.toHaveBeenCalled();
  });

  it('successfully submits timezone update and shows success banner', async () => {
    jest.spyOn(meApi, 'getMe').mockResolvedValueOnce(sampleProfile);
    const updatedProfile: meApi.MeResponse = {
      ...sampleProfile,
      timezone: 'Europe/Paris',
    };
    jest.spyOn(meApi, 'updateProfile').mockResolvedValueOnce(updatedProfile);

    const { findByTestId, getByTestId, findByText } = await render(
      <ProfileScreen />,
    );

    await findByTestId('profile-screen');

    await act(async () => {
      fireEvent.changeText(
        getByTestId('profile-timezone-input'),
        'Europe/Paris',
      );
    });

    await act(async () => {
      fireEvent.press(getByTestId('profile-submit-button'));
    });

    expect(meApi.updateProfile).toHaveBeenCalledWith({
      timezone: 'Europe/Paris',
    });

    expect(await findByText('تم تحديث الملف الشخصي بنجاح')).toBeTruthy();
    expect(getByTestId('profile-success-banner')).toBeTruthy();
  });

  it('handles 422 INVALID_TIMEZONE error from backend with field-level error', async () => {
    jest.spyOn(meApi, 'getMe').mockResolvedValueOnce(sampleProfile);
    jest.spyOn(meApi, 'updateProfile').mockRejectedValueOnce(
      new ApiError({
        statusCode: 422,
        error: 'INVALID_TIMEZONE',
        message: 'المنطقة الزمنية غير صالحة',
        details: [
          { field: 'timezone', message: 'المنطقة الزمنية المحددة غير صالحة' },
        ],
      }),
    );

    const { findByTestId, getByTestId, findByText } = await render(
      <ProfileScreen />,
    );

    await findByTestId('profile-screen');

    await act(async () => {
      fireEvent.changeText(
        getByTestId('profile-timezone-input'),
        'Invalid/Timezone',
      );
    });

    await act(async () => {
      fireEvent.press(getByTestId('profile-submit-button'));
    });

    expect(await findByText('المنطقة الزمنية المحددة غير صالحة')).toBeTruthy();
  });

  it('handles network error on submit and shows general error banner preserving form input', async () => {
    jest.spyOn(meApi, 'getMe').mockResolvedValueOnce(sampleProfile);
    jest
      .spyOn(meApi, 'updateProfile')
      .mockRejectedValueOnce(new Error('Network error'));

    const { findByTestId, getByTestId, findByText, getByDisplayValue } =
      await render(<ProfileScreen />);

    await findByTestId('profile-screen');

    await act(async () => {
      fireEvent.changeText(getByTestId('profile-timezone-input'), 'UTC');
    });

    await act(async () => {
      fireEvent.press(getByTestId('profile-submit-button'));
    });

    expect(
      await findByText('تعذر الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت.'),
    ).toBeTruthy();
    expect(getByTestId('profile-general-error')).toBeTruthy();
    // Form value preserved
    expect(getByDisplayValue('UTC')).toBeTruthy();
  });

  it('logs out with a single tap: ends Firebase session and clears local state (UF §9)', async () => {
    jest.spyOn(meApi, 'getMe').mockResolvedValueOnce(sampleProfile);
    jest
      .spyOn(authApi, 'logoutUser')
      .mockImplementationOnce(async () =>
        useAuthStore.getState().clearSession(),
      );
    useAuthStore
      .getState()
      .setSession('access-token', 'Student', 'local-user-id');

    const { findByTestId, getByTestId } = await render(<ProfileScreen />);

    await findByTestId('profile-screen');

    await act(async () => {
      fireEvent.press(getByTestId('profile-logout-button'));
    });

    expect(authApi.logoutUser).toHaveBeenCalledWith();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('offers the SCR-35 menu row and navigates to it (UF §26)', async () => {
    jest.spyOn(meApi, 'getMe').mockResolvedValueOnce(sampleProfile);

    const { findByTestId, getByTestId, getByText } = await render(
      <ProfileScreen />,
    );

    await findByTestId('profile-screen');
    // Figma 43:92 — title + subtitle + bell.
    expect(getByText('تفضيلات الإشعارات')).toBeTruthy();
    expect(getByText('كتم فئات محددة')).toBeTruthy();

    fireEvent.press(getByTestId('profile-notification-preferences-row'));

    expect(mockPush).toHaveBeenCalledWith('/(app)/notification-preferences');
  });
});
