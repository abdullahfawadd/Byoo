import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useByoo } from '@/lib/state';

function useFloat(distance = 4, duration = 2600) {
  const { reduced } = useByoo();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      y.value = 0;
      return;
    }
    y.value = withRepeat(
      withTiming(-distance, { duration, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(y);
  }, [distance, duration, reduced, y]);
  return useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
}

export function SharedBasketIllustration({ height = 220 }: { height?: number }) {
  const { colors, darkMode } = useByoo();
  const floatStyle = useFloat(5, 2800);
  const bg = darkMode ? '#1f2833' : '#edf1f6';
  const blob = darkMode ? '#26374b' : '#d9e5f1';
  const sun = darkMode ? '#3b3322' : '#f3e1b6';
  const basketDark = darkMode ? '#1a2f47' : '#253d59';
  const basketLight = darkMode ? '#3b5b7b' : '#355b84';

  return (
    <View style={[styles.frame, { height, backgroundColor: bg }]} accessible accessibilityLabel="Illustrated neighborhood shared grocery basket">
      <Animated.View style={[styles.canvasWrap, floatStyle]}>
        <Svg width="100%" height="100%" viewBox="0 0 340 220">
          <Defs>
            <LinearGradient id="basketGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={basketLight} />
              <Stop offset="1" stopColor={basketDark} />
            </LinearGradient>
            <LinearGradient id="sackGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#f8f2e4" />
              <Stop offset="1" stopColor="#e5dac2" />
            </LinearGradient>
          </Defs>

          {/* Organic Rondesignlab-style backdrop shapes */}
          <Path
            d="M42 162 C26 112 58 46 124 34 C194 21 268 38 296 92 C320 138 286 196 210 198 C130 200 58 206 42 162 Z"
            fill={blob}
          />
          <Circle cx="272" cy="54" r="24" fill={sun} />
          <Circle cx="68" cy="64" r="14" fill={colors.coral} opacity={0.85} />

          {/* Connecting curved neighbor arcs */}
          <Path
            d="M66 108 Q112 68 156 104"
            stroke={colors.primary}
            strokeWidth="2.5"
            strokeDasharray="5 5"
            fill="none"
            opacity={0.55}
          />
          <Path
            d="M276 104 Q232 66 188 104"
            stroke={colors.coral}
            strokeWidth="2.5"
            strokeDasharray="5 5"
            fill="none"
            opacity={0.7}
          />

          {/* Neighbor house nodes */}
          <G transform="translate(46, 98)">
            <Rect x="0" y="10" width="26" height="22" rx="7" fill={colors.surface} stroke={colors.primary} strokeWidth="2" />
            <Path d="M-2 13 L13 0 L28 13" fill="none" stroke={colors.primary} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <Circle cx="13" cy="21" r="3.5" fill={colors.coral} />
          </G>
          <G transform="translate(268, 94)">
            <Rect x="0" y="10" width="26" height="22" rx="7" fill={colors.surface} stroke={colors.primary} strokeWidth="2" />
            <Path d="M-2 13 L13 0 L28 13" fill="none" stroke={colors.primary} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <Circle cx="13" cy="21" r="3.5" fill={colors.primary} />
          </G>

          {/* Soft floor shadow */}
          <Ellipse cx="170" cy="186" rx="76" ry="11" fill={darkMode ? '#000000' : '#253d59'} opacity={darkMode ? 0.35 : 0.12} />

          {/* Pantry items nestled inside basket */}
          {/* Basmati rice sack */}
          <Rect x="122" y="64" width="52" height="64" rx="16" fill="url(#sackGrad)" stroke="#c7b89c" strokeWidth="1.5" />
          <Path d="M134 86 H162 M138 96 H158" stroke="#253d59" strokeWidth="2.5" strokeLinecap="round" opacity={0.75} />
          {/* Cooking oil bottle */}
          <Rect x="176" y="54" width="32" height="72" rx="12" fill="#f3c969" stroke="#d4a238" strokeWidth="1.5" />
          <Rect x="184" y="45" width="16" height="11" rx="4" fill="#253d59" />
          <Circle cx="192" cy="86" r="7" fill="#ffffff" opacity={0.65} />
          {/* Tea tin */}
          <Rect x="206" y="76" width="26" height="48" rx="9" fill={colors.coral} />
          <Path d="M213 94 H225" stroke="#181715" strokeWidth="2.2" strokeLinecap="round" opacity={0.6} />

          {/* Sculptural rounded woven basket */}
          <Path
            d="M98 112 C98 104 105 98 113 98 H227 C235 98 242 104 242 112 L231 164 C228 176 218 184 205 184 H135 C122 184 112 176 109 164 Z"
            fill="url(#basketGrad)"
          />
          {/* Basket rim & tactile weave lines */}
          <Rect x="94" y="96" width="152" height="18" rx="9" fill={colors.primary} />
          <Path d="M122 132 H218 M128 152 H212" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" opacity={0.28} />
          {/* Center badge on basket */}
          <Circle cx="170" cy="144" r="17" fill={colors.citrus} />
          <Path d="M163 144 L168 149 L178 139" stroke="#181715" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      </Animated.View>
    </View>
  );
}

export function EscrowShieldIllustration() {
  const { colors, darkMode } = useByoo();
  const floatStyle = useFloat(3, 2400);
  return (
    <View style={[styles.escrowWrap, { backgroundColor: darkMode ? '#1c2632' : '#253d59' }]} accessible accessibilityLabel="Simulated escrow protection illustration">
      <Animated.View style={floatStyle}>
        <Svg width="92" height="92" viewBox="0 0 92 92">
          <Circle cx="46" cy="46" r="42" fill="#ffffff" opacity={0.09} />
          <Circle cx="46" cy="46" r="32" fill="#ffffff" opacity={0.12} />
          <Path
            d="M46 16 L70 25 V46 C70 61 59 71 46 76 C33 71 22 61 22 46 V25 Z"
            fill={colors.citrus}
          />
          <Path
            d="M36 46 L43 53 L57 39"
            stroke="#181715"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

export function EmptyMarketIllustration() {
  const { colors, darkMode } = useByoo();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 8 }} accessible={false}>
      <Svg width="140" height="104" viewBox="0 0 140 104">
        <Path
          d="M24 72 C18 46 38 18 72 16 C106 14 126 38 120 66 C114 90 32 94 24 72 Z"
          fill={darkMode ? '#232f3e' : '#e9eef4'}
        />
        <Circle cx="102" cy="28" r="11" fill={colors.citrus} />
        <Rect x="42" y="42" width="56" height="36" rx="14" fill={colors.surface} stroke={colors.primary} strokeWidth="2.5" />
        <Path d="M54 42 C54 28 86 28 86 42" fill="none" stroke={colors.primary} strokeWidth="2.5" strokeLinecap="round" />
        <Circle cx="70" cy="60" r="6" fill={colors.coral} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    borderRadius: 28,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvasWrap: {
    width: '100%',
    height: '100%',
  },
  escrowWrap: {
    width: 96,
    height: 96,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
