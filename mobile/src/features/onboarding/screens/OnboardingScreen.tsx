import { arabicText } from '@/shared/theme/arabicText';
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, Text, TextInput, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Button } from '@/shared/components/Button';
import {
  FormField,
  getInputClassName,
  nativeInputTextStyle,
} from '@/shared/components/FormField';
import { Icon, type IconName } from '@/shared/components/Icon';
import { AccountPrivacyLinks } from '@/shared/components/AccountPrivacyLinks';
import { Banner } from '@/shared/components/Banner';
import { SkeletonLoader } from '@/shared/components/SkeletonLoader';
import { TextInputField } from '@/features/auth/components/TextInputField';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';
import { useNativeSheetState } from '@/shared/components/nativeSheetState';
import { useThemeColors } from '@/shared/theme/colors';
import {
  checkOnboardingPhone,
  completeOnboarding,
  previewMemorization,
} from '@/shared/api/onboarding.client';
import { listSurahs, listHizbBoundaries } from '@/shared/api/quran.client';
import { ApiError } from '@/shared/api/types';
import { getMe } from '@/shared/api/me.client';
import { logoutUser } from '@/shared/api/auth.client';
import { useAuthStore } from '@/shared/auth';
import { homeRouteForRole } from '@/navigation/roleHome';
import { CountryPicker } from '../components/CountryPicker';
import { BirthDatePicker } from '../components/BirthDatePicker';
import { OnboardingLayout, StepTitle } from '../components/OnboardingLayout';
import { MemorizationSelection } from '../components/MemorizationSelection';
import { Country, countryFlag, TUNISIA } from '../utils/countries';
import { validBirthDate, phoneForCountry } from '../utils/profile';
import { Interval, intersects, toAyahRanges } from '../utils/coverageSelection';

function describeError(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : 'تعذر الاتصال بالخادم. يرجى المحاولة مرة أخرى.';
}
const FIELD = 'mb-0';
// Use native single-line font metrics for both phone controls.
const phoneNumberTextStyle = {
  fontFamily: nativeInputTextStyle.fontFamily,
  fontSize: nativeInputTextStyle.fontSize,
  includeFontPadding: nativeInputTextStyle.includeFontPadding,
  writingDirection: 'ltr',
} as const;

