import { arabicText } from '@/shared/theme/arabicText';
import React, { useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { ModalSheet } from '@/shared/components/ModalSheet';
import { Icon } from '@/shared/components/Icon';
import { rowStart } from '@/shared/theme/rtl';
import { typography } from '@/shared/theme/typography';
import { useThemeColors } from '@/shared/theme/colors';
import { COUNTRIES, Country, countryFlag } from '../utils/countries';

export function CountryPicker({
  visible,
  onClose,
  onSelect,
  value,
  dialing = false,
}: {
  visible: boolean;
  onClose: () => void;
  onSelect: (country: Country) => void;
  value: Country;
  dialing?: boolean;
}) {
  const [search, setSearch] = useState('');
  const colors = useThemeColors();
  const query = search.trim().toLowerCase();
  const data = COUNTRIES.filter(
    (c) =>
      !query ||
      c.name.includes(query) ||
      c.code.toLowerCase().includes(query) ||
      (dialing && `+${c.dial}`.includes(query)),
  );
  return (
    <ModalSheet
      visible={visible}
      title={dialing ? 'رمز البلد' : 'الدولة'}
      onClose={() => {
        setSearch('');
        onClose();
      }}
      tall
      testID="country-picker"
    >
      <View className="flex-1 gap-3">
        <View
          className={`${rowStart} items-center rounded-lg border border-line dark:border-line-dark px-3 gap-2`}
        >
          <Icon name="search" tone="secondary" size={20} />
          <TextInput
            accessibilityLabel="ابحث عن دولة"
            placeholderTextColor={colors.textTertiary}
            value={search}
            onChangeText={setSearch}
            placeholder="ابحث عن دولة"
            textAlign="right"
            className={`${typography.bodyMd} flex-1 min-h-12 text-fg dark:text-fg-dark`}
          />
        </View>
        <FlatList
          keyboardShouldPersistTaps="handled"
          data={data}
          keyExtractor={(c) => c.code}
          style={{ flex: 1 }}
          renderItem={({ item }) => {
            const disabled = item.code === 'IL';
            const selected = !disabled && item.code === value.code;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected, disabled }}
                disabled={disabled}
                onPress={() => {
                  onSelect(item);
                  setSearch('');
                }}
                className={`${rowStart} items-center min-h-[52px] rounded-lg gap-3 px-3 py-2 ${selected ? 'bg-primary-subtle dark:bg-primary-subtle-dark' : ''}`}
              >
                <Text className={`text-xl ${disabled ? 'opacity-30' : ''}`}>
                  {countryFlag(item.code)}
                </Text>
                <View
                  className={`flex-1 ${disabled ? `${rowStart} items-center gap-2` : 'gap-1'}`}
                >
                  <Text
                    className={`${typography.bodyLg} text-right ${disabled ? 'text-fg-tertiary dark:text-fg-tertiary-dark line-through' : 'text-fg dark:text-fg-dark'}`}
                    style={arabicText}
                  >
                    {item.name}
                  </Text>
                  {disabled && (
                    <Text
                      className={`${typography.labelMd} shrink text-right text-fg-secondary dark:text-fg-secondary-dark`}
                      style={arabicText}
                    >
                      (عذرًا، لسنا الأمم المتحدة 🤮)
                    </Text>
                  )}
                </View>
                {dialing && (
                  <Text
                    style={{ writingDirection: 'ltr' }}
                    className={`${typography.bodyMd} ${disabled ? 'text-fg-tertiary dark:text-fg-tertiary-dark' : 'text-fg-secondary dark:text-fg-secondary-dark'}`}
                  >
                    +{item.dial}
                  </Text>
                )}
                {selected && <Icon name="check" tone="brand" size={18} />}
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <Text
              className={`${typography.bodyMd} text-center text-fg-secondary dark:text-fg-secondary-dark`}
            >
              لا توجد نتائج
            </Text>
          }
        />
      </View>
    </ModalSheet>
  );
}
