import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AyahRangePickerSheet } from '../AyahRangePickerSheet';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const surahs = [
  { number: 1, name_ar: 'الفَاتِحة', ayah_count: 7, ordinal_offset: 0 },
  { number: 2, name_ar: 'البَقَرَة', ayah_count: 286, ordinal_offset: 7 },
];
function start(surah: string) {
  fireEvent.press(screen.getByTestId('range-from'));
  fireEvent.press(screen.getByLabelText(`سورة ${surah}`));
}
function end(surah: string) {
  fireEvent.press(screen.getByTestId('range-to'));
  fireEvent.press(screen.getByLabelText(`سورة ${surah}`));
}
describe('AyahRangePickerSheet', () => {
  it('starts empty and confirms both endpoints, searching unvocalized Arabic', () => {
    const confirm = jest.fn();
    render(
      <AyahRangePickerSheet
        visible
        surahs={surahs}
        onCancel={jest.fn()}
        onConfirm={confirm}
      />,
    );
    expect(screen.getByTestId('add-ayah-range')).toBeDisabled();
    fireEvent.press(screen.getByTestId('range-from'));
    fireEvent.changeText(screen.getByLabelText('ابحث عن سورة'), 'البقرة');
    fireEvent.press(screen.getByLabelText('سورة البَقَرَة'));
    fireEvent.changeText(screen.getByTestId('ayah-number'), '20');
    fireEvent.press(screen.getByTestId('confirm-endpoint'));
    expect(screen.getByTestId('add-ayah-range')).toBeDisabled();
    end('البَقَرَة');
    fireEvent.changeText(screen.getByTestId('ayah-number'), '23');
    fireEvent.press(screen.getByTestId('confirm-endpoint'));
    fireEvent.press(screen.getByTestId('add-ayah-range'));
    expect(confirm).toHaveBeenCalledWith({
      from: { surah: 2, ayah: 20 },
      to: { surah: 2, ayah: 23 },
    });
  });
  it('limits held adjustments to the actual surah boundary and stops on release', () => {
    jest.useFakeTimers();
    try {
      render(
        <AyahRangePickerSheet
          visible
          surahs={surahs}
          onCancel={jest.fn()}
          onConfirm={jest.fn()}
        />,
      );
      start('الفَاتِحة');
      expect(screen.getByLabelText('إنقاص رقم الآية')).toBeDisabled();
      fireEvent(screen.getByLabelText('زيادة رقم الآية'), 'longPress');
      act(() => jest.advanceTimersByTime(1000));
      expect(screen.getByTestId('ayah-number')).toHaveProp('value', '7');
      expect(screen.getByLabelText('زيادة رقم الآية')).toBeDisabled();
      fireEvent(screen.getByLabelText('زيادة رقم الآية'), 'pressOut');
      act(() => jest.advanceTimersByTime(1000));
      expect(screen.getByTestId('ayah-number')).toHaveProp('value', '7');
    } finally {
      jest.useRealTimers();
    }
  });
  it('rejects reversed ranges and keeps overlap validation on the summary', () => {
    const confirm = jest.fn();
    render(
      <AyahRangePickerSheet
        visible
        surahs={surahs}
        onCancel={jest.fn()}
        onConfirm={confirm}
        validateRange={() => 'يتداخل النطاق مع المحفوظ القديم'}
      />,
    );
    start('البَقَرَة');
    fireEvent.press(screen.getByTestId('confirm-endpoint'));
    end('الفَاتِحة');
    fireEvent.press(screen.getByTestId('confirm-endpoint'));
    expect(screen.getByTestId('add-ayah-range')).toBeDisabled();
    end('البَقَرَة');
    fireEvent.press(screen.getByTestId('confirm-endpoint'));
    expect(screen.getByText('يتداخل النطاق مع المحفوظ القديم')).toBeTruthy();
    expect(screen.getByTestId('add-ayah-range')).toBeDisabled();
    expect(confirm).not.toHaveBeenCalled();
  });
});
