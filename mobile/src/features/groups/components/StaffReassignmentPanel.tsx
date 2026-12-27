import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Banner, ListRow } from '@/shared/components';
import {
  reassignStaff,
  GroupListItemFull,
  GroupStaff,
} from '@/shared/api/groups.client';
import { listUsersByRole, UserListItem } from '@/shared/api/users.client';
import { ApiError } from '@/shared/api/types';
import { StaffPickerSheet } from './StaffPickerSheet';

export interface StaffReassignmentPanelProps {
  groupId: string;
  currentTeacher: GroupStaff;
  onReassigned?: (updatedGroup: GroupListItemFull) => void;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export function StaffReassignmentPanel({
  groupId,
  currentTeacher,
  onReassigned,
  className,
  style,
}: StaffReassignmentPanelProps) {
  // Staff options state
  const [teachers, setTeachers] = useState<UserListItem[]>([]);
  const [isLoadingStaff, setIsLoadingStaff] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Sheet + selection state
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    currentTeacher.id,
  );
  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Update selection when props change
  useEffect(() => {
    setSelectedTeacherId(currentTeacher.id);
  }, [currentTeacher.id]);

  const fetchStaff = useCallback(async () => {
    setIsLoadingStaff(true);
    setFetchError(null);
    try {
      const teachersRes = await listUsersByRole('Teacher');
      setTeachers(teachersRes.data);
    } catch (err) {
      if (err instanceof ApiError) {
        setFetchError(err.message || 'تعذر تحميل قائمة المعلمين');
      } else {
        setFetchError('تعذر الاتصال بالخادم لتحميل قائمة المعلمين.');
      }
    } finally {
      setIsLoadingStaff(false);
    }
  }, []);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  const triggerHaptic = () => {
    if (process.env.EXPO_OS === 'ios' || process.env.EXPO_OS === 'android') {
      try {
        Haptics.selectionAsync();
      } catch {
        // Ignored
      }
    }
  };

  const handleOpenSheet = () => {
    setErrorMessage(null);
    setIsSheetOpen(true);
  };

  const handleCloseSheet = () => {
    if (isSubmitting) return;
    setIsSheetOpen(false);
    setErrorMessage(null);
    setSelectedTeacherId(currentTeacher.id);
  };

  const handleSelect = (sectionKey: string, id: string) => {
    triggerHaptic();
    if (sectionKey === 'teacher') {
      setSelectedTeacherId(id);
    }
    if (errorMessage) setErrorMessage(null);
  };

  const isChanged = selectedTeacherId !== currentTeacher.id;
  const handleSave = async () => {
    if (!isChanged) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    const payload = { teacher_id: selectedTeacherId };
    try {
      const response = await reassignStaff(groupId, payload);

      if (process.env.EXPO_OS === 'ios' || process.env.EXPO_OS === 'android') {
        try {
          await Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success,
          );
        } catch {
          // Ignored
        }
      }

      setIsSheetOpen(false);
      onReassigned?.(response.data as GroupListItemFull);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.statusCode === 422 && err.details && err.details.length > 0) {
          setErrorMessage(err.details[0].message);
        } else {
          setErrorMessage(err.message || 'حدث خطأ أثناء تغيير المعلّم');
        }
      } else {
        setErrorMessage('تعذر الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View
      testID="staff-reassignment-panel"
      className={`w-full gap-2.5 ${className ?? ''}`}
      style={style}
    >
      <ListRow
        title={currentTeacher.full_name || 'غير محدد'}
        subtitle={isLoadingStaff ? 'جارٍ تحميل المعلّمين…' : 'تغيير المعلّم'}
        onPress={handleOpenSheet}
        disabled={isLoadingStaff || Boolean(fetchError)}
        testID="staff-reassign-open-button"
      />
      {fetchError ? (
        <Banner
          tone="error"
          message={fetchError}
          onRetry={fetchStaff}
          testID="staff-reassign-fetch-error"
          retryLabel="إعادة المحاولة"
        />
      ) : null}

      <StaffPickerSheet
        visible={isSheetOpen}
        title="تغيير المعلّم"
        sections={[
          {
            key: 'teacher',
            label: 'المعلّم',
            roleLabel: 'معلّم',
            candidates: teachers,
            selectedId: selectedTeacherId,
            currentId: currentTeacher.id,
            emptyMessage: 'لا يوجد معلمون مسجلون حاليًا',
          },
        ]}
        activeKey="teacher"
        onSelect={handleSelect}
        onClose={handleCloseSheet}
        confirmLabel="تأكيد التغيير"
        onConfirm={handleSave}
        confirmDisabled={!isChanged}
        confirmLoading={isSubmitting}
        confirmTestID="reassign-staff-save-button"
        error={errorMessage}
        testID="reassign-staff"
        optionTestID={(key, id) => `reassign-${key}-option-${id}`}
      />
    </View>
  );
}
