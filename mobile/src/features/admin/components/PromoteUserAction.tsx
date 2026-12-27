import { SCOPE_LABELS, SupervisorScope, useAuthStore } from '@/shared/auth';
import React, { useState } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Button, ConfirmationDialog } from '@/shared/components';
import { ApiError } from '@/shared/api/types';
import { PromotableRole, UserListItem } from '@/shared/api/users.client';
import { usePromoteUserRole } from '../hooks/usePromoteUserRole';
import { PromoteRoleSheet, promotableRoleLabel } from './PromoteRoleSheet';

/** Network unavailable (UF §24) — the same copy every other screen uses. */
const NETWORK_ERROR_MESSAGE =
  'تعذر الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت.';

/** Server error 5xx (UF §24) — generic; the server's own message never shows. */
const SERVER_ERROR_MESSAGE = 'حدث خطأ أثناء ترقية المستخدم';

export function canPromoteUser(
  user: Pick<UserListItem, 'role' | 'supervisor_scope'>,
  both = false,
): boolean {
  return (
    user.role === 'User' ||
    (both &&
      (user.role === 'Supervisor' ||
        (!user.supervisor_scope && ['Student', 'Teacher'].includes(user.role))))
  );
}

/**
 * Maps a promotion failure to Arabic per UF §24: 5xx and network show the
 * generic retry copy, every 4xx shows the exception filter's own Arabic
 * message (`SOURCE_ROLE_NOT_USER`, `CANNOT_PROMOTE_SELF`) verbatim.
 */
function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.statusCode >= 500) return SERVER_ERROR_MESSAGE;
    if (error.details && error.details.length > 0) {
      return error.details[0].message;
    }
    return error.message || SERVER_ERROR_MESSAGE;
  }
  return NETWORK_ERROR_MESSAGE;
}

export interface PromoteUserActionProps {
  user: UserListItem;
  /** Fired with the updated user after a successful promotion. */
  onPromoted?: (user: UserListItem) => void;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

/** Show only compatible grants, then confirm the role and any supervision scope. */
export function PromoteUserAction({
  user,
  onPromoted,
  testID = 'promote-user',
  className,
  style,
}: PromoteUserActionProps) {
  const canGrantSupervisor = useAuthStore(
    (s) => s.role === 'Supervisor' && s.supervisorScope === 'Both',
  );
  const [scope, setScope] = useState<SupervisorScope | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState<PromotableRole | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const promotion = usePromoteUserRole();
  const isSubmitting = promotion.isPending;
  const displayName = user.full_name || user.email;

  if (
    !canPromoteUser(user, canGrantSupervisor) ||
    useAuthStore.getState().userId === user.id
  ) {
    return null;
  }

  const openSheet = () => {
    setSelectedRole(null);
    setErrorMessage(null);
    setIsSheetOpen(true);
  };

  const closeSheet = () => {
    if (isSubmitting) return;
    setIsSheetOpen(false);
    setSelectedRole(null);
    setErrorMessage(null);
  };

  const handleSelectRole = (role: PromotableRole) => {
    setScope(null);
    setSelectedRole(role);
    if (errorMessage) setErrorMessage(null);
  };

  const handleContinue = () => {
    if (
      !selectedRole ||
      (selectedRole === 'Supervisor' && (!scope || !canGrantSupervisor))
    )
      return;
    setIsSheetOpen(false);
    setIsConfirmOpen(true);
  };

  const handleCancelConfirm = () => {
    if (isSubmitting) return;
    setIsConfirmOpen(false);
    setSelectedRole(null);
  };

  const handleConfirm = async () => {
    if (
      !selectedRole ||
      (selectedRole === 'Supervisor' && (!scope || !canGrantSupervisor))
    )
      return;
    try {
      const promoted = await promotion.mutateAsync({
        userId: user.id,
        role: selectedRole,
        ...(selectedRole === 'Supervisor' && scope && { scope }),
      });

      if (process.env.EXPO_OS === 'ios' || process.env.EXPO_OS === 'android') {
        try {
          await Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success,
          );
        } catch {
          // Haptics are best-effort.
        }
      }

      setIsConfirmOpen(false);
      setSelectedRole(null);
      onPromoted?.(promoted);
    } catch (err) {
      // The confirmation is spent; the sheet comes back carrying the reason so
      // the Admin can pick a different role or retry with the same context.
      setIsConfirmOpen(false);
      setErrorMessage(describeError(err));
      setIsSheetOpen(true);
    }
  };

  const roleLabel = selectedRole ? promotableRoleLabel(selectedRole) : '';

  return (
    <>
      <Button
        label={user.role === 'User' ? 'ترقية' : 'إضافة دور'}
        variant="outline"
        size="small"
        onPress={openSheet}
        testID={`${testID}-button`}
        accessibilityLabel={
          user.role === 'User'
            ? `ترقية ${displayName}`
            : `إضافة دور إلى ${displayName}`
        }
        className={className}
        style={style}
      />

      <PromoteRoleSheet
        visible={isSheetOpen}
        canGrantSupervisor={
          canGrantSupervisor &&
          user.role !== 'Supervisor' &&
          !user.supervisor_scope
        }
        canGrantTeacher={user.role === 'User' || user.role === 'Supervisor'}
        scope={scope}
        onSelectScope={setScope}
        userName={displayName}
        selectedRole={selectedRole}
        onSelectRole={handleSelectRole}
        onContinue={handleContinue}
        onClose={closeSheet}
        busy={isSubmitting}
        error={errorMessage}
        testID={`${testID}-sheet`}
      />

      <ConfirmationDialog
        visible={isConfirmOpen}
        weight="standard"
        title={
          user.role === 'User'
            ? `ترقية ${displayName} إلى ${roleLabel}؟`
            : `إضافة دور ${roleLabel} إلى ${displayName}؟`
        }
        message={
          selectedRole === 'Supervisor' && scope
            ? `نطاق الإشراف: ${SCOPE_LABELS[scope]}. يشمل جميع الحلقات والمستخدمين الحاليين والمستقبليين ضمن هذا النطاق.`
            : 'يصبح مؤهلًا للتدريس في حلقة.'
        }
        confirmLabel={
          user.role === 'User' ? `ترقية إلى ${roleLabel}` : 'إضافة الدور'
        }
        cancelLabel="إلغاء"
        loading={isSubmitting}
        onConfirm={() => void handleConfirm()}
        onCancel={handleCancelConfirm}
        testID={`${testID}-confirm`}
      />
    </>
  );
}
