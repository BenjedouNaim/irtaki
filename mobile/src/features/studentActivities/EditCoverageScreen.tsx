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
} from '@/shared/api/activities.client';
import { listSurahs, listHizbBoundaries } from '@/shared/api/quran.client';
import { useAuthStore } from '@/shared/auth';
import { ApiError } from '@/shared/api/types';
import { typography } from '@/shared/theme/typography';
import { MemorizationSelection } from '@/features/onboarding/components/MemorizationSelection';
import { useStudentActivities } from './useStudentActivities';

export function EditCoverageScreen() {
  const { query } = useStudentActivities();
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
  const data = query.data?.coverage;
  if (data && surahs.data?.length === 114 && hizbs.data?.length === 60)
    return <Editor initial={data} surahs={surahs.data} hizbs={hizbs.data} />;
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
  initial,
  surahs,
  hizbs,
}: {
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
  const save = useMutation({
    mutationFn: correctCoverage,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['student-activities', id] });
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
        message="سيُحدّث التقدّم الآن، وتبدأ دورة مراجعة جديدة غدًا. لن يتغيّر ورد اليوم أو سجلّك السابق."
        confirmLabel="حفظ التعديلات"
        cancelLabel="رجوع"
        loading={save.isPending}
        onConfirm={() => save.mutate(draft)}
        onCancel={() => {
          if (!save.isPending) setConfirm(false);
        }}
      />
    </View>
  );
}
