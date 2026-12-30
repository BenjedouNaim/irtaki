import { DirectionChoices } from '@/features/onboarding/components/DirectionChoices';
import { toAyahRanges } from '@/features/onboarding/utils/coverageSelection';
import { previewMemorization } from '@/shared/api/onboarding.client';
import React, { useState } from 'react';
import { View, Text, BackHandler, ScrollView } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  TopBar,
  Button,
  Banner,
  ConfirmationDialog,
  SkeletonLoader,
} from '@/shared/components';
import {
  correctCoverage,
  correctSupervisedCoverage,
  getSupervisedCoverage,
  type SupervisedCoverage,
  type EditableCoverage,
  type StudentActivities,
} from '@/shared/api/activities.client';
import { listSurahs, listHizbBoundaries } from '@/shared/api/quran.client';
import { useAuthStore } from '@/shared/auth';
import { ApiError } from '@/shared/api/types';
import { typography } from '@/shared/theme/typography';
import { MemorizationSelection } from '@/features/onboarding/components/MemorizationSelection';
import { useSessionDraft } from './session-draft';
import { studentHistoryKey } from './use-student-history';
import { deadline } from './activity-deadline';
import { useStudentActivities } from './useStudentActivities';

export function EditCoverageScreen() {
  const { query, date, now } = useStudentActivities();
  return <CoverageForm query={query} date={date} now={now} />;
}

export function SupervisorCoverageScreen({
  membershipId,
  date,
}: {
  membershipId: string;
  date: string;
}) {
  const id = useAuthStore((s) => s.userId);
  const query = useQuery({
    queryKey: ['supervised-coverage', id, membershipId, date],
    queryFn: () => getSupervisedCoverage(membershipId, date),
    staleTime: 0,
  });
  return (
    <CoverageForm
      query={query}
      date={date}
      now={Date.now()}
      membershipId={membershipId}
    />
  );
}

type CoverageDay = StudentActivities | SupervisedCoverage;
function CoverageForm({
  query,
  date,
  now,
  membershipId,
}: {
  query: {
    data?: CoverageDay;
    isPending: boolean;
    isError: boolean;
    refetch: () => Promise<unknown>;
  };
  date: string;
  now: number;
  membershipId?: string;
}) {
  const surahs = useQuery({
    queryKey: ['quran', 'surahs'],
    queryFn: listSurahs,
    staleTime: Infinity,
  });
  const hizbs = useQuery({
    queryKey: ['quran', 'hizb-boundaries'],
    queryFn: listHizbBoundaries,
    staleTime: Infinity,
  });
  if (query.data && now >= deadline(query.data.date, query.data.timezone)) {
    return (
      <View className="flex-1 bg-canvas dark:bg-canvas-dark">
        <TopBar title="تعديل المحفوظ" />
        <Banner tone="error" message="انتهى وقت هذا الورد. أعد فتح التعديل." />
      </View>
    );
  }
  const data = query.data?.coverage;
  if (
    !query.isError &&
    query.data &&
    data &&
    surahs.data?.length === 114 &&
    hizbs.data?.length === 60
  )
    return (
      <Editor
        key={membershipId + ':' + query.data.date}
        membershipId={membershipId}
        requestedDay={date}
        today={query.data}
        initial={data}
        surahs={surahs.data}
        hizbs={hizbs.data}
      />
    );
  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <TopBar title="تعديل المحفوظ" />
      {query.isPending || surahs.isPending || hizbs.isPending ? (
        <SkeletonLoader variant="card" />
      ) : (
        <Banner
          tone="error"
          message="تعذّر تحميل المحفوظ"
          onRetry={() => {
            void query.refetch();
            void surahs.refetch();
            void hizbs.refetch();
          }}
        />
      )}
    </View>
  );
}

