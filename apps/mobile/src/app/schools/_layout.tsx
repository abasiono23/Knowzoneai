import { Stack } from 'expo-router';

import { Colors } from '@/constants/theme';

/** Schools: find your school, its programmes, and each course code's study material. */
export default function SchoolsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: Colors.background },
      }}
    />
  );
}
