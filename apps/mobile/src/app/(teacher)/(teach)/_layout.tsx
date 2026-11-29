import { router, Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { TabBar, type TabMeta } from '@/components/navigation/tab-bar';
import { useDesktop } from '@/lib/use-desktop';

export default function TeachTabs() {
  const { t } = useTranslation('teacher');
  // On a computer the sidebar (TeacherSidebar, in the root layout) takes the tab bar's place.
  const desktop = useDesktop();
  const TABS: TabMeta = {
    dashboard: { label: t('nav.dashboard'), icon: 'grid-outline', iconActive: 'grid' },
    classes: { label: t('nav.classes'), icon: 'people-outline', iconActive: 'people' },
    materials: { label: t('nav.materials'), icon: 'library-outline', iconActive: 'library' },
    account: { label: t('nav.account'), icon: 'person-circle-outline', iconActive: 'person-circle' },
  };
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) =>
        desktop ? null : (
          <TabBar
            {...props}
            tabs={TABS}
            center={{ icon: 'add', label: t('nav.newAssignment'), onPress: () => router.push('/assignment/new') }}
          />
        )
      }>
      <Tabs.Screen name="dashboard" />
      <Tabs.Screen name="classes" />
      <Tabs.Screen name="materials" />
      <Tabs.Screen name="account" />
    </Tabs>
  );
}