function Choice({
  title,
  subtitle,
  icon,
  onPress,
  testID,
}: {
  title: string;
  subtitle: string;
  icon: IconName;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${title}، ${subtitle}`}
      onPress={onPress}
      className={`${rowStart} gap-3 items-center rounded-lg bg-surface dark:bg-surface-dark border border-line dark:border-line-dark px-4 py-4 min-h-[92px] active:opacity-80`}
    >
      <View className="bg-primary-subtle dark:bg-primary-subtle-dark rounded-full w-12 h-12 items-center justify-center">
        <Icon name={icon} tone="brand" size={25} />
      </View>
      <View className="flex-1 gap-1">
        <Text
          className={`${typography.headingMd} text-right text-fg dark:text-fg-dark`}
          style={arabicText}
        >
          {title}
        </Text>
        <Text
          className={`${typography.bodySm} text-right text-fg-secondary dark:text-fg-secondary-dark`}
          style={arabicText}
        >
          {subtitle}
        </Text>
      </View>
      <Icon name="chevron-left" tone="brand" size={22} />
    </Pressable>
  );
}

function Field({
  label,
  value,
  placeholder,
  onChange,
  maxLength = 80,
  testID,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  maxLength?: number;
  testID: string;
}) {
  return (
    <FormField label={label} className={FIELD}>
      <TextInputField
        accessibilityLabel={label}
        textAlign={arabicText.textAlign}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        maxLength={maxLength}
        testID={testID}
      />
    </FormField>
  );
}

export function OnboardingScreen({ onRecorded }: { onRecorded: () => void }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const colors = useThemeColors();
  const [step, setStep] = useState(1);
  const [existing, setExisting] = useState<boolean | null>(null);
  const [phoneCountry, setPhoneCountry] = useState<Country>(TUNISIA);
  const [phoneText, setPhoneText] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | null>(null);
  const [birth, setBirth] = useState('');
  const [occupation, setOccupation] = useState('');
  const [country, setCountry] = useState<Country>(TUNISIA);
  const [city, setCity] = useState('');
  const [oldCoverage, setOldCoverage] = useState<Interval[]>([]);
  const [programCoverage, setProgramCoverage] = useState<Interval[]>([]);
  const [hintSeen, setHintSeen] = useState(false);
  const [picker, setPicker] = useState<'phone' | 'country' | 'birth' | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [claimed, setClaimed] = useState(false);
  const [direction, setDirection] = useState<'forward' | 'reverse' | null>(
    null,
  );
  const total = existing === false ? 6 : 7;
  const canonicalPhone = phoneForCountry(phoneText, phoneCountry.code);
  const surahs = useQuery({
    queryKey: ['quran', 'surahs'],
    queryFn: listSurahs,
    enabled: step >= 5,
    staleTime: Infinity,
  });
  const hizbs = useQuery({
    queryKey: ['quran', 'hizb-boundaries'],
    queryFn: listHizbBoundaries,
    enabled: step >= 5,
    staleTime: Infinity,
  });
  const preview = useQuery({
    queryKey: [
      'onboarding',
      'memorization-preview',
      oldCoverage,
      programCoverage,
      existing,
    ],
    queryFn: () =>
      previewMemorization(
        toAyahRanges(oldCoverage, surahs.data!),
        existing ? toAyahRanges(programCoverage, surahs.data!) : [],
      ),
    enabled: step === total && Boolean(surahs.data),
    staleTime: Infinity,
  });
  const back = () => {
    if (!inFlight.current && step > 1) {
      setError(null);
      setClaimed(false);
      setStep(step - 1);
    }
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (useNativeSheetState.getState().sheet) return false;
      if (step > 1) {
        back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  });
  const next = () => {
    setError(null);
    setClaimed(false);
    setStep(step + 1);
  };
  const selectPath = (value: boolean) => {
    setExisting(value);
    if (!value) setProgramCoverage([]);
    next();
  };
  const checkPhone = async () => {
    if (!canonicalPhone || inFlight.current) return;
    if (!existing) {
      next();
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setClaimed(false);
    try {
      await checkOnboardingPhone(canonicalPhone);
      next();
    } catch (e) {
      setError(describeError(e));
      setClaimed(
        e instanceof ApiError && e.errorCode === 'PHONE_ALREADY_CLAIMED',
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const finish = async () => {
    if (
      inFlight.current ||
      existing === null ||
      !canonicalPhone ||
      !gender ||
      !direction ||
      !validBirthDate(birth) ||
      !surahs.data
    )
      return;
    if (
      existing &&
      programCoverage.some((range) =>
        oldCoverage.some((old) => intersects(old, range)),
      )
    ) {
      setError('يتداخل المقطع مع المحفوظ القديم. يرجى اختيار مقطع آخر.');
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const caller = useAuthStore.getState().userId;
    const routeResult = (role: 'Student' | 'User') => {
      const session = useAuthStore.getState();
      if (!caller || session.userId !== caller || !session.accessToken) return;
      if (role === 'Student') {
        session.setSession(session.accessToken, 'Student', caller);
        void queryClient.invalidateQueries();
        router.replace(homeRouteForRole('Student'));
      } else {
        onRecorded();
      }
    };
    try {
      const result = await completeOnboarding({
        existing_student: existing,
        memorization_direction: direction,
        phone_number: canonicalPhone,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        gender,
        birth_date: birth,
        occupation: occupation.trim(),
        country_code: country.code,
        city: city.trim(),
        old_coverage: toAyahRanges(oldCoverage, surahs.data),
        program_coverage: existing
          ? toAyahRanges(programCoverage, surahs.data)
          : [],
      });
      routeResult(result.role);
    } catch (e) {
      if (
        e instanceof ApiError &&
        ['PHONE_ALREADY_CLAIMED', 'ROSTER_MISMATCH'].includes(e.errorCode)
      ) {
        setClaimed(e.errorCode === 'PHONE_ALREADY_CLAIMED');
        setStep(2);
        setError(describeError(e));
      } else if (
        e instanceof ApiError &&
        (e.errorCode === 'ONBOARDING_COMPLETED' || e.statusCode === 403)
      ) {
        try {
          const me = await getMe();
          if (me.role === 'Student') routeResult('Student');
          else if (me.role === 'User' && e.errorCode === 'ONBOARDING_COMPLETED')
            routeResult('User');
          else setError(describeError(e));
        } catch {
          setError(describeError(e));
        }
      } else setError(describeError(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  return (
    <OnboardingLayout
      progress={step / total}
      scrollable={!(step >= 5 && step < total)}
      onBack={step > 1 && !busy ? back : undefined}
    >
      {step === 1 && (
        <View className="gap-5" testID="onboarding-path">
          <View className={`${rowStart} items-center gap-3 mb-2`}>
            <Image
              source={require('../../../../assets/images/mark.png')}
              style={{ width: 48, height: 48, borderRadius: 12 }}
              contentFit="contain"
              accessible={false}
            />
            <Text
              accessibilityRole="header"
              className={`${typography.headingXl} text-identity dark:text-identity-dark flex-1 text-right`}
              style={{ ...arabicText, lineHeight: 44 }}
            >
              هل تتابع الحفظ حاليًا ضمن برنامج ارتق؟
            </Text>
          </View>
          <Choice
            title="أنا ضمن إحدى حلقات ارتق"
            subtitle="ربط حسابي بحلقتي الحالية"
            icon="users"
            onPress={() => selectPath(true)}
            testID="existing-student"
          />
          <Choice
            title="أرغب في الانضمام إلى ارتق"
            subtitle="التسجيل للانضمام إلى البرنامج"
            icon="user-plus"
            onPress={() => selectPath(false)}
            testID="new-registration"
          />
          <AccountPrivacyLinks />
        </View>
      )}
      {step === 2 && (
        <View className="gap-5" testID="onboarding-phone">
          <StepTitle
            title="رقم الهاتف"
            icon="phone"
            subtitle={
              existing
                ? 'أدخل رقم الهاتف المسجّل لدى البرنامج لربط حسابك بحلقتك.'
                : 'أدخل رقم الهاتف حتى تتمكن الإدارة من التواصل معك.'
            }
          />
          <View style={{ direction: 'ltr', flexDirection: 'row', gap: 10 }}>
            <View style={{ width: 132, direction: 'rtl' }}>
              <FormField label="رمز البلد" className={FIELD}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`رمز البلد ${phoneCountry.name} +${phoneCountry.dial}`}
                  onPress={() => setPicker('phone')}
                  className="h-[52px] border border-line dark:border-line-dark bg-surface dark:bg-surface-dark rounded-md px-2 flex-row items-center gap-2 justify-between"
                  style={{ direction: 'ltr' }}
                >
                  <Icon name="chevron-down" tone="secondary" size={16} />
                  <Text className="text-xl">
                    {countryFlag(phoneCountry.code)}
                  </Text>
                  <Text
                    className="text-fg dark:text-fg-dark"
                    style={phoneNumberTextStyle}
                  >
                    +{phoneCountry.dial}
                  </Text>
                </Pressable>
              </FormField>
            </View>
            <View style={{ flex: 1, direction: 'rtl' }}>
              <FormField label="رقم هاتف" className={FIELD}>
                <TextInput
                  value={phoneText}
                  onChangeText={(v) => {
                    setPhoneText(v);
                    setError(null);
                    setClaimed(false);
                  }}
                  placeholder={
                    phoneCountry.code === 'TN' ? '20 000 000' : 'رقم الهاتف'
                  }
                  placeholderTextColor={colors.textTertiary}
                  keyboardType="phone-pad"
                  autoComplete="tel-national"
                  maxLength={24}
                  className={getInputClassName({ nativeTextMetrics: true })}
                  style={{
                    ...nativeInputTextStyle,
                    textAlign: 'left',
                    writingDirection: 'ltr',
                  }}
                  accessibilityLabel="رقم هاتف"
                  testID="phone-number"
                />
              </FormField>
            </View>
          </View>
          {error && <Banner message={error} tone="error" icon="alert" />}
          <Button
            label="متابعة"
            disabled={!canonicalPhone || claimed}
            loading={busy}
            onPress={() => void checkPhone()}
            testID="phone-next"
          />
          {claimed && (
            <Button
              label="تسجيل الخروج"
              variant="ghost"
              onPress={() => void logoutUser().catch(() => {})}
            />
          )}
        </View>
      )}
      {step === 3 && (
        <View className="gap-5" testID="onboarding-identity">
          <StepTitle title="المعلومات الشخصية" icon="user" />
          <Field
            label="الاسم الشخصي"
            value={firstName}
            onChange={setFirstName}
            placeholder="أدخل اسمك الشخصي"
            testID="first-name"
          />
          <Field
            label="اللقب"
            value={lastName}
            onChange={setLastName}
            placeholder="أدخل لقبك"
            testID="last-name"
          />
          <FormField label="الجنس" className={FIELD}>
            <View className={`${rowStart} gap-2`}>
              {(['Male', 'Female'] as const).map((value) => (
                <Pressable
                  key={value}
                  testID={`gender-${value}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: gender === value }}
                  onPress={() => setGender(value)}
                  className={`flex-1 min-h-[52px] rounded-md border items-center justify-center ${gender === value ? 'border-line-brand dark:border-line-brand-dark bg-primary-subtle dark:bg-primary-subtle-dark' : 'border-line dark:border-line-dark bg-surface dark:bg-surface-dark'}`}
                >
                  <Text
                    className={`${typography.headingSm} ${gender === value ? 'text-brand dark:text-brand-dark' : 'text-fg dark:text-fg-dark'}`}
                  >
                    {value === 'Male' ? 'ذكر' : 'أنثى'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </FormField>
          <FormField label="تاريخ الميلاد" className={FIELD}>
            <Pressable
              testID="birth-date"
              accessibilityRole="button"
              accessibilityLabel={`تاريخ الميلاد ${birth || 'اختر التاريخ'}`}
              onPress={() => setPicker('birth')}
              className={`${rowStart} min-h-[52px] px-4 items-center justify-between rounded-md border border-line dark:border-line-dark bg-surface dark:bg-surface-dark`}
            >
              <Text
                className={`${typography.bodyLg} ${birth ? 'text-fg dark:text-fg-dark' : 'text-fg-tertiary dark:text-fg-tertiary-dark'}`}
              >
                {birth
                  ? birth.split('-').reverse().join(' / ')
                  : 'يوم / شهر / سنة'}
              </Text>
              <Icon name="calendar" tone="brand" />
            </Pressable>
          </FormField>
          <Button
            label="متابعة"
            disabled={
              !firstName.trim() ||
              !lastName.trim() ||
              !gender ||
              !validBirthDate(birth)
            }
            onPress={next}
            testID="identity-next"
          />
        </View>
      )}
      {step === 4 && (
        <View className="gap-5" testID="onboarding-location">
          <StepTitle title="المهنة ومكان الإقامة" icon="map-pin" />
          <Field
            label="المهنة"
            value={occupation}
            onChange={setOccupation}
            placeholder="أدخل مهنتك"
            maxLength={160}
            testID="occupation"
          />
          <FormField label="الدولة" className={FIELD}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`الدولة ${country.name}`}
              testID="country"
              onPress={() => setPicker('country')}
              className={`${rowStart} h-[52px] items-center gap-3 px-4 bg-surface dark:bg-surface-dark rounded-md border border-line dark:border-line-dark`}
            >
              <Text className="text-xl">{countryFlag(country.code)}</Text>
              <Text
                className={`${typography.bodyLg} flex-1 text-right text-fg dark:text-fg-dark`}
                style={arabicText}
              >
                {country.name}
              </Text>
              <Icon name="chevron-down" tone="secondary" size={20} />
            </Pressable>
          </FormField>
          <Field
            label="المدينة"
            value={city}
            onChange={setCity}
            placeholder="أدخل مدينتك"
            maxLength={160}
            testID="city"
          />
          <Button
            label="متابعة"
            disabled={!occupation.trim() || !city.trim()}
            onPress={next}
            testID="location-next"
          />
        </View>
      )}
      {step >= 5 &&
        step < total &&
        (surahs.isPending || hizbs.isPending ? (
          <SkeletonLoader variant="card" />
        ) : surahs.isError ||
          hizbs.isError ||
          surahs.data?.length !== 114 ||
          hizbs.data?.length !== 60 ? (
          <Banner
            message="تعذر تحميل بيانات القرآن. يرجى المحاولة مرة أخرى."
            onRetry={() => {
              void surahs.refetch();
              void hizbs.refetch();
            }}
          />
        ) : (
          <MemorizationSelection
            key={step}
            program={step === 6}
            value={step === 6 ? programCoverage : oldCoverage}
            excludedCoverage={step === 6 ? oldCoverage : programCoverage}
            onChange={step === 6 ? setProgramCoverage : setOldCoverage}
            surahs={surahs.data!}
            hizbs={hizbs.data!}
            showHint={step === 5 && !hintSeen}
            onDismissHint={() => setHintSeen(true)}
            final={false}
            loading={busy}
            error={error ?? undefined}
            onNext={() => {
              setDirection(null);
              next();
            }}
          />
        ))}
      {step === total && (
        <View className="gap-5" testID="onboarding-direction">
          <StepTitle
            title="اتجاه الحفظ"
            icon="book"
            subtitle="اختر الترتيب الذي تتّبعه في حفظ القرآن."
          />
          {preview.isPending ? (
            <SkeletonLoader variant="card" />
          ) : preview.isError || !preview.data ? (
            <Banner
              message="تعذر تحميل ورد الحفظ القادم"
              tone="error"
              onRetry={() => void preview.refetch()}
            />
          ) : (
            (['forward', 'reverse'] as const).map((value) => {
              const range = preview.data![value];
              const name = surahs.data?.find(
                (s) => s.number === range?.from.surah,
              )?.name_ar;
              const selected = direction === value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => setDirection(value)}
                  testID={`direction-${value}`}
                  className={`rounded-lg border p-4 gap-3 ${selected ? 'bg-primary-subtle dark:bg-primary-subtle-dark border-line-brand' : 'bg-surface dark:bg-surface-dark border-line dark:border-line-dark'}`}
                >
                  <View
                    className={`${rowStart} items-center justify-between gap-2`}
                  >
                    <Text
                      className={`${typography.headingMd} text-fg dark:text-fg-dark`}
                      style={arabicText}
                    >
                      {value === 'forward'
                        ? 'من البقرة إلى الناس'
                        : 'من الناس إلى البقرة'}
                    </Text>
                    <View
                      className={`w-6 h-6 rounded-full border-2 items-center justify-center ${selected ? 'border-line-brand' : 'border-line-strong'}`}
                    >
                      {selected && (
                        <View className="w-3 h-3 rounded-full bg-primary" />
                      )}
                    </View>
                  </View>
                  <View className="h-px bg-line dark:bg-line-dark" />
                  <Text
                    className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
                    style={arabicText}
                  >
                    ورد الحفظ القادم
                  </Text>
                  {range ? (
                    <>
                      <Text
                        className={`${typography.headingLg} text-brand dark:text-brand-dark`}
                        style={arabicText}
                      >
                        سورة {name}
                      </Text>
                      <Text
                        className={`${typography.bodyMd} text-fg-secondary dark:text-fg-secondary-dark`}
                        style={arabicText}
                      >
                        من الآية {range.from.ayah} إلى الآية {range.to.ayah}
                      </Text>
                    </>
                  ) : (
                    <Text
                      className={`${typography.bodyMd} text-fg-secondary dark:text-fg-secondary-dark`}
                      style={arabicText}
                    >
                      أتممت حفظ القرآن
                    </Text>
                  )}
                </Pressable>
              );
            })
          )}
          {error && <Banner message={error} tone="error" />}
          <Button
            label="متابعة"
            loading={busy}
            disabled={!direction || !preview.data}
            onPress={() => void finish()}
            testID="direction-next"
          />
        </View>
      )}
      {picker === 'birth' && (
        <BirthDatePicker
          value={birth}
          onClose={() => setPicker(null)}
          onConfirm={(date) => {
            setBirth(date);
            setPicker(null);
          }}
        />
      )}
      {(picker === 'country' || picker === 'phone') && (
        <CountryPicker
          visible
          dialing={picker === 'phone'}
          value={picker === 'phone' ? phoneCountry : country}
          onClose={() => setPicker(null)}
          onSelect={(selected) => {
            if (picker === 'phone') {
              setPhoneCountry(selected);
              setError(null);
              setClaimed(false);
            } else setCountry(selected);
            setPicker(null);
          }}
        />
      )}
    </OnboardingLayout>
  );
}
