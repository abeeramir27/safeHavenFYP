// AlertDetailsScreen.js — robust params normalization + gallery, map, comments

import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
  Animated,
  Image,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRoute, useNavigation } from "@react-navigation/native";
import MapView, { Marker } from "react-native-maps";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons, FontAwesome, Ionicons } from "@expo/vector-icons";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import { addComment, getAlertComments } from "../services/commentService";
import { subscribeToAuthChanges } from "../services/authService";
import { doc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebaseConfig";

// Palette (consistent with Home/User Alerts)
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A22";
const MUTED = "#5B6E6E";

const screenHeight = Dimensions.get("window").height;

/** ---------- time helpers (match list screen formatting) ---------- */
const pad2 = (n) => (n < 10 ? `0${n}` : String(n));
const toJSDate = (v) => {
  if (!v) return new Date(NaN);
  if (typeof v?.toDate === "function") {
    const d = v.toDate();
    return d instanceof Date ? d : new Date(d);
  }
  if (typeof v === "object" && typeof v.seconds === "number") {
    const ms = v.seconds * 1000 + Math.floor((v.nanoseconds || 0) / 1e6);
    return new Date(ms);
  }
  if (typeof v === "number") {
    const ms = v > 1e12 ? v : v * 1000;
    return new Date(ms);
  }
  if (typeof v === "string") {
    const n = Number(v);
    if (!Number.isNaN(n)) {
      const ms = n > 1e12 ? n : n * 1000;
      return new Date(ms);
    }
    return new Date(v);
  }
  return new Date(NaN);
};
const fmtTimestamp = (value) => {
  const d = toJSDate(value);
  if (Number.isNaN(d.getTime())) return "";
  const day = pad2(d.getDate());
  const mon = pad2(d.getMonth() + 1);
  const yr = String(d.getFullYear()).slice(-2);
  const h24 = d.getHours();
  const hr12 = h24 % 12 || 12;
  const mn = pad2(d.getMinutes());
  const ampm = h24 >= 12 ? "PM" : "AM";
  return `${day}-${mon}-${yr} • ${hr12}:${mn} ${ampm}`;
};

/** ---------- data normalizer ---------- */
function normalizeParams(routeParams) {
  // Accept both { alertId, alert } and flat objects
  const src = routeParams?.alert ? routeParams.alert : routeParams || {};
  const alertId = routeParams.alertId;

  // Core fields with generous fallbacks
  const disaster = src.disaster ?? src.title ?? src.type ?? "Alert Title";

  const description =
    src.description ?? src.details ?? "No description available.";

  // City / location name fallbacks
  const city =
    src.city ??
    src.locationName ??
    (typeof src.location === "string" ? src.location : undefined) ??
    "Unknown Region";

  // Coordinates: either top-level or inside location object
  const locObj =
    typeof src.location === "object" && src.location ? src.location : {};

  const latRaw = src.latitude ?? locObj.latitude ?? locObj.lat ?? null;
  const lngRaw = src.longitude ?? locObj.longitude ?? locObj.lng ?? null;

  const latitude = typeof latRaw === "string" ? parseFloat(latRaw) : latRaw;
  const longitude = typeof lngRaw === "string" ? parseFloat(lngRaw) : lngRaw;

  // Votes (optional)
  const upvotes = src.upvotes ?? 0;
  const downvotes = src.downvotes ?? 0;
  const severity = src.severity ?? "Medium";

  // createdAt (support Firestore TS / seconds / ms / ISO)
  const createdAt = fmtTimestamp(
    src.createdAt ?? src.timestamp ?? src.created_at
  );

  // Images: support array or single image uri/object
  let images = Array.isArray(src.images) ? src.images : [];
  if (!images.length && src.image) {
    // allow { image: "https://..." } or { image: { uri, alt } }
    if (typeof src.image === "string") {
      images = [{ uri: src.image, alt: "Reported image" }];
    } else if (src.image?.uri) {
      images = [src.image];
    }
  }

  // Ensure image objects have {uri}
  images = images
    .map((img) => (typeof img === "string" ? { uri: img } : img))
    .filter(Boolean);

  return {
    disaster,
    description,
    city,
    latitude: Number.isFinite(latitude) ? latitude : 33.6844, // Islamabad fallback
    longitude: Number.isFinite(longitude) ? longitude : 73.0479,
    upvotes,
    downvotes,
    severity,
    createdAt,
    images,
    alertId,
  };
}

const pinColorFor = (sev) => {
  const s = String(sev || "").toLowerCase();
  if (s.includes("severe") || s.includes("critical")) return "#B93A2F"; // RED
  if (s.includes("moderate") || s.includes("medium")) return "#D96A22"; // ORANGE
  if (s.includes("mild") || s.includes("low")) return "#FCD12A"; // YELLOW
  return "#FCD12A"; // default
};

export default function AlertDetailsScreen() {
  const route = useRoute();
  const navigation = useNavigation();

  // Normalize once
  const {
    disaster,
    city,
    createdAt,
    description,
    latitude,
    longitude,
    severity,
    upvotes,
    downvotes,
    images,
    alertId,
  } = normalizeParams(route.params);

  const [comments, setComments] = useState([]);
  const [input, setInput] = useState("");

  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  // --- Modal viewer state + pulse animation ---
  const [viewer, setViewer] = useState({ visible: false, index: 0 });
  const openViewer = (i) => {
    pulseImg();
    setViewer({ visible: true, index: i });
  };
  const closeViewer = () => setViewer({ visible: false, index: 0 });

  const imgScale = useRef(new Animated.Value(1)).current;
  const pulseImg = () =>
    Animated.sequence([
      Animated.timing(imgScale, {
        toValue: 1.08,
        duration: 120,
        useNativeDriver: true,
      }),
      Animated.timing(imgScale, {
        toValue: 1,
        duration: 120,
        useNativeDriver: true,
      }),
    ]).start();

  const sendScale = useRef(new Animated.Value(1)).current;
  const pulseSend = () =>
    Animated.sequence([
      Animated.timing(sendScale, {
        toValue: 1.1,
        duration: 120,
        useNativeDriver: true,
      }),
      Animated.timing(sendScale, {
        toValue: 1,
        duration: 120,
        useNativeDriver: true,
      }),
    ]).start();

  const postComment = async () => {
    const text = input.trim();
    if (!text) return;

    const alertRef = doc(db, "alert", alertId);
    const comment = {
      comment: text,
      userId: userId,
      alertRef: alertRef,
      created_at: serverTimestamp(),
    };
    await addComment(comment);
    setComments((prev) => [text, ...prev]);
    setInput("");
  };

  // Gallery fallback if none
  const gallery = images.length
    ? images
    : [
        {
          uri: "https://via.placeholder.com/140x90.png?text=Image+1",
          alt: "Disaster image 1",
        },
        {
          uri: "https://via.placeholder.com/140x90.png?text=Image+2",
          alt: "Disaster image 2",
        },
      ];

  const [userId, setUserId] = useState(null);

  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges((u) => {
      if (u) setUserId(u.uid);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const fetchComments = async () => {
      const comments = await getAlertComments(alertId); // wait for the array
      const commentTexts = comments.map((c) => c.comment); // extract only text
      setComments(commentTexts); // update state
    };

    if (alertId) {
      fetchComments();
    }
  }, [alertId]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={[BG_TOP, BG_BOTTOM]} style={styles.gradient}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            stickyHeaderIndices={[0]}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 84 }}
            nestedScrollEnabled
            accessibilityLabel="Alert details. Scroll for map, description, images and comments."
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
                    onPress={() => navigation.goBack()}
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
                    <MaterialIcons name="arrow-back" size={22} color={WHITE} />
                  </Pressable>

                  <Text style={[styles.headerTitle, font600]} numberOfLines={1}>
                    {disaster}
                  </Text>
                </LinearGradient>
              </View>
            </View>

            {/* 📍 Map */}
            <View style={styles.pagePad}>
              <View style={styles.mapCard} accessibilityLabel="Map section">
                <MapView
                  style={styles.map}
                  initialRegion={{
                    latitude,
                    longitude,
                    latitudeDelta: 0.5,
                    longitudeDelta: 0.5,
                  }}
                  accessibilityLabel={`Map centered on ${city}`}
                >
                  <Marker
                    coordinate={{ latitude, longitude }}
                    title={disaster}
                    description={description}
                    pinColor={pinColorFor(severity)}
                    accessibilityLabel="Reported location pin"
                  />
                </MapView>
              </View>

              {/* 📝 Description + meta */}
              <View
                style={styles.infoCard}
                accessibilityLabel="Alert description and metadata"
              >
                <Text style={[styles.description, font500]}>{description}</Text>
                <View style={styles.metaRow}>
                  <MaterialIcons name="place" size={16} color={TEAL_TEXT} />
                  <Text style={[styles.meta, font600]}>{city}</Text>
                  <MaterialIcons
                    name="calendar-today"
                    size={16}
                    color={TEAL_TEXT}
                    style={{ marginLeft: 10 }}
                  />
                  <Text style={[styles.meta, font600]}>{createdAt}</Text>
                </View>
              </View>

              {/* 🖼️ Images (gallery) */}
              <View
                style={styles.galleryCard}
                accessibilityLabel="Disaster images"
              >
                <Text style={[styles.sectionTitle, font600]}>Images</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.rowGap}>
                    {gallery.map((img, i) => (
                      <Animated.View
                        style={{ transform: [{ scale: imgScale }] }}
                        key={`${i}-${img.uri}`}
                      >
                        <Pressable
                          onPress={() => openViewer(i)}
                          style={({ pressed }) => [
                            styles.thumbWrap,
                            pressed && { opacity: 0.9 },
                          ]}
                          accessibilityRole="imagebutton"
                          accessibilityLabel={`Open image ${i + 1}`}
                          android_ripple={{
                            color: "rgba(0,0,0,0.08)",
                            borderless: false,
                          }}
                          hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                        >
                          <Image
                            source={{ uri: img.uri }}
                            style={styles.thumb}
                            accessibilityIgnoresInvertColors
                            accessible
                            accessibilityLabel={
                              img.alt || `Disaster image ${i + 1}`
                            }
                          />
                        </Pressable>
                      </Animated.View>
                    ))}
                  </View>
                </ScrollView>
              </View>

              {/* 💬 Comments (scrollable area) */}
              <View style={styles.commentsCard}>
                <Text style={[styles.sectionTitle, font600]}>Comments</Text>
                <ScrollView
                  style={styles.commentsList}
                  contentContainerStyle={{ paddingBottom: 4 }}
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  accessibilityLabel="Comments list"
                >
                  {comments.map((c, i) => (
                    <View
                      key={`${i}-${c.slice(0, 6)}`}
                      style={styles.commentPill}
                      accessible
                    >
                      <Text style={[styles.commentText, font500]}>{c}</Text>
                    </View>
                  ))}
                </ScrollView>
              </View>
            </View>
          </ScrollView>

          {/* ➕ Add Comment (anchored at bottom) */}
          <View style={styles.inputBar}>
            <TextInput
              style={[styles.input, font500]}
              placeholder="Post a comment..."
              placeholderTextColor="#9db3b3"
              value={input}
              onChangeText={setInput}
              accessibilityLabel="Comment input"
              returnKeyType="send"
              onSubmitEditing={() => {
                pulseSend();
                postComment();
              }}
            />
            <Animated.View style={{ transform: [{ scale: sendScale }] }}>
              <Pressable
                onPress={() => {
                  pulseSend();
                  postComment();
                }}
                style={({ pressed }) => [
                  styles.sendBtn,
                  pressed && { opacity: 0.9 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Post comment"
                android_ripple={{
                  color: "rgba(255,255,255,0.25)",
                  borderless: false,
                }}
                hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
              >
                <FontAwesome name="send" size={16} color={WHITE} />
              </Pressable>
            </Animated.View>
          </View>

          {/* 🖼️ Fullscreen Image Viewer */}
          <Modal
            visible={viewer.visible}
            transparent
            animationType="fade"
            onRequestClose={closeViewer}
          >
            <View style={styles.modalBackdrop}>
              <View style={styles.modalInner}>
                <Image
                  source={{ uri: gallery[viewer.index]?.uri }}
                  style={styles.modalImage}
                  resizeMode="contain"
                  accessible
                  accessibilityLabel={
                    gallery[viewer.index]?.alt || "Expanded image"
                  }
                />
                <Pressable
                  onPress={closeViewer}
                  style={({ pressed }) => [
                    styles.closeBtn,
                    pressed && { opacity: 0.9 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Close image"
                  android_ripple={{
                    color: "rgba(0,0,0,0.1)",
                    borderless: true,
                  }}
                  hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                >
                  <Ionicons name="close" size={22} color={WHITE} />
                </Pressable>
              </View>
            </View>
          </Modal>
        </KeyboardAvoidingView>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  gradient: { flex: 1 },

  // Sticky header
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
    flexShrink: 1,
  },

  // Layout
  pagePad: { paddingHorizontal: 16, paddingTop: 16 },

  mapCard: {
    backgroundColor: PANEL,
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#00000066",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
    marginBottom: 12,
  },
  map: { width: "100%", height: screenHeight * 0.35, backgroundColor: PANEL },

  infoCard: {
    backgroundColor: PANEL,
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    shadowColor: "#00000044",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 5,
  },
  description: { color: TEAL_TEXT, fontSize: 14, marginBottom: 6 },
  metaRow: { flexDirection: "row", alignItems: "center" },
  meta: { color: TEAL_TEXT, fontSize: 13, marginLeft: 4 },

  galleryCard: {
    backgroundColor: PANEL,
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    shadowColor: "#00000033",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 4,
  },
  rowGap: { flexDirection: "row", alignItems: "center", gap: 12 },
  thumbWrap: {
    backgroundColor: WHITE,
    borderRadius: 12,
    padding: 6,
    shadowColor: "#00000022",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  thumb: { width: 140, height: 90, borderRadius: 8 },

  commentsCard: {
    backgroundColor: PANEL,
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    shadowColor: "#00000033",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 4,
  },
  sectionTitle: { color: TEAL_TEXT, fontSize: 16, marginBottom: 10 },

  commentsList: {
    maxHeight: 220,
  },

  commentPill: {
    backgroundColor: WHITE,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 10,
    shadowColor: "#00000010",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  commentText: { color: "#263238", fontSize: 14 },

  inputBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PANEL,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    ...Platform.select({
      android: { elevation: 12 },
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.2,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: -4 },
      },
    }),
  },
  input: {
    flex: 1,
    backgroundColor: WHITE,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: TEAL_TEXT,
    fontSize: 14,
  },
  sendBtn: {
    marginLeft: 10,
    backgroundColor: ORANGE,
    borderRadius: 20,
    padding: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalInner: {
    width: "92%",
    height: "82%",
    borderRadius: 14,
    overflow: "hidden",
  },
  modalImage: { width: "100%", height: "100%" },
  closeBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    backgroundColor: "rgba(0,0,0,0.45)",
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
});
