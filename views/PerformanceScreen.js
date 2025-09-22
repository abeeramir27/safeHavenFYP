// PerformanceScreen.js — SafeHaven (v10)
// WHAT CHANGED (per your request):
//   • ⛔ Removed the badges FlatList + “infinite” scroll. No virtualized list here anymore.
//   • ✅ Badges now render ALL at once in a responsive 2-column grid (locked + unlocked).
//   • ✅ Removed the left/right scroll buttons for badges (no scrolling).
//   • ✅ Added margin between “Added Comments” heading and its first white card.
//   • 🔧 Left all other working sections intact (header, calendar, reported locations, modal, icons).
//
// Notes:
//   • No VirtualizedList in the badges section → removes the slow-update warning entirely.
//   • Badge cards wrap automatically (2 columns). Adjust BADGE_GRID_ITEM_MIN_WIDTH if needed.
//   • Kept your MaterialIcons exactly as you used them.

import React, { useState, useMemo, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Dimensions,
  Modal,
  Platform,
} from "react-native";
import MapView, { Marker } from "react-native-maps";
import { Ionicons } from "@expo/vector-icons";
import { MaterialIcons } from "@expo/vector-icons";
import moment from "moment";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import AsyncStorage from "@react-native-async-storage/async-storage";

// ✅ Live badges
import { useBadges } from "../store/badgeStore";
import {
  deleteComment,
  getAlertsCommentsByUser,
} from "../services/commentService";
import { subscribeToAuthChanges } from "../services/authService";
import { getUserBadges } from "../services/badgesService";
import { getAlertsByUserId } from "../services/userAlertService";

const screenWidth = Dimensions.get("window").width;

// ---------- Calendar sizing (kept) ----------
const CARD_HPADDING = 16;
const GRID_GAP = 6;
const CELL_W = Math.floor((screenWidth - CARD_HPADDING * 2 - GRID_GAP * 6) / 7);

// ---------- Palette (kept) ----------
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A22";
const CHIP = "#FFFFFF";
const GREY = "#9AA0A6";

// ---------- Badges grid sizing ----------
const BADGE_GRID_GAP = 12;
// Each card roughly half-width inside a padded “card” container.
// You can tweak this minimum to control wrapping behavior on small screens.
const BADGE_GRID_ITEM_MIN_WIDTH = 150;

// ---------- Fallbacks (kept) ----------
const fallback = {
  reportLocations: [
    // { lat: 24.8607, lng: 67.0011 },
    // { lat: 33.6844, lng: 73.0479 },
  ],
  activeDates: ["2025-06-10", "2025-06-12", "2025-06-14", "2025-06-24"],
};

