import { Linking } from 'react-native';
import { Pressable, Text, View } from 'react-native-css/components';

import { APP_CONFIG } from '@/config/app';
import { useTheme } from '@/hooks/use-theme';
import { LIGHT_COLORS } from '@/theme';

// Read/copy link only — §4.7: no editing/generation on mobile.
// ponytail: degrade to a link — full reader is C7/C8.
export function ResumeLauncher({ jobId }: { jobId: string }) {
  const { colors = LIGHT_COLORS } = useTheme() ?? {};
  const href = `${APP_CONFIG.links.resumes}?job=${jobId}`;
  return (
    <View className="gap-2">
      <Text style={{ color: colors.foreground }} className="font-sans-medium text-sm text-foreground">Résumé</Text>
      <Text style={{ color: colors.mutedForeground }} className="text-sm text-muted-foreground">
        Generate a résumé tailored to this job.
      </Text>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Generate résumé on the web"
        onPress={() => void Linking.openURL(href)}
        className="flex-row items-center gap-1">
        <Text style={{ color: colors.primary }} className="text-sm font-sans-medium text-primary">
          Generate tailored résumé →
        </Text>
      </Pressable>
    </View>
  );
}
