import { Redirect, Stack, usePathname } from 'expo-router';

import { Colors } from '@/constants/theme';
import { LibraryProvider } from '@/lib/library-store';
import { useSession } from '@/lib/session';

/**
 * Teachers use the learning side too, except the screens that only make sense for a student: the
 * student Home and profile (teachers have their dashboard and account) and being a student in a class.
 */
const STUDENTS_ONLY = /^\/(home|profile|my-classes|class-work|join-class)(\/|$)/;

export default function StudentLayout() {
  const { user } = useSession();
  const path = usePathname();
  if (user?.role === 'teacher' && STUDENTS_ONLY.test(path))
    return <Redirect href={path.startsWith('/profile') ? '/account' : '/dashboard'} />;
  return (
    <LibraryProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: Colors.background },
        }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="create"
          options={{
            presentation: 'transparentModal',
            animation: 'fade',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen name="search/index" options={{ animation: 'fade' }} />
        <Stack.Screen name="tutor/save-note" options={{ presentation: 'modal' }} />
        <Stack.Screen name="tutor/limit" options={{ presentation: 'modal' }} />
      </Stack>
    </LibraryProvider>
  );
}