export default function PerformanceScreen() {
  const navigation = useNavigation();

  // Calendar
  const [selectedDate, setSelectedDate] = useState(moment());
  const [monthOffset, setMonthOffset] = useState(0);

  // Modal (badge details)
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedBadge, setSelectedBadge] = useState(null);

  // Comments (unchanged)
  const [comments, setComments] = useState([]);

  // Check-ins (kept)
  const [activeDates, setActiveDates] = useState(new Set(fallback.activeDates));

  // Badges (live)
  const { ready, items: badgeItems, total } = useBadges();

  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  const [unlockedCount, setUnlockedCount] = useState(0);
  const [badgeItemsDB, setBadgeItemsDB] = useState([]);

  // Month
  const adjustedMonth = useMemo(
    () => moment().add(monthOffset, "months"),
    [monthOffset]
  );
  const daysInMonth = adjustedMonth.daysInMonth();
  const generateMonthDates = () =>
    [...Array(daysInMonth)].map((_, i) => adjustedMonth.clone().date(i + 1));

  const handleDeleteComment = async (commentId) => {
    const success = await deleteComment(commentId); // Firestore delete
    if (success) {
      setComments((prev) => prev.filter((c) => c.id !== commentId)); // update UI
    } else {
      Alert.alert("Error", "Failed to delete the comment. Try again.");
    }
  };

  const [userId, setUserId] = useState(null);

  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges((u) => {
      if (u) setUserId(u.uid);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const fetchComments = async () => {
      const comments = await getAlertsCommentsByUser(userId);
      // console.log("comments", comments);

      const commentData = comments.map((c) => ({
        id: c.id, // fixed: use c.id, not cid
        alert: c.alert,
        text: c.comment,
        when: c.created_at?.toDate().toLocaleString() || "",
      }));

      setComments(commentData); // uncomment when ready to store
    };

    if (userId) {
      fetchComments();
    }
  }, [userId]);

  useEffect(() => {
    const fetchUserAlerts = async () => {
      const alerts = await getAlertsByUserId(userId);

      const locationsData = alerts.map((c) => ({
        alert: c.description,
        lat: c.latitude,
        lng: c.longitude,
        when: c.createdAt?.toDate().toLocaleString() || "",
      }));
      fallback.reportLocations = locationsData;
      // console.log(locationsData);
      setComments(commentData); // uncomment when ready to store
    };

    if (userId) {
      fetchUserAlerts();
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      const fetchBadges = async () => {
        if (!userId) return;
        const badges = await getUserBadges(userId);

        setBadgeItemsDB(
          badgeItems.map((item) => ({
            ...item,
            unlocked: badges.includes(item.id),
          }))
        );

        setUnlockedCount(badges.length);
      };

      fetchBadges();
    }, [userId, badgeItems])
  );

  // ---- Record daily check-in once (kept) ----
  useEffect(() => {
    const saveCheckIn = async () => {
      const today = moment().format("YYYY-MM-DD");
      try {
        const raw = await AsyncStorage.getItem("activity:checkins");
        const arr = raw ? JSON.parse(raw) : [];
        if (!arr.includes(today)) {
          arr.push(today);
          await AsyncStorage.setItem("activity:checkins", JSON.stringify(arr));
        }
        setActiveDates(new Set([...(arr || []), ...Array.from(activeDates)]));
      } catch {}
    };
    saveCheckIn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={[BG_TOP, BG_BOTTOM]} style={styles.gradient}>
        <ScrollView
          stickyHeaderIndices={[0]}
          contentContainerStyle={styles.scrollContent}
          nestedScrollEnabled
        >
          {/* Header (unchanged) */}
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
                  accessibilityRole="button"
                  accessibilityLabel="Go back to Home"
                  android_ripple={{ color: "rgba(255,255,255,0.2)" }}
                  hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                >
                  <Ionicons name="arrow-back" size={22} color={WHITE} />
                </Pressable>

                <Text style={[styles.headerTitle, font600]} numberOfLines={1}>
                  Your Dashboard
                </Text>
              </LinearGradient>
            </View>
          </View>

          {/* Page padding */}
          <View style={styles.pagePad}>
            {/* 🏅 Badges — all visible in a grid (no FlatList, no scroll) */}
            <View style={[styles.card, styles.badgesCard]}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.titleRow}>
                  <MaterialIcons
                    name="emoji-events"
                    size={18}
                    color={TEAL_TEXT}
                  />
                  <Text style={[styles.sectionTitle, font600]}>Badges</Text>
                </View>
                <Text style={[styles.badgeCount, font600]}>
                  {unlockedCount}/{total}
                </Text>
              </View>

              <View style={styles.badgesGrid}>
                {(badgeItemsDB.length ? badgeItemsDB : []).map((badge) => (
                  <Pressable
                    key={badge.id}
                    style={({ pressed }) => [
                      styles.badgeCard,
                      !badge.unlocked && styles.locked,
                      pressed && { opacity: 0.9 },
                    ]}
                    onPress={() => {
                      setSelectedBadge(badge);
                      setModalVisible(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${badge.title} badge`}
                    android_ripple={{ color: "rgba(0,0,0,0.06)" }}
                    hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                  >
                    <View style={styles.badgeTitleRow}>
                      <MaterialIcons
                        name={badge.icon?.name ?? "emoji-events"}
                        size={18}
                        color={badge.unlocked ? ORANGE : GREY}
                      />
                      <Text
                        style={[styles.badgeText, font500]}
                        numberOfLines={2}
                        ellipsizeMode="tail"
                      >
                        {badge.title}
                      </Text>
                    </View>
                    <View style={{ marginTop: 6, alignSelf: "flex-start" }}>
                      <View
                        style={{
                          backgroundColor: badge.unlocked ? "#2E7D32" : GREY,
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                          borderRadius: 8,
                        }}
                      >
                        <Text
                          style={{
                            color: WHITE,
                            fontSize: 10,
                            ...(font600 || {}),
                          }}
                        >
                          {badge.unlocked ? "UNLOCKED" : "LOCKED"}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Badge Description Modal (unchanged) */}
            <Modal
              visible={modalVisible}
              animationType="slide"
              transparent
              onRequestClose={() => setModalVisible(false)}
            >
              <View style={styles.modalOverlay}>
                <View style={styles.modalContent}>
                  <MaterialIcons
                    name={selectedBadge?.icon?.name ?? "emoji-events"}
                    size={22}
                    color={ORANGE}
                  />
                  <Text style={[styles.modalTitle, font600]}>
                    {selectedBadge?.title}
                  </Text>
                  <Text style={[styles.modalDescription, font500]}>
                    {selectedBadge?.description}
                  </Text>
                  {selectedBadge && (
                    <View
                      style={{
                        backgroundColor: selectedBadge.unlocked
                          ? "#2E7D32"
                          : GREY,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 10,
                        marginBottom: 10,
                      }}
                    >
                      <Text style={{ color: WHITE, ...(font600 || {}) }}>
                        {selectedBadge.unlocked ? "UNLOCKED" : "LOCKED"}
                      </Text>
                    </View>
                  )}
                  <Pressable
                    style={({ pressed }) => [
                      styles.closeButton,
                      pressed && { opacity: 0.9 },
                    ]}
                    onPress={() => setModalVisible(false)}
                    accessibilityRole="button"
                    accessibilityLabel="Close badge details"
                    android_ripple={{ color: "rgba(255,255,255,0.2)" }}
                    hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                  >
                    <Text style={{ color: WHITE, ...(font600 || {}) }}>
                      Close
                    </Text>
                  </Pressable>
                </View>
              </View>
            </Modal>

            {/* 📅 Activity Calendar (kept; month short form) */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.titleRow}>
                  <MaterialIcons name="event" size={18} color={TEAL_TEXT} />
                  <Text style={[styles.sectionTitle, font600]}>
                    Activity Calendar
                  </Text>
                </View>

                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <Pressable
                    onPress={() => setMonthOffset(monthOffset - 1)}
                    style={({ pressed }) => [
                      styles.navPill,
                      pressed && { opacity: 0.85 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Previous month"
                    android_ripple={{ color: "rgba(0,0,0,0.08)" }}
                  >
                    <Ionicons name="chevron-back" size={18} color={ORANGE} />
                  </Pressable>

                  <Text style={[styles.monthLabel, font600]}>
                    {adjustedMonth.format("MMM YYYY")}
                  </Text>

                  <Pressable
                    onPress={() => setMonthOffset(monthOffset + 1)}
                    style={({ pressed }) => [
                      styles.navPill,
                      pressed && { opacity: 0.85 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Next month"
                    android_ripple={{ color: "rgba(0,0,0,0.08)" }}
                  >
                    <Ionicons name="chevron-forward" size={18} color={ORANGE} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.calendarGrid}>
                {generateMonthDates().map((date) => {
                  const ds = date.format("YYYY-MM-DD");
                  const isActive = activeDates.has(ds);
                  const isSelected = selectedDate.isSame(date, "day");
                  return (
                    <Pressable
                      key={ds}
                      onPress={() => setSelectedDate(date)}
                      style={({ pressed }) => [
                        styles.calendarDate,
                        isActive && styles.activeDate,
                        isSelected && styles.selectedDate,
                        pressed && { opacity: 0.95 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${date.format("MMMM D")}${
                        isActive ? ", active day" : ""
                      }${isSelected ? ", selected" : ""}`}
                      android_ripple={{ color: "rgba(0,0,0,0.06)" }}
                      hitSlop={{ top: 4, right: 4, bottom: 4, left: 4 }}
                    >
                      <Text style={[styles.dateText, font600]}>
                        {date.format("D")}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 🗺️ Reported Locations (kept) */}
            <View style={styles.card}>
              <Pressable
                onPress={() => navigation.navigate("ReportedLocations")}
                style={({ pressed }) => [
                  styles.cardHeaderRow,
                  pressed && { opacity: 0.9 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Open reported locations"
                android_ripple={{ color: "rgba(0,0,0,0.06)" }}
              >
                <View style={styles.titleRow}>
                  <MaterialIcons name="map" size={18} color={TEAL_TEXT} />
                  <Text style={[styles.sectionTitle, font600]}>
                    Reported Locations
                  </Text>
                </View>
              </Pressable>

              <View style={styles.mapWrapper}>
                <MapView
                  style={styles.map}
                  initialRegion={{
                    latitude: 30.3753,
                    longitude: 69.3451,
                    latitudeDelta: 10,
                    longitudeDelta: 10,
                  }}
                  accessibilityLabel="Map of reported locations"
                >
                  {fallback.reportLocations.map((loc, i) => (
                    <Marker
                      key={i}
                      coordinate={{ latitude: loc.lat, longitude: loc.lng }}
                      title={loc.alert}
                    />
                  ))}
                </MapView>
              </View>

              <ScrollView style={styles.locationsList} nestedScrollEnabled>
                {fallback.reportLocations.map((item, index) => (
                  <View style={styles.locationRow} key={`loc-${index}`}>
                    <MaterialIcons name="place" size={16} color={TEAL_TEXT} />
                    <Text style={[styles.locationText, font500]}>
                      {item.alert} — {item.lat.toFixed(4)},{" "}
                      {item.lng.toFixed(4)}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            </View>

            {/* 📝 Added Comments (same content, now with extra top margin below heading) */}
            <View style={styles.card}>
              <View style={styles.titleRow}>
                <MaterialIcons name="comment" size={18} color={TEAL_TEXT} />
                <Text style={[styles.sectionTitle, font600]}>
                  Added Comments
                </Text>
              </View>

              {/* Added marginTop to match “Reported Locations” spacing */}
              <ScrollView
                style={styles.commentsList}
                contentContainerStyle={{ paddingTop: 8 }}
                nestedScrollEnabled
              >
                {comments.map((item) => (
                  <View style={styles.commentRow} key={item.id}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text
                        style={[styles.commentAlert, font600]}
                        numberOfLines={1}
                      >
                        {item.alert}
                      </Text>
                      <Text
                        style={[styles.commentText, font500]}
                        numberOfLines={2}
                      >
                        {item.text}
                      </Text>
                      <Text style={[styles.commentWhen, font500]}>
                        {item.when}
                      </Text>
                    </View>

                    <Pressable
                      onPress={() => handleDeleteComment(item.id)}
                      style={({ pressed }) => [
                        styles.deleteBtn,
                        pressed && { opacity: 0.85 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete comment on ${item.alert}`}
                      android_ripple={{ color: "rgba(0,0,0,0.08)" }}
                      hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                    >
                      <Ionicons name="trash-outline" size={18} color={WHITE} />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
            </View>
          </View>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
}

// ---------------- Styles ----------------
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  gradient: { flex: 1 },
  scrollContent: { paddingBottom: 24 },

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
    fontSize: 20,
    lineHeight: 24,
    textAlign: "left",
    flexShrink: 1,
  },

  // Page
  pagePad: { paddingHorizontal: 16, paddingTop: 16 },

  // Cards / Sections
  card: {
    backgroundColor: PANEL,
    borderRadius: 16,
    padding: 16,
    marginBottom: 18,
    shadowColor: "#00000066",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  // A little extra vertical room for the grid
  badgesCard: {
    paddingTop: 18,
    paddingBottom: 12,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sectionTitle: {
    color: TEAL_TEXT,
    fontSize: 17,
    lineHeight: 20,
    marginBottom: 0,
  },

  // Badges grid (no FlatList)
  badgesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: BADGE_GRID_GAP, // supported in modern RN; if you hit an older RN, replace with margins on children
    paddingTop: 4,
  },
  badgeCard: {
    backgroundColor: CHIP,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 10,
    minWidth: BADGE_GRID_ITEM_MIN_WIDTH,
    // Take ~48% width inside the padded card → two columns
    width: "48%",
    shadowColor: "#00000022",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  badgeTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  locked: { opacity: 0.55 },
  badgeText: { color: TEAL_TEXT, fontSize: 14, flexShrink: 1 },
  badgeCount: { color: TEAL_TEXT, fontSize: 14 },

  // Calendar
  navPill: {
    backgroundColor: PANEL,
    borderRadius: 12,
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 2,
    shadowColor: "#00000033",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  monthLabel: { color: TEAL_TEXT, fontSize: 15 },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    gap: GRID_GAP,
    paddingHorizontal: 0,
  },
  calendarDate: {
    width: CELL_W,
    height: 32,
    borderRadius: 10,
    marginVertical: 2,
    backgroundColor: WHITE,
    alignItems: "center",
    justifyContent: "center",
  },
  activeDate: { borderColor: ORANGE, borderWidth: 2 },
  selectedDate: { backgroundColor: ORANGE },
  dateText: { color: "#111", fontSize: 13 },

  // Map
  mapWrapper: { borderRadius: 12, overflow: "hidden", backgroundColor: WHITE },
  map: { height: 170, width: "100%" },
  locationsList: { maxHeight: 140, marginTop: 10 },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: WHITE,
    padding: 10,
    borderRadius: 10,
    marginBottom: 8,
  },
  locationText: { color: TEAL_TEXT, fontSize: 13 },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    backgroundColor: PANEL,
    padding: 24,
    borderRadius: 12,
    width: "80%",
    alignItems: "center",
  },
  modalTitle: {
    color: TEAL_TEXT,
    fontSize: 18,
    marginTop: 8,
    marginBottom: 10,
  },
  modalDescription: {
    color: TEAL_TEXT,
    fontSize: 15,
    marginBottom: 16,
    textAlign: "center",
  },
  closeButton: {
    backgroundColor: ORANGE,
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 10,
  },

  // Comments
  commentsList: { maxHeight: 240 }, // extra spacing added via contentContainerStyle in JSX
  commentRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: WHITE,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  commentAlert: { color: TEAL_TEXT, fontSize: 14, marginBottom: 4 },
  commentText: { color: "#263238", fontSize: 13 },
  commentWhen: { color: "#6B7B7B", fontSize: 12, marginTop: 6 },
  deleteBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: ORANGE,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 6,
  },
});
