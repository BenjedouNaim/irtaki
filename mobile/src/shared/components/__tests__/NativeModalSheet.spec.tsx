import React from 'react';
import { Text } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { NativeModalSheet } from '../NativeModalSheet';
import { NativeSheetScreen } from '../NativeSheetScreen';
import { useNativeSheetState } from '../nativeSheetState';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
};
const mockAddListener = jest.fn();
const mockNavigation = { addListener: mockAddListener };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useNavigation: () => mockNavigation,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

describe('Android native form sheets', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useNativeSheetState.getState().setSheet(null);
    mockAddListener.mockReturnValue(jest.fn());
  });

  it('presents a compact sheet and replaces only the sheet when editing needs a tall detent', () => {
    const onClose = jest.fn();
    const { rerender } = render(
      <NativeModalSheet visible title="Range" onClose={onClose}>
        <Text>Range summary</Text>
      </NativeModalSheet>,
    );
    expect(mockRouter.push).toHaveBeenCalledWith('/(app)/native-sheet');
    rerender(
      <NativeModalSheet visible tall title="Editor" onClose={onClose}>
        <Text>Editor content</Text>
      </NativeModalSheet>,
    );
    expect(mockRouter.replace).toHaveBeenCalledWith('/(app)/native-sheet-tall');
    expect(useNativeSheetState.getState().sheet?.title).toBe('Editor');
    rerender(
      <NativeModalSheet visible={false} title="Editor" onClose={onClose}>
        <Text>Editor content</Text>
      </NativeModalSheet>,
    );
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(useNativeSheetState.getState().sheet).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('native dismissal closes the source state, while resize replacement does not', () => {
    const onClose = jest.fn();
    const onDismiss = jest.fn();
    useNativeSheetState.getState().setSheet({
      id: Symbol('test'),
      title: 'Editor',
      children: <Text>Content</Text>,
      onClose,
      onDismiss,
    });
    render(<NativeSheetScreen />);
    const listener = mockAddListener.mock.calls[0][1] as (event: {
      data: { action: { type: string } };
    }) => void;
    act(() => listener({ data: { action: { type: 'REPLACE' } } }));
    expect(onDismiss).not.toHaveBeenCalled();
    expect(useNativeSheetState.getState().sheet).not.toBeNull();
    act(() => listener({ data: { action: { type: 'POP' } } }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(useNativeSheetState.getState().sheet).toBeNull();
  });
});
