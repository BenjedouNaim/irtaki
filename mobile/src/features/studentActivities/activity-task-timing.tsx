import { Text, View } from 'react-native';
import type { ActivitySession } from '@/shared/api/activities.client';
import type { IconName } from '@/shared/components/Icon';
import { arabicText } from '@/shared/theme/arabicText';
import { rowStart } from '@/shared/theme/rtl';
import { typography } from '@/shared/theme/typography';
import { TaskTitle } from './StudentActivitiesHome';
import { clockText, durationText } from './session-time';

interface ActivityTaskTimingProps {
  title: string;
  icon: IconName;
  completeLabel: string;
  task: ActivitySession | null;
  timezone: string;
}

export function ActivityTaskTiming({
  title,
  icon,
  completeLabel,
  task,
  timezone,
}: ActivityTaskTimingProps) {
  const completed = task?.completed ?? false;
  const timing = task?.timing;
  const entries = timing && [
    { label: 'وقت البدء', value: clockText(timing.started_at, timezone) },
    { label: 'وقت الانتهاء', value: clockText(timing.ended_at, timezone) },
    { label: 'المدة', value: durationText(timing.duration_seconds) },
  ];
  return (
    <View className="gap-2">
      <TaskTitle
        title={title}
        icon={icon}
        done={completed}
        completion={completeLabel}
      />
      {entries ? (
        <View className={`${rowStart} items-stretch gap-2 pb-1`}>
          {entries.map(({ label, value }) => (
            <View key={label} className="flex-1 items-center gap-1">
              <Text
                className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark text-center`}
              >
                {label}
              </Text>
              <Text
                className={`${typography.bodyMdMedium} text-fg dark:text-fg-dark text-center`}
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {value}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text
          className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
          style={arabicText}
        >
          {completed ? 'الوقت غير مسجّل' : task ? 'غير مكتمل' : 'غير مسجّل'}
        </Text>
      )}
    </View>
  );
}
