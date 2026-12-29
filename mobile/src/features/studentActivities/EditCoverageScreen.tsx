import React, { useState } from 'react';
import { View, Text, BackHandler } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  TopBar,
  Banner,
  ConfirmationDialog,
  SkeletonLoader,
} from '@/shared/components';
import {
  correctCoverage,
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
        <Banner tone="error" message="أتمّ الجلسة الحالية قبل تعديل المحفوظ." />
      </View>
    );
  }
  const data = query.data?.coverage;
  if (
    query.data &&
    data &&
    surahs.data?.length === 114 &&
    hizbs.data?.length === 60
  )
    return (
      <Editor
        key={query.data.date}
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
  requestedDay,
  today,
  initial,
  surahs,
  hizbs,
}: {
  requestedDay: string;
  today: StudentActivities;
  initial: EditableCoverage;
  surahs: Awaited<ReturnType<typeof listSurahs>>;
  hizbs: Awaited<ReturnType<typeof listHizbBoundaries>>;
}) {
  const [original] = useState(initial);
  const [draft, setDraft] = useState(original);
  const [program, setProgram] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const id = useAuthStore((s) => s.userId);
  const client = useQueryClient();
  const session = useSessionDraft((s) => s.draft);
  const hasTimer =
    session &&
    session.userId === id &&
    session.date === today.date &&
    session.kind === 'memorization';
  const message =
    'يتغيّر التقدّم وورد اليوم فورًا، وتبدأ دورة المراجعة الجديدة اليوم. تبقى المهام المنجزة وسجلّ الحضور كما هي.';
  const save = useMutation({
    mutationFn: correctCoverage,
    onSuccess: async () => {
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
        (JSON.stringify(today.memorization?.from) !==
          JSON.stringify(refreshed.memorization?.from) ||
          JSON.stringify(today.memorization?.to) !==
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
        if (program) {
          setProgram(false);
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [program, save.isPending]),
  );
  const key = program ? 'program' : 'old';
  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <TopBar
        title="تعديل المحفوظ"
        onBack={() => {
          if (!save.isPending) {
            if (program) setProgram(false);
            else router.back();
          }
        }}
      />
      <View className="flex-1 px-4">
        <Text
          className={`${typography.bodySm} text-brand dark:text-brand-dark text-right`}
        >
          {program ? 'الخطوة ٢ من ٢' : 'الخطوة ١ من ٢'}
        </Text>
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
          nextLabel={program ? 'حفظ التعديلات' : 'متابعة'}
          loading={save.isPending}
          error={
            save.error instanceof ApiError
              ? save.error.message
              : save.isError
                ? 'تعذّر حفظ التعديلات. حاول مجددًا.'
                : undefined
          }
          onNext={() => {
            if (!program) setProgram(true);
            else if (JSON.stringify(draft) === JSON.stringify(original))
              router.back();
            else setConfirm(true);
          }}
        />
      </View>
      <ConfirmationDialog
        visible={confirm}
        weight="standard"
        title="حفظ تعديلات المحفوظ؟"
        message={
          hasTimer
            ? message + ' إذا تغيّر مقطع الحفظ، سيُصفّر المؤقّت.'
            : message
        }
        confirmLabel="حفظ التعديلات"
        cancelLabel="رجوع"
        loading={save.isPending}
        onConfirm={() => save.mutate({ ...draft, date: today.date })}
        onCancel={() => {
          if (!save.isPending) setConfirm(false);
        }}
      />
    </View>
  );
}
