import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useByoo } from '@/lib/state';

export function Reveal({ children, identity }: React.PropsWithChildren<{ identity: string }>) {
  const { reduced } = useByoo();
  const value = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    value.value = reduced ? 1 : 0;
    if (!reduced) value.value = withTiming(1, { duration: 220 });
    return () => cancelAnimation(value);
  }, [identity, reduced, value]);

  const style = useAnimatedStyle(() => ({
    opacity: value.value,
    transform: [{ translateY: interpolate(value.value, [0, 1], [9, 0]) }],
  }));

  return <Animated.View style={[{ gap: 12 }, style]}>{children}</Animated.View>;
}

export function ProgressBar({ fraction }: { fraction: number }) {
  const { reduced, colors } = useByoo();
  const value = useSharedValue(Math.min(1, Math.max(0, fraction)));

  useEffect(() => {
    const progress = Math.min(1, Math.max(0, fraction));
    value.value = reduced ? progress : withTiming(progress, { duration: 300 });
    return () => cancelAnimation(value);
  }, [fraction, reduced, value]);

  const style = useAnimatedStyle(() => ({ width: `${value.value * 100}%` as const }));

  return <View style={{ backgroundColor: colors.elevated, height: 6, borderRadius: 4, overflow: 'hidden' }}>
    <Animated.View style={[{ height: 6, borderRadius: 4, backgroundColor: colors.primary }, style]} />
  </View>;
}
