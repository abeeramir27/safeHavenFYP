import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import { getCompletedTasks } from "../store/completionStore";
import { getUserCompletedTasks } from "../services/tasksService";
import { subscribeToAuthChanges } from "../services/authService";

// Tasks catalog
const TASKS = [
  {
    id: "EmergencyKitBuilder",
    title: "Emergency Kit Builder",
    screen: "EmergencyKitBuilder",
  },
  {
    id: "QuizChallenge",
    title: "Quiz Challenge: Know Your Risks",
    screen: "QuizChallenge",
  },
  {
    id: "FloodHomePrep",
    title: "Pre-Flood Home Prep",
    screen: "FloodHomePrep",
  },
  {
    id: "HeatwaveFirstAid",
    title: "Heatwave First Aid",
    screen: "HeatwaveFirstAid",
  },
  {
    id: "ThunderstormSafety",
    title: "Thunderstorm Power Safety",
    screen: "ThunderstormSafety",
  },
  {
    id: "ShelterDecisionQuiz",
    title: "Shelter or Evacuate",
    screen: "ShelterDecisionQuiz",
  },
];

// Checklists catalog
const CHECKLISTS = [
  {
    id: "FloodChecklist",
    title: "Flood Preparedness",
    screen: "FloodChecklist",
  },
  {
    id: "HeatwaveChecklist",
    title: "Heatwave Preparedness",
    screen: "HeatwaveChecklist",
  },
  {
    id: "StormChecklist",
    title: "Storms Preparedness",
    screen: "StormChecklist",
  },
  {
    id: "FogSmogChecklist",
    title: "Fog/Smog Preparedness",
    screen: "FogSmogChecklist",
  },
];

// My palette
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const TEAL_TEXT = "#0E4B4B";
const WHITE = "#FFFFFF";
const ORANGE = "#D96A2F";

export default function TasksScreen({ navigation }) {
  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  const [done, setDone] = useState([]);

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", async () => {
      setDone(await getCompletedTasks());
    });
    getCompletedTasks().then(setDone);
    return unsubscribe;
  }, [navigation]);

  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges(async (u) => {
      if (u) {
        // fetch completed tasks for this user
        const tasks = await getUserCompletedTasks(u.uid);
        setDone([...done, ...tasks]);
      } else {
        console.log("No user logged in");
      }
    });
    return () => unsubscribe && unsubscribe();
  }, [navigation]);

  const total = TASKS.length;
  const completed = done.length;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

  const handleTaskPress = (item) => navigation.navigate(item.screen);
  const handleChecklistPress = (item) => navigation.navigate(item.screen);

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={[BG_TOP, BG_BOTTOM]} style={styles.gradient}>
        <ScrollView
          stickyHeaderIndices={[0]}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Header */}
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
                  style={({ pressed }) => [
                    styles.headerBack,
                    pressed && { opacity: 0.9 },
                  ]}
                  android_ripple={{
                    color: "rgba(255,255,255,0.18)",
                    borderless: false,
                  }}
                  hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                  accessibilityLabel="Back"
                >
                  <MaterialIcons name="arrow-back" size={22} color={WHITE} />
                </Pressable>
                <Text style={[styles.headerTitle, font600]} numberOfLines={1}>
                  Tasks
                </Text>
              </LinearGradient>
            </View>
          </View>

          {/* Page body */}
          <View style={styles.pagePad}>
            {/* Progress */}
            <View style={styles.progressCard}>
              <View style={styles.progressHeader}>
                <Text style={[styles.progressTitle, font600]}>
                  {percent}% Disaster Ready
                </Text>
                <Text style={[styles.progressSub, font500]}>
                  {completed} of {total} tasks completed
                </Text>
              </View>
              <View style={styles.progressBarBg}>
                <View
                  style={[styles.progressBarFill, { width: `${percent}%` }]}
                />
              </View>
            </View>

            {/* Tasks section */}
            <Text style={[styles.sectionLabel, font600]}>Tasks</Text>
            {TASKS.map((item, idx) => {
              const isDone = done.includes(item.id);
              return (
                <Pressable
                  key={item.id}
                  onPress={() => handleTaskPress(item)}
                  style={({ pressed }) => [
                    styles.card,
                    idx === 0 && styles.firstGap,
                    pressed && styles.cardPressed,
                  ]}
                  android_ripple={{
                    color: "rgba(0,0,0,0.08)",
                    borderless: false,
                  }}
                  hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                  accessibilityLabel={item.title}
                >
                  <View style={styles.cardLeft}>
                    {isDone ? (
                      <MaterialIcons
                        name="check-circle"
                        size={22}
                        color="#2E7D32"
                      />
                    ) : (
                      <MaterialIcons
                        name="radio-button-unchecked"
                        size={20}
                        color={ORANGE}
                      />
                    )}
                    <Text style={[styles.cardText, font500]}>{item.title}</Text>
                  </View>
                  <MaterialIcons
                    name="chevron-right"
                    size={24}
                    color={ORANGE}
                  />
                </Pressable>
              );
            })}

            {/* Checklists section */}
            <Text style={[styles.sectionLabel, font600]}>Checklists</Text>
            {CHECKLISTS.map((item, idx) => (
              <Pressable
                key={item.id}
                onPress={() => handleChecklistPress(item)}
                style={({ pressed }) => [
                  styles.card,
                  idx === 0 && styles.firstGapSmall,
                  pressed && styles.cardPressed,
                ]}
                android_ripple={{
                  color: "rgba(0,0,0,0.08)",
                  borderless: false,
                }}
                hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                accessibilityLabel={item.title}
              >
                <View style={styles.cardLeft}>
                  <MaterialIcons name="list" size={20} color={ORANGE} />
                  <Text style={[styles.cardText, font500]}>{item.title}</Text>
                </View>
                <MaterialIcons name="chevron-right" size={24} color={ORANGE} />
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  gradient: { flex: 1 },
  scrollContent: { paddingBottom: 24, flexGrow: 1 },

  // Header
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
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
    marginRight: 10,
  },
  headerTitle: { color: WHITE, fontSize: 22 },

  pagePad: { paddingHorizontal: 12, paddingTop: 14 },

  // Progress
  progressCard: {
    backgroundColor: PANEL,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: "#00000066",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  progressHeader: { marginBottom: 10 },
  progressTitle: { fontSize: 18, color: TEAL_TEXT },
  progressSub: { fontSize: 13, color: "#356969" },
  progressBarBg: {
    height: 12,
    backgroundColor: "#DFD8C9",
    borderRadius: 999,
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: ORANGE,
    borderRadius: 999,
  },

  // Sections
  sectionLabel: {
    color: WHITE,
    fontSize: 20,
    fontWeight: "bold",
    marginTop: 12,
    marginBottom: 10,
  },

  // Cards
  firstGap: { marginTop: 6 },
  firstGapSmall: { marginTop: 2 },
  card: {
    alignSelf: "stretch",
    backgroundColor: PANEL,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 22,
    minHeight: 88,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
    shadowColor: "#00000066",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  cardPressed: { opacity: 0.94 },
  cardText: { fontSize: 18, color: TEAL_TEXT, flexShrink: 1 },
  cardLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
});