function Editor({
  membershipId,
  requestedDay,
  today,
  initial,
  surahs,
  hizbs,
}: {
  requestedDay: string;
  today: CoverageDay;
  membershipId?: string;
  initial: EditableCoverage;
  surahs: Awaited<ReturnType<typeof listSurahs>>;
  hizbs: Awaited<ReturnType<typeof listHizbBoundaries>>;
}) {
  const [original] = useState(initial);
  const [draft, setDraft] = useState(original);
  const [step, setStep] = useState(1);
  const program = step === 2;
  const steps = original.memorization_direction ? 3 : 2;
  const preview = useQuery({
    queryKey: ['memorization-preview', draft.old, draft.program],
    queryFn: () =>
      previewMemorization(
        toAyahRanges(draft.old, surahs),
        toAyahRanges(draft.program, surahs),
      ),
    enabled: step === 3,
    staleTime: Infinity,
  });
  const [confirm, setConfirm] = useState(false);
  const id = useAuthStore((s) => s.userId);
  const client = useQueryClient();
  const session = useSessionDraft((s) => s.draft);
  const memo = 'memorization' in today ? today.memorization : null;
  const hasTimer =
    !membershipId &&
    session &&
    session.userId === id &&
    session.date === today.date &&
    session.kind === 'memorization';
  const directionOnly =
    draft.old === original.old &&
    draft.program === original.program &&
    draft.memorization_direction !== original.memorization_direction;
  const message = directionOnly
    ? 'يتغيّر اتجاه الحفظ وتبدأ دورة مراجعة جديدة اليوم. يبقى المحفوظ والمهام المنجزة وسجلّ الحضور كما هي.'
    : 'يتغيّر التقدّم وورد اليوم فورًا، وتبدأ دورة المراجعة الجديدة اليوم. تبقى المهام المنجزة وسجلّ الحضور كما هي.';
  const [expired, setExpired] = useState(false);
  const save = useMutation({
    mutationFn: membershipId
      ? (change: EditableCoverage) =>
          correctSupervisedCoverage(membershipId, change)
      : correctCoverage,
    onSuccess: async () => {
      if (membershipId) {
        await Promise.all(
          [
            ['supervised-coverage', id, membershipId],
            ['teacher-student-activity', id, membershipId],
            ['teacher-group-activity', id],
          ].map((queryKey) => client.invalidateQueries({ queryKey })),
        );
        if (router.canGoBack()) router.back();
        return;
      }
      const key = ['student-activities', id, requestedDay];
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: studentHistoryKey(id) }),
      ]);
      const refreshed = client.getQueryData<StudentActivities>(key);
      const store = useSessionDraft.getState();
      if (
        hasTimer &&
        store.draft === session &&
        refreshed &&
        (JSON.stringify(memo?.from) !==
          JSON.stringify(refreshed.memorization?.from) ||
          JSON.stringify(memo?.to) !==
            JSON.stringify(refreshed.memorization?.to))
      )
        store.clear();
      if (router.canGoBack()) router.back();
    },
    onError: () => setConfirm(false),
  });
  useFocusEffect(
    React.useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (save.isPending) return true;
        if (step > 1) {
          setStep(step - 1);
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [step, save.isPending]),
  );
  const error = expired
    ? 'انتهى وقت هذا الورد. أعد فتح التعديل.'
    : save.error instanceof ApiError
      ? save.error.message
      : save.isError
        ? 'تعذّر حفظ التعديلات. حاول مجددًا.'
        : undefined;
  function next() {
    if (step < steps) setStep(step + 1);
    else if (JSON.stringify(draft) === JSON.stringify(original)) router.back();
    else setConfirm(true);
  }
  const key = program ? 'program' : 'old';
  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <TopBar
        title={'full_name' in today ? today.full_name : 'تعديل المحفوظ'}
        onBack={() => {
          if (!save.isPending) {
            if (step > 1) setStep(step - 1);
            else router.back();
          }
        }}
      />
      <View className="flex-1 px-4">
        <Text
          className={`${typography.bodySm} text-brand dark:text-brand-dark text-right`}
        >
          {`الخطوة ${step} من ${steps}`}
        </Text>
        {step === 3 ? (
          <ScrollView contentContainerClassName="gap-5 py-4">
            <DirectionChoices
              direction={draft.memorization_direction ?? null}
              preview={preview}
              surahs={surahs}
              setDirection={(memorization_direction) => {
                save.reset();
                setDraft({ ...draft, memorization_direction });
              }}
            />
            {error && <Banner tone="error" message={error} />}
            <Button
              label="حفظ التعديلات"
              disabled={!preview.data}
              loading={save.isPending}
              onPress={next}
              testID="direction-next"
            />
          </ScrollView>
        ) : (
          <MemorizationSelection
            key={key}
            program={program}
            value={draft[key]}
            excludedCoverage={program ? draft.old : draft.program}
            onChange={(value) => {
              save.reset();
              setDraft({ ...draft, [key]: value });
            }}
            surahs={surahs}
            hizbs={hizbs}
            showHint={false}
            onDismissHint={() => {}}
            final={false}
            nextLabel={step === steps ? 'حفظ التعديلات' : 'متابعة'}
            loading={save.isPending}
            error={error}
            onNext={next}
          />
        )}
      </View>
      <ConfirmationDialog
        visible={confirm}
        weight="standard"
        title={
          'full_name' in today
            ? `حفظ تعديلات محفوظ ${today.full_name}؟`
            : 'حفظ تعديلات المحفوظ؟'
        }
        message={
          hasTimer
            ? message + ' إذا تغيّر مقطع الحفظ، سيُصفّر المؤقّت.'
            : message
        }
        confirmLabel="حفظ التعديلات"
        cancelLabel="رجوع"
        loading={save.isPending}
        onConfirm={() => {
          if (
            membershipId &&
            Date.now() >= deadline(today.date, today.timezone)
          ) {
            setConfirm(false);
            setExpired(true);
            return;
          }
          save.mutate({ ...draft, date: today.date });
        }}
        onCancel={() => {
          if (!save.isPending) setConfirm(false);
        }}
      />
    </View>
  );
}
