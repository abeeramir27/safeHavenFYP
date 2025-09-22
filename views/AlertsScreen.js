// AlertsScreen.js — SafeHaven style with API data

import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import { getReliefWebAlerts } from "../services/common";

// ----- Palette -----
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A22";
const RED = "#B93A2F";
const BLUE = "#1976D2";
const MUTED = "#5B6E6E";

const sevColor = (level) =>
  level === "High"
    ? RED
    : level === "Moderate"
    ? ORANGE
    : level === "Mild"
    ? BLUE
    : MUTED;

// Utility to set urgency based on disaster type (demo logic)
const getUrgency = (type) => {
  if (/flood|cyclone|earthquake/i.test(type)) return "High";
  if (/drought|landslide/i.test(type)) return "Moderate";
  return "Mild";
};

export default function AlertsScreen() {
  const navigation = useNavigation();

  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  // Fetch alerts from ReliefWeb

  useEffect(() => {
    const fetchAlerts = async () => {
      const formattedAlerts = await getReliefWebAlerts();
      setAlerts(formattedAlerts);
    };

    fetchAlerts();
  }, [alerts]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={[BG_TOP, BG_BOTTOM]} style={styles.gradient}>
        <ScrollView
          stickyHeaderIndices={[0]}
          contentContainerStyle={styles.scrollContent}
        >
          {/* 🔶 Sticky header */}
          <View style={styles.headerWrapper}>
            <View style={styles.headerChrome}>
              <LinearGradient
                colors={["#E0712D", "#D45E1B"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.headerBar}
              >
                <Pressable
                  onPress={() => navigation.navigate("Home")}
                  style={styles.headerBack}
                  accessibilityRole="button"
                  accessibilityLabel="Go back to Home"
                  android_ripple={{
                    color: "rgba(255,255,255,0.2)",
                    borderless: false,
                  }}
                  hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                >
                  <MaterialIcons name="arrow-back" size={22} color={WHITE} />
                </Pressable>

                <Text style={[styles.headerTitle, font600]} numberOfLines={1}>
                  Alerts
                </Text>
              </LinearGradient>
            </View>
          </View>

          {/* 📋 Alerts */}
          <View style={styles.pagePad}>
            {loading && <ActivityIndicator size="large" color={WHITE} />}
            {error && <Text style={{ color: WHITE }}>{error}</Text>}

            {!loading &&
              !error &&
              alerts.map((a) => (
                <Pressable
                  key={a.id}
                  // onPress={() =>
                  //   navigation.navigate("AlertDetails", {
                  //     ...a,
                  //   })
                  // }
                  style={({ pressed, focused }) => [
                    styles.card,
                    pressed && styles.cardPressed,
                    focused && styles.cardFocused,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Alert: ${a.title}. ${a.severity} severity. ${a.region}. Dated ${a.date}.`}
                  accessibilityHint="Opens alert details."
                  android_ripple={{
                    color: "rgba(0,0,0,0.06)",
                    borderless: false,
                  }}
                  hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                  focusable
                >
                  <View style={styles.row}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={[styles.title, font600]}>{a.title}</Text>
                      <Text
                        style={[
                          styles.severity,
                          { color: sevColor(a.severity) },
                          font600,
                        ]}
                      >
                        {a.description}
                      </Text>
                      <Text style={[styles.region, font500]}>{a.region}</Text>
                    </View>

                    {/* <MaterialIcons
                      name="chevron-right"
                      size={22}
                      color={ORANGE}
                    /> */}
                  </View>

                  <Text style={[styles.date, font500]}>{a.date}</Text>
                </Pressable>
              ))}
          </View>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
}

// ---- Styles ----
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  gradient: { flex: 1 },
  scrollContent: { paddingBottom: 20 },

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
    justifyContent: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerBack: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
    marginRight: 10,
  },
  headerTitle: {
    color: WHITE,
    fontSize: 22,
    lineHeight: 26,
    textAlign: "left",
  },

  pagePad: { paddingHorizontal: 16, paddingTop: 16 },

  card: {
    backgroundColor: PANEL,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    shadowColor: "#00000066",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  cardPressed: { opacity: 0.96 },
  cardFocused: { borderWidth: 2, borderColor: WHITE },

  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  title: { color: "#111", fontSize: 16, marginBottom: 4 },
  severity: { fontSize: 14, marginBottom: 2 },
  region: { color: TEAL_TEXT, fontSize: 14 },
  date: { color: MUTED, fontSize: 12, marginTop: 10 },
});
