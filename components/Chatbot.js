import React, { useEffect, useRef, useState } from "react";
import {
  Pressable,
  View,
  StyleSheet,
  Animated,
  Text,
  Platform,
  Image,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";

// Session flag survives navigation but resets on app relaunch
let __AegisGreetingShownSession = false;

export default function Chatbot({
  onPress,
  size = 56,
  iconSize = 26,
  bottomOffset = 48,
  rightOffset = 18,
  backgroundColor = "#FFFFFF",
  iconColor = "#D96A22",
  badgeCount,
  accessibilityLabel = "Open chatbot",
  SvgIcon,
  iconSource,
  showPulse = true,
  outerRingColor = "rgba(8,57,59,0.35)",
  outerRingWidth = 4,
  innerRingColor = "rgba(255,255,255,0.9)",
  innerRingWidth = 2,

  // Greeting controls
  greetOnMount = false,
  greetDurationMs = 7000, //
  greetTitle = "Aegis",
  greetMessage = "Hey! I’m Aegis, your disaster-preparedness assistant. I’m here to help you stay ready and safe. Tap to chat.",
  persistGreetingAcrossLaunches = false,
  persistKey = "aegis_greeted_v1",

  greetAlignNudgeY = 2,
}) {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();

  // Fonts for better readability
  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  // Animations
  const pulse = useRef(new Animated.Value(0)).current; // ring pulse
  const glow = useRef(new Animated.Value(0)).current; // subtle glow
  const pressAnim = useRef(new Animated.Value(0)).current; // press lift

  // Greeting state
  const [showGreeting, setShowGreeting] = useState(false);
  const greetOpacity = useRef(new Animated.Value(0)).current;
  const greetTranslate = useRef(new Animated.Value(8)).current;
  const greetTimerRef = useRef(null);
  const [bubbleH, setBubbleH] = useState(0);

  // --- Animations
  useEffect(() => {
    if (!showPulse) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1200,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1200,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, showPulse]);

  useEffect(() => {
    const loopGlow = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 1600,
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 1600,
          useNativeDriver: true,
        }),
      ])
    );
    loopGlow.start();
    return () => loopGlow.stop();
  }, [glow]);

  // One-time greeting
  useEffect(() => {
    let cancelled = false;
    async function maybeShowGreeting() {
      if (!greetOnMount || __AegisGreetingShownSession) return;

      if (persistGreetingAcrossLaunches) {
        try {
          const AsyncStorage =
            require("@react-native-async-storage/async-storage").default;
          const flag = await AsyncStorage.getItem(persistKey);
          if (flag === "1") return;
          await AsyncStorage.setItem(persistKey, "1");
        } catch {}
      }

      __AegisGreetingShownSession = true;
      setShowGreeting(true);
      Animated.parallel([
        Animated.timing(greetOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(greetTranslate, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();

      greetTimerRef.current = setTimeout(() => {
        if (cancelled) return;
        Animated.parallel([
          Animated.timing(greetOpacity, {
            toValue: 0,
            duration: 180,
            useNativeDriver: true,
          }),
          Animated.timing(greetTranslate, {
            toValue: 8,
            duration: 180,
            useNativeDriver: true,
          }),
        ]).start(() => setShowGreeting(false));
      }, greetDurationMs);
    }
    maybeShowGreeting();
    return () => {
      if (greetTimerRef.current) clearTimeout(greetTimerRef.current);
      cancelled = true;
    };
  }, [
    greetOnMount,
    greetDurationMs,
    persistGreetingAcrossLaunches,
    persistKey,
    greetOpacity,
    greetTranslate,
  ]);

  // Ring pulse
  const scale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.08],
  });
  const ringOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.08, 0.16],
  }); // softer

  // Breathing glow (softer)
  const glowOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.05, 0.12],
  });
  const glowScale = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.05],
  });

  // Press lift (subtle)
  const liftScale = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.02],
  });
  const liftY = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -1],
  });

  const onPressIn = () =>
    Animated.timing(pressAnim, {
      toValue: 1,
      duration: 90,
      useNativeDriver: true,
    }).start();
  const onPressOut = () =>
    Animated.timing(pressAnim, {
      toValue: 0,
      duration: 110,
      useNativeDriver: true,
    }).start();

  const openAndDismiss = () => {
    if (greetTimerRef.current) clearTimeout(greetTimerRef.current);
    setShowGreeting(false);
    onPress && onPress();
  };

  // Bubble sizing/position
  const bubbleMaxWidth = Math.min(
    Math.max(320, winW - (rightOffset + size + 40)),
    460
  );
  const bubbleBottom = size / 2 - bubbleH / 2 + greetAlignNudgeY; // allow negative for perfect alignment

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.container,
        {
          bottom: insets.bottom + bottomOffset,
          right: rightOffset,
          width: size,
          height: size,
        },
      ]}
      accessible={false}
    >
      {/* Backplate — lighter */}
      <View
        pointerEvents="none"
        style={[
          styles.backplate,
          {
            width: size + 24,
            height: size + 24,
            borderRadius: (size + 24) / 2,
          },
        ]}
      />

      {/* Ambient shadow — reduced */}
      <View
        pointerEvents="none"
        style={[
          styles.ambientShadow,
          {
            width: size + 30,
            height: size + 30,
            borderRadius: (size + 30) / 2,
          },
        ]}
      />

      {/* Subtle color glow */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glow,
          {
            width: size + 20,
            height: size + 20,
            borderRadius: (size + 20) / 2,
            opacity: glowOpacity,
            transform: [{ scale: glowScale }],
          },
        ]}
      />

      {/* Pulse ring */}
      {showPulse && (
        <Animated.View
          style={[
            styles.pulse,
            {
              width: size + 14,
              height: size + 14,
              borderRadius: (size + 14) / 2,
              backgroundColor:
                backgroundColor === "#FFFFFF" ? "#D96A22" : backgroundColor,
              opacity: ringOpacity,
              transform: [{ scale }],
            },
          ]}
          pointerEvents="none"
        />
      )}

      {/* Greeting bubble */}
      {showGreeting && (
        <Animated.View
          style={[
            styles.greetWrapSide,
            {
              right: size + 12,
              bottom: bubbleBottom,
              opacity: greetOpacity,
              transform: [{ translateY: greetTranslate }],
              maxWidth: bubbleMaxWidth,
            },
          ]}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${greetTitle} greeting`}
          accessibilityHint="Tap the bubble to open chat or close with the X button"
        >
          <Pressable
            onPress={openAndDismiss}
            accessibilityRole="button"
            accessibilityLabel="Open chat with Aegis"
            android_ripple={{ color: "rgba(0,0,0,0.06)" }}
            style={styles.greetCard}
            onLayout={(e) => setBubbleH(e.nativeEvent.layout.height)}
          >
            <Text
              style={[styles.greetTitle, font600]}
              accessibilityRole="header"
            >
              {greetTitle}
            </Text>
            <Text
              style={[styles.greetMsg, font500]}
              accessibilityLabel={greetMessage}
              numberOfLines={4}
              ellipsizeMode="tail"
              allowFontScaling
            >
              {greetMessage}
            </Text>

            <Pressable
              onPress={() => setShowGreeting(false)}
              accessibilityRole="button"
              accessibilityLabel="Close greeting"
              hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
              android_ripple={{ color: "rgba(0,0,0,0.06)", borderless: true }}
              style={styles.closeBtn}
            >
              <Text style={styles.closeTxt} accessible={false}>
                ×
              </Text>
            </Pressable>
          </Pressable>

          <View
            style={[
              styles.greetPointerSide,
              { top: bubbleH ? bubbleH / 2 - 6 : "50%" },
            ]}
            pointerEvents="none"
          />
        </Animated.View>
      )}

      <View
        style={[
          styles.ring,
          {
            width: size + (outerRingWidth + innerRingWidth) * 2,
            height: size + (outerRingWidth + innerRingWidth) * 2,
            borderRadius: (size + (outerRingWidth + innerRingWidth) * 2) / 2,
            shadowColor: "#000",
            shadowOpacity: 0.22,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 5 },
            elevation: 10,
          },
        ]}
        pointerEvents="none"
      >
        <View
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: (size + (outerRingWidth + innerRingWidth) * 2) / 2,
            borderWidth: outerRingWidth,
            borderColor: outerRingColor,
          }}
        />
        <View
          style={{
            position: "absolute",
            top: outerRingWidth,
            left: outerRingWidth,
            right: outerRingWidth,
            bottom: outerRingWidth,
            borderRadius: (size + innerRingWidth * 2) / 2,
            borderWidth: innerRingWidth,
            borderColor: innerRingColor,
          }}
        />
      </View>

      {/* Main FAB */}
      <Animated.View
        style={{ transform: [{ scale: liftScale }, { translateY: liftY }] }}
      >
        <Pressable
          onPress={onPress}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint="Opens the chatbot screen"
          android_ripple={{ color: "rgba(0,0,0,0.10)" }}
          hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
          style={[
            styles.fab,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor,
              borderWidth: 1.5,
              borderColor: "rgba(255,255,255,0.8)",
            },
          ]}
        >
          {SvgIcon ? (
            <SvgIcon
              width={iconSize + 6}
              height={iconSize + 6}
              fill={iconColor}
            />
          ) : iconSource ? (
            <Image
              source={iconSource}
              style={{
                width: iconSize + 6,
                height: iconSize + 6,
                tintColor: iconColor,
              }}
              resizeMode="contain"
              accessible={false}
            />
          ) : (
            <MaterialCommunityIcons
              name="message-processing-outline"
              size={iconSize}
              color={iconColor}
            />
          )}
        </Pressable>
      </Animated.View>

      {/* Badge */}
      {typeof badgeCount === "number" && badgeCount > 0 && (
        <View
          style={styles.badge}
          accessible
          accessibilityLabel={`${badgeCount} new messages`}
        >
          <Text style={styles.badgeText}>
            {badgeCount > 99 ? "99+" : String(badgeCount)}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    zIndex: 1000,
    alignItems: "center",
    justifyContent: "center",
  },

  // lighter, softer separation
  backplate: {
    position: "absolute",
    backgroundColor: "rgba(8,57,59,0.22)",
    ...Platform.select({
      android: { elevation: 12 },
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.18,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 6 },
      },
    }),
  },

  ambientShadow: {
    position: "absolute",
    backgroundColor: "transparent",
    ...Platform.select({
      android: { elevation: 16 },
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.2,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 12 },
      },
    }),
  },

  glow: {
    position: "absolute",
    backgroundColor: "rgba(217,106,34,0.20)",
    shadowColor: "#D96A22",
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },

  pulse: { position: "absolute" },
  ring: { position: "absolute" },

  fab: {
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 12,
    elevation: 14,
  },

  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Platform.OS === "ios" ? "#FF3B30" : "#B93A2F",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.85)",
  },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "700" },

  // Bubble next to FAB
  greetWrapSide: { position: "absolute", zIndex: 1100, alignItems: "flex-end" },
  greetCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 18,
    minWidth: 280,
    maxWidth: 460,
    shadowColor: "#000",
    shadowOpacity: 0.16, // softer
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
  },
  closeBtn: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  closeTxt: { fontSize: 22, lineHeight: 22, color: "#0E4B4B" },

  // Readable type
  greetTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0E4B4B",
    paddingRight: 28,
    marginBottom: 6,
  },
  greetMsg: {
    fontSize: 16,
    lineHeight: 24,
    color: "#0E4B4B",
    textAlign: "left",
    includeFontPadding: false,
  },

  greetPointerSide: {
    position: "absolute",
    width: 12,
    height: 12,
    backgroundColor: "#FFFFFF",
    transform: [{ rotate: "45deg" }],
    right: -6,
    top: "50%",
    borderRadius: 2,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
});
