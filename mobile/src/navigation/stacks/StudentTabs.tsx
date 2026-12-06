import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { TabBar, type TabBarItem } from '@/shared/components/TabBar';
import { TopBar } from '@/shared/components/TopBar';
import { HomeHeader } from '@/features/dashboard/components/HomeHeader';
import { StudentActivitiesHome } from '@/features/studentActivities/StudentActivitiesHome';
import { StudentProgress } from '@/features/studentActivities/StudentProgress';
import { PaymentComingSoonScreen } from '@/features/payments/screens/PaymentComingSoonScreen';
export type StudentTab = 'home' | 'progress' | 'payment';
const ITEMS: TabBarItem[] = [
  { key: 'home', label: 'الرئيسية', icon: 'home' },
  { key: 'progress', label: 'التقدّم', icon: 'chart' },
  { key: 'payment', label: 'الدفع', icon: 'wallet' },
];
export function StudentTabs({
  notificationTab,
}: { notificationTab?: string } = {}) {
  const router = useRouter();
  const [tab, setTab] = useState<StudentTab>('home');
  useEffect(() => {
    setTab(notificationTab === 'payment' ? 'payment' : 'home');
  }, [notificationTab]);
  return (
    <View
      className="flex-1 bg-canvas dark:bg-canvas-dark"
      testID="student-tabs"
    >
      {tab === 'home' ? (
        <ScrollView
          testID="student-home"
          className="flex-1"
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 12,
            paddingBottom: 24,
            gap: 18,
          }}
          contentInsetAdjustmentBehavior="automatic"
        >
          <HomeHeader
            showBrand
            onOpenProfile={() => router.push('/(app)/profile')}
          />
          <StudentActivitiesHome />
        </ScrollView>
      ) : tab === 'payment' ? (
        <PaymentComingSoonScreen />
      ) : (
        <View className="flex-1" testID="student-progress">
          <TopBar title="التقدّم" back={false} />
          <ScrollView
            className="flex-1"
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingTop: 4,
              paddingBottom: 24,
            }}
          >
            <StudentProgress />
          </ScrollView>
        </View>
      )}
      <TabBar
        items={ITEMS}
        activeKey={tab}
        onSelect={(key) => {
          if (key === 'home' || key === 'progress' || key === 'payment')
            setTab(key);
        }}
        bottomInset={0}
        testID="student-tab-bar"
      />
    </View>
  );
}
