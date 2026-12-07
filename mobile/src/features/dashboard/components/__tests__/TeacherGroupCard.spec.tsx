import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { TeacherGroupCard } from '../TeacherGroupCard';
const group = {
  id: 'g1',
  name: 'حلقة المنستير',
  recitation_day: 7,
  student_count: 20,
};
it('shows only the group name, recitation day and enrolled student count', () => {
  const onPress = jest.fn();
  render(<TeacherGroupCard group={group} onPress={onPress} />);
  expect(screen.getByText('حلقة المنستير')).toBeTruthy();
  expect(screen.getByText('يوم التسميع: الأحد · 20 طالب')).toBeTruthy();
  expect(screen.queryByText('متوسط الالتزام')).toBeNull();
  fireEvent.press(screen.getByTestId('teacher-group-card'));
  expect(onPress).toHaveBeenCalledTimes(1);
});
