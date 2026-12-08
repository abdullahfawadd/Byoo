import React, { useEffect, useState } from 'react';
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useByoo } from '@/lib/state';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function ScalePress({
  children,
  style,
  scaleTo = 0.97,
  onPressIn,
  onPressOut,
  ...props
}: PressableProps & { style?: StyleProp<ViewStyle>; scaleTo?: number }) {
  const { reduced } = useByoo();
  const [pressed, setPressed] = useState(false);
  const scale = useSharedValue(1);

  useEffect(() => {
    const target = pressed && !reduced ? scaleTo : 1;
    scale.value = reduced ? target : withSpring(target, { damping: 18, stiffness: 300 });
    return () => cancelAnimation(scale);
  }, [pressed, reduced, scale, scaleTo]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      {...props}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      style={[animatedStyle, style]}
    >
      {children}
    </AnimatedPressable>
  );
}

export function Reveal({ children, identity }: React.PropsWithChildren<{ identity: string }>) {
  const { reduced } = useByoo();
  const value = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    value.value = reduced ? 1 : 0;
    if (!reduced) value.value = withTiming(1, { duration: 260 });
    return () => cancelAnimation(value);
  }, [identity, reduced, value]);

  const style = useAnimatedStyle(() => ({
    opacity: value.value,
    transform: [{ translateY: interpolate(value.value, [0, 1], [12, 0]) }],
  }));

  return <Animated.View style={[{ gap: 14 }, style]}>{children}</Animated.View>;
}

export function ProgressBar({ fraction }: { fraction: number }) {
  const { reduced, colors } = useByoo();
  const value = useSharedValue(Math.min(1, Math.max(0, fraction)));

  useEffect(() => {
    const progress = Math.min(1, Math.max(0, fraction));
    value.value = reduced ? progress : withSpring(progress, { damping: 20, stiffness: 160 });
    return () => cancelAnimation(value);
  }, [fraction, reduced, value]);

  const style = useAnimatedStyle(() => ({ width: `${value.value * 100}%` as const }));

  return (
    <View style={{ backgroundColor: colors.elevated, height: 8, borderRadius: 999, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 8, borderRadius: 999, backgroundColor: colors.primary }, style]} />
    </View>
  );
}
