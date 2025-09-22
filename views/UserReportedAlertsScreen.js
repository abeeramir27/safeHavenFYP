// views/UserReportedAlertsScreen.js — MERGED UI + FUNCTIONALITY
import React, { useMemo, useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Platform,
  Animated,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import {
  deleteUserAlertDB,
  getUserReportedAlerts,
} from "../services/userAlertService";
import { useIsFocused } from "@react-navigation/native";

// Palette (keeps your UI colors)
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A22";
const RED = "#B93A2F";
const GREEN = "#2E7D32";
const MUTED = "#5B6E6E";

// Helpers
const pad = (n) => (n < 10 ? `0${n}` : `${n}`);
const toDate = (v) => (v instanceof Date ? v : new Date(v));
// Replace your fmtTimestamp (and include this helper)
const pad2 = (n) => (n < 10 ? `0${n}` : String(n));

const toJSDate = (v) => {
  if (!v) return new Date(NaN);

  // 1) Firestore Timestamp (v9 / RN Firebase)
  if (typeof v.toDate === "function") {
    // toDate() returns a JS Date
    const d = v.toDate();
    return d instanceof Date ? d : new Date(d);
  }

  // 2) Plain object with seconds/nanoseconds
  if (typeof v === "object" && typeof v.seconds === "number") {
    const ms = v.seconds * 1000 + Math.floor((v.nanoseconds || 0) / 1e6);
    return new Date(ms);
  }

  // 3) Number: epoch seconds or milliseconds
  if (typeof v === "number") {
    const ms = v > 1e12 ? v : v * 1000; // heuristic: > 10^12 => ms
    return new Date(ms);
  }

  // 4) String: ISO or numeric string
  if (typeof v === "string") {
    const asNum = Number(v);
    if (!Number.isNaN(asNum)) {
      const ms = asNum > 1e12 ? asNum : asNum * 1000;
      return new Date(ms);
    }
    return new Date(v); // ISO/date-like string
  }

  return new Date(NaN);
};

const fmtTimestamp = (value) => {
  const d = toJSDate(value);
  if (Number.isNaN(d.getTime())) return "";

  const day = pad2(d.getDate());
  const mon = pad2(d.getMonth() + 1);
  const yr = String(d.getFullYear()).slice(-2); // 2-digit year

  const h24 = d.getHours();
  const hr12 = h24 % 12 || 12;
  const mn = pad2(d.getMinutes());
  const ampm = h24 >= 12 ? "PM" : "AM";

  return `${day}-${mon}-${yr} • ${hr12}:${mn} ${ampm}`;
};

const SEVERITY_COLOR = {
  Low: "#2E7D32",
  Medium: ORANGE,
  High: RED,
  Severe: RED,
};

// Per-item pulse factory (no hooks in loops → safe)
const makePulse = () => {
  const scale = new Animated.Value(1);
  const pulse = () => {
    Animated.sequence([
      Animated.timing(scale, {
        toValue: 1.12,
        duration: 120,
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: 120,
        useNativeDriver: true,
      }),
    ]).start();
  };
  return [scale, pulse];
};

export default function UserReportedAlertsScreen({ navigation }) {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Robust fetch + unmount guard
  const isFocused = useIsFocused();
  useEffect(() => {
    if (!isFocused) return;
    let alive = true;
    (async () => {
      try {
        const data = await getUserReportedAlerts();
        if (alive) setAlerts(Array.isArray(data) ? data : []);
      } catch {
        if (alive) setAlerts([]);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [isFocused]);

  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = useMemo(
    () => (fontsLoaded ? { fontFamily: "Inter_500Medium" } : null),
    [fontsLoaded]
  );
  const font600 = useMemo(
    () => (fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null),
    [fontsLoaded]
  );

  // Stable per-id animation store (avoid hooks in .map)
  const animsById = useRef(new Map());
  const getAnims = (id) => {
    const map = animsById.current;
    if (!map.has(id)) {
      map.set(id, { up: makePulse(), down: makePulse(), chev: makePulse() });
    }
    return map.get(id);
  };

  // Voting logic (idempotent + symmetric)
  const voteUp = (id) =>
    setAlerts((prev) =>
      prev.map((a) => {
        if ((a.id ?? a._id) !== id) return a;
        let up = a.upvotes || 0;
        let down = a.downvotes || 0;
        if (a.myVote === 1) return a;
        if (a.myVote === -1) {
          down = Math.max(0, down - 1);
          up++;
          return { ...a, myVote: 1, upvotes: up, downvotes: down };
        }
        return { ...a, myVote: 1, upvotes: up + 1 };
      })
    );

  const voteDown = (id) =>
    setAlerts((prev) =>
      prev.map((a) => {
        if ((a.id ?? a._id) !== id) return a;
        let up = a.upvotes || 0;
        let down = a.downvotes || 0;
        if (a.myVote === -1) return a;
        if (a.myVote === 1) {
          up = Math.max(0, up - 1);
          down++;
          return { ...a, myVote: -1, upvotes: up, downvotes: down };
        }
        return { ...a, myVote: -1, downvotes: down + 1 };
      })
    );

  const goDetail = (alert) =>
    navigation?.navigate?.("AlertDetails", {
      alertId: alert.id ?? alert._id,
      alert,
    });

  const deleteUserAlert = async (alert) => {
    try {
      const ok = await deleteUserAlertDB(alert.id);

      if (ok) {
        setAlerts((prev) =>
          Array.isArray(prev) ? prev.filter((a) => a.id !== alert.id) : []
        );
      }
    } catch (error) {
      console.error("Error deleting alert:", error);
    }
  };

  const goBack = () => {
    if (navigation?.canGoBack?.()) navigation.goBack();
    else navigation?.navigate?.("Home");
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={[BG_TOP, BG_BOTTOM]} style={styles.gradient}>
        <ScrollView
          stickyHeaderIndices={[0]}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Header (keeps your orange gradient bar + large title) */}
          <View style={styles.headerWrapper}>
            <View style={styles.headerChrome}>
              <LinearGradient
                colors={["#E0712D", "#D45E1B"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.headerBar}
              >
                <View style={styles.headerLeft}>
                  <Pressable
                    onPress={goBack}
                    style={({ pressed }) => [
                      styles.headerBack,
                      pressed && { opacity: 0.9 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    android_ripple={{
                      color: "rgba(255,255,255,0.2)",
                      borderless: false,
                    }}
                    hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                  >
                    <MaterialIcons name="arrow-back" size={24} color={WHITE} />
                  </Pressable>
                  <Text style={[styles.headerTitle, font600]} numberOfLines={1}>
                    User Reported Alerts
                  </Text>
                </View>
              </LinearGradient>
            </View>
          </View>

          {/* Report CTA + count (UI) */}
          <View style={styles.pagePad}>
            <Pressable
              onPress={() => navigation?.navigate?.("ReportAlerts")}
              style={({ pressed }) => [
                styles.reportCtaWrapper,
                pressed && { opacity: 0.96 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Report an alert"
              android_ripple={{
                color: "rgba(255,255,255,0.25)",
                borderless: false,
              }}
              hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
            >
              <LinearGradient
                colors={["#E0712D", "#D45E1B"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.reportCtaGradient}
              >
                <View style={styles.reportCtaInner}>
                  <Ionicons name="add-circle" size={24} color={WHITE} />
                  <Text style={[styles.reportCtaText, font600]}>
                    Report an Alert
                  </Text>
                </View>
              </LinearGradient>
            </Pressable>

            <Text
              style={[styles.countText, font600]}
              accessibilityLabel={`There are ${alerts.length} reported alerts`}
            >
              {alerts.length} reported{" "}
              {alerts.length === 1 ? "alert" : "alerts"}
            </Text>
          </View>

          {/* Cards */}
          <View style={styles.pagePad}>
            {loading && (
              <Text
                style={[{ color: WHITE, opacity: 0.9, fontSize: 14 }, font500]}
              >
                Loading user reports…
              </Text>
            )}
            {!loading && alerts.length === 0 && (
              <Text
                style={[{ color: WHITE, opacity: 0.9, fontSize: 14 }, font500]}
              >
                No user-reported alerts yet.
              </Text>
            )}

            {!loading &&
              alerts.map((a, idx) => {
                const id = a.id ?? a._id ?? `a_${idx}`;
                // console.log(a);
                // const alertUid = a.user_id;
                const title = a.title ?? a.disaster ?? a.type ?? "User Report";
                const location = a.location ?? a.city ?? "Unknown location";
                const severity = a.severity ?? "Medium";
                const ups = a.upvotes || 0;
                const downs = a.downvotes || 0;
                const sevColor = SEVERITY_COLOR[severity] || ORANGE;

                const {
                  up: [upScale, pulseUp],
                  down: [downScale, pulseDown],
                  chev: [chevScale, pulseChev],
                } = getAnims(id);

                return (
                  <View key={id} style={styles.card} accessible>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text
                        style={[styles.alertTitle, font600]}
                        numberOfLines={1}
                      >
                        {title}
                      </Text>
                      <Text
                        style={[styles.severity, { color: sevColor }, font600]}
                      >
                        {severity} Severity
                      </Text>
                      <Text style={[styles.location, font500]}>{location}</Text>
                      <Text style={[styles.timestamp, font500]}>
                        {fmtTimestamp(a.createdAt)}
                      </Text>

                      <View style={styles.divider} />

                      {/* Votes (left-aligned) */}
                      <View
                        style={styles.votesRow}
                        accessibilityLabel="Voting controls"
                      >
                        <Animated.View
                          style={{ transform: [{ scale: upScale }] }}
                        >
                          <Pressable
                            onPress={() => {
                              voteUp(id);
                              pulseUp?.();
                            }}
                            style={styles.voteBtn}
                            accessibilityRole="button"
                            accessibilityLabel={`Upvote ${title}. Current upvotes ${ups}`}
                            android_ripple={{
                              color: "rgba(0,0,0,0.08)",
                              borderless: false,
                            }}
                            hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                          >
                            <Ionicons
                              name={
                                a.myVote === 1
                                  ? "thumbs-up"
                                  : "thumbs-up-outline"
                              }
                              size={22}
                              color={GREEN}
                            />
                            <Text style={[styles.voteCount, font600]}>
                              {ups}
                            </Text>
                          </Pressable>
                        </Animated.View>

                        <Animated.View
                          style={{ transform: [{ scale: downScale }] }}
                        >
                          <Pressable
                            onPress={() => {
                              voteDown(id);
                              pulseDown?.();
                            }}
                            style={styles.voteBtn}
                            accessibilityRole="button"
                            accessibilityLabel={`Downvote ${title}. Current downvotes ${downs}`}
                            android_ripple={{
                              color: "rgba(0,0,0,0.08)",
                              borderless: false,
                            }}
                            hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                          >
                            <Ionicons
                              name={
                                a.myVote === -1
                                  ? "thumbs-down"
                                  : "thumbs-down-outline"
                              }
                              size={22}
                              color={RED}
                            />
                            <Text style={[styles.voteCount, font600]}>
                              {downs}
                            </Text>
                          </Pressable>
                        </Animated.View>
                      </View>
                    </View>

                    {/* Chevron (animated) */}
                    <Animated.View
                      style={{ transform: [{ scale: chevScale }] }}
                    >
                      <Pressable
                        onPress={() => {
                          pulseChev?.();
                          goDetail({ ...a, id });
                        }}
                        style={styles.chevBtn}
                        accessibilityRole="button"
                        accessibilityLabel={`Open details for ${title}`}
                        accessibilityHint="Navigates to the alert details screen"
                        android_ripple={{
                          color: "rgba(0,0,0,0.12)",
                          borderless: true,
                        }}
                        hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                      >
                        <MaterialIcons
                          name="chevron-right"
                          size={32}
                          color={MUTED}
                        />
                      </Pressable>

                      {/* <Pressable
                        onPress={() => {
                          pulseChev?.();
                          deleteUserAlert({ id });
                        }}
                        style={[
                          styles.deleteBtn,
                          { marginTop: 10, backgroundColor: RED },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${title}`}
                        accessibilityHint="Navigates to the alert details screen"
                        android_ripple={{
                          color: "rgba(0,0,0,0.12)",
                          borderless: true,
                        }}
                        hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={28}
                          color={WHITE}
                        />
                      </Pressable> */}
                    </Animated.View>
                  </View>
                );
              })}
          </View>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
}

// Styles (kept from your UI file)
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  gradient: { flex: 1 },
  scrollContent: { paddingBottom: 120 },

  headerWrapper: {
    zIndex: 10,
    ...Platform.select({
      android: { elevation: 10 },
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.15,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
      },
    }),
  },
  headerChrome: {
    width: "100%",
    overflow: "hidden",
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  headerBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", flexShrink: 1 },
  headerBack: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
    marginRight: 10,
  },
  headerTitle: { color: WHITE, fontSize: 22, lineHeight: 26 },

  pagePad: { paddingHorizontal: 16, paddingTop: 16 },

  reportCtaWrapper: { borderRadius: 16, overflow: "hidden", marginBottom: 6 },
  reportCtaGradient: { borderRadius: 16 },
  reportCtaInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.18)",
  },
  reportCtaText: { color: WHITE, fontSize: 18, marginLeft: 10 },

  countText: {
    color: WHITE,
    opacity: 0.85,
    fontSize: 14,
    marginBottom: 10,
    marginLeft: 4,
    marginTop: 6,
  },

  card: {
    backgroundColor: PANEL,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#00000066",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },

  alertTitle: { color: "#111", fontSize: 18, marginBottom: 4 },
  severity: { fontSize: 15, marginBottom: 2 },
  location: { color: TEAL_TEXT, fontSize: 15, marginBottom: 6 },
  timestamp: { color: MUTED, fontSize: 13 },

  divider: {
    borderBottomColor: "#D8D5CD",
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginVertical: 8,
  },

  votesRow: {
    flexDirection: "row",
    justifyContent: "flex-start",
    alignItems: "center",
    gap: 16,
    marginTop: 4,
  },
  voteBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: WHITE,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    shadowColor: "#00000022",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  voteCount: { marginLeft: 4, color: TEAL_TEXT, fontSize: 14 },

  chevBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: WHITE,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    shadowColor: "#00000022",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
    marginLeft: 6,
  },
  deleteBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: RED,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    shadowColor: "#00000022",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
    marginLeft: 6,
  },
});
