// SafetyGuidelinesScreen.js — Posters-first UI (expanded by default)
// - Posters take full card width; no captions
// - If a hazard has two posters: ‹ / › in-card AND in the preview modal (looping)
// - All sections expanded initially; larger, bold headings
// - Optional “Watch & Learn” tiles remain (toggle SHOW_VIDEOS)

import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  Image,
  Modal,
  Linking,
  Dimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";

const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A22";
const SUBTEXT = "#5B6B6B";

const SHOW_VIDEOS = true;

// —— Posters per hazard (update require() paths if filenames differ) —— //
const GUIDELINES = {
  Floods: {
    icon: "water-outline",
    posters: [require("../assets/posters/Floods.png")], // 1 poster
    videos: [
      {
        title: "How to Prepare for a Flood",
        url: "https://www.youtube.com/watch?v=43M5mZuzHF8",
      },
      {
        title: "Everything You Need to Know During a Flash Flood",
        url: "https://www.youtube.com/watch?v=MvcId4_UJuU&t=78s",
      },
    ],
  },

  Hailstorms: {
    icon: "cloud-outline",
    posters: [
      require("../assets/posters/Hailstorm.png"),
      require("../assets/posters/Hailstorm1.png"),
    ], // 2 posters
    videos: [
      {
        title: "Tips to Stay Safe and Alert This Hail Season",
        url: "https://www.youtube.com/watch?v=aVvpOeiU-Fs",
      },
      {
        title: "How to Survive a Hail Storm",
        url: "https://www.youtube.com/watch?v=XShxlG463gI",
      },
    ],
  },

  "Lightning and Thunderstorms": {
    icon: "thunderstorm-outline",
    posters: [
      require("../assets/posters/LightningThunderstorm.png"),
      require("../assets/posters/LightningThunderstorm1.png"),
    ], // 2 posters
    videos: [
      {
        title: "Here Are The Worst Places To Be During A Lightning Storm",
        url: "https://www.youtube.com/watch?v=MOngPjJNwIQ",
      },
      {
        title: "How to Protect Yourself From Thunder and Lighting?",
        url: "https://www.youtube.com/watch?v=tItKhAebpuI",
      },
    ],
  },

  Cyclones: {
    icon: "refresh-circle-outline",
    posters: [require("../assets/posters/Cyclones.png")], // 1 poster
    videos: [
      {
        title: "UNVEILING CYCLONE SECRETS",
        url: "https://www.youtube.com/watch?v=o-Up0pnjWd4",
      },
    ],
  },

  "Fog/Smog": {
    icon: "cloudy-outline",
    posters: [
      require("../assets/posters/FogSmog.png"),
      require("../assets/posters/FogSmog1.png"),
    ], // 2 posters
    videos: [
      {
        title: "How To: Protect Yourself Against Smog",
        url: "https://www.youtube.com/watch?v=Fac845HNFPI",
      },
      {
        title: "5 Tips for Driving through Dense Fog",
        url: "https://www.youtube.com/watch?v=SKHvDfVHsWc",
      },
    ],
  },

  Heatwave: {
    icon: "sunny-outline",
    posters: [require("../assets/posters/Heatwave.png")], // 1 poster
    videos: [
      {
        title: "7 Ways to Beat the Heat",
        url: "https://www.youtube.com/watch?v=WYnj1G94e6Y",
      },
    ],
  },

  Droughts: {
    icon: "trail-sign-outline",
    posters: [require("../assets/posters/Droughts.png")], // 1 poster
    videos: [
      {
        title: "Severe Drought Safety Tips for Home and Business",
        url: "https://www.youtube.com/watch?v=RrmWXfiM_b8",
      },
    ],
  },
};

// ——— Small helper tile for dummy videos (kept minimal) ——— //
function VideoTile({ title, url }) {
  const open = () => Linking.openURL(url).catch(() => {});
  return (
    <Pressable
      onPress={open}
      style={({ pressed }) => [styles.videoTile, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
      accessibilityLabel={`Open video: ${title}`}
      android_ripple={{ color: "rgba(0,0,0,0.06)", borderless: false }}
      hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
    >
      <View style={styles.videoThumb}>
        <Ionicons name="play-circle" size={26} color={ORANGE} />
      </View>
      <Text style={styles.videoTitle} numberOfLines={2}>
        {title}
      </Text>
    </Pressable>
  );
}

export default function SafetyGuidelinesScreen() {
  const navigation = useNavigation();

  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = useMemo(
    () => (fontsLoaded ? { fontFamily: "Inter_500Medium" } : null),
    [fontsLoaded]
  );
  const font600 = useMemo(
    () => (fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null),
    [fontsLoaded]
  );

  // Expand ALL sections by default
  const initialExpanded = useMemo(
    () => Object.fromEntries(Object.keys(GUIDELINES).map((k) => [k, true])),
    []
  );
  const [expanded, setExpanded] = useState(initialExpanded);

  // Track which poster index is shown in each card (for hazards with 2 posters)
  const initialPosterIdx = useMemo(
    () => Object.fromEntries(Object.keys(GUIDELINES).map((k) => [k, 0])),
    []
  );
  const [posterIdx, setPosterIdx] = useState(initialPosterIdx);

  // Full-screen preview state
  const [preview, setPreview] = useState({
    visible: false,
    hazard: "",
    index: 0,
  });

  const toggleExpand = (key) => setExpanded((p) => ({ ...p, [key]: !p[key] }));

  // Next/Prev helpers (looping) — used both in card and modal
  const nextPoster = (hazard) => {
    const posters = GUIDELINES[hazard].posters || [];
    if (posters.length < 2) return;
    setPosterIdx((p) => ({
      ...p,
      [hazard]: (p[hazard] + 1) % posters.length,
    }));
  };
  const prevPoster = (hazard) => {
    const posters = GUIDELINES[hazard].posters || [];
    if (posters.length < 2) return;
    setPosterIdx((p) => ({
      ...p,
      [hazard]: (p[hazard] - 1 + posters.length) % posters.length,
    }));
  };

  const openPreview = (hazard, index) =>
    setPreview({ visible: true, hazard, index });

  const closePreview = () =>
    setPreview({ visible: false, hazard: "", index: 0 });

  const nextPreview = () => {
    const posters = GUIDELINES[preview.hazard]?.posters || [];
    if (posters.length < 2) return;
    setPreview((pv) => ({
      ...pv,
      index: (pv.index + 1) % posters.length,
    }));
  };
  const prevPreview = () => {
    const posters = GUIDELINES[preview.hazard]?.posters || [];
    if (posters.length < 2) return;
    setPreview((pv) => ({
      ...pv,
      index: (pv.index - 1 + posters.length) % posters.length,
    }));
  };

  const cardPosterHeight = Math.min(
    260,
    Math.round(Dimensions.get("window").width * 0.55)
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={[BG_TOP, BG_BOTTOM]} style={styles.gradient}>
        <ScrollView
          stickyHeaderIndices={[0]}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Header (kept) */}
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
                  android_ripple={{
                    color: "rgba(255,255,255,0.2)",
                    borderless: false,
                  }}
                  hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                >
                  <Ionicons name="arrow-back" size={22} color={WHITE} />
                </Pressable>

                <Text style={[styles.headerTitle, font600]} numberOfLines={1}>
                  Safety Guidelines
                </Text>
              </LinearGradient>
            </View>
          </View>

          {/* Content */}
          <View style={styles.pagePad}>
            {Object.entries(GUIDELINES).map(([hazard, payload]) => {
              const open = !!expanded[hazard];
              const posters = payload.posters || [];
              const idx = posterIdx[hazard] || 0;
              const showArrows = posters.length > 1;

              return (
                <View key={hazard} style={styles.card} accessible>
                  <Pressable
                    onPress={() => toggleExpand(hazard)}
                    style={({ pressed }) => [
                      styles.cardHeader,
                      pressed && { opacity: 0.95 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`${hazard} posters`}
                    accessibilityHint={
                      open ? "Collapse section" : "Expand section"
                    }
                    accessibilityState={{ expanded: open }}
                    android_ripple={{
                      color: "rgba(0,0,0,0.06)",
                      borderless: false,
                    }}
                    hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                  >
                    <View style={styles.headerLeft}>
                      <View style={styles.hazardIconWrap}>
                        <Ionicons
                          name={payload.icon}
                          size={16}
                          color={ORANGE}
                        />
                      </View>
                      <Text style={[styles.sectionTitle, font600]}>
                        {hazard}
                      </Text>
                    </View>
                    <Ionicons
                      name={open ? "chevron-up" : "chevron-down"}
                      size={20}
                      color={ORANGE}
                    />
                  </Pressable>

                  {open && (
                    <View style={styles.expandWrap}>
                      {/* Full-width poster (tap for preview). If two posters, show in-card arrows */}
                      {posters[idx] && (
                        <View
                          style={[
                            styles.posterFullWrap,
                            { height: cardPosterHeight },
                          ]}
                        >
                          <Pressable
                            style={StyleSheet.absoluteFill}
                            onPress={() => openPreview(hazard, idx)}
                            android_ripple={{
                              color: "rgba(0,0,0,0.06)",
                              borderless: true,
                            }}
                            accessibilityRole="imagebutton"
                            accessibilityLabel={`${hazard} poster. Tap to preview`}
                          >
                            <Image
                              source={posters[idx]}
                              style={styles.posterFull}
                              resizeMode="cover"
                            />
                          </Pressable>

                          {showArrows && (
                            <>
                              <Pressable
                                onPress={() => prevPoster(hazard)}
                                style={({ pressed }) => [
                                  styles.carouselBtn,
                                  styles.carouselLeft,
                                  pressed && { opacity: 0.9 },
                                ]}
                                accessibilityRole="button"
                                accessibilityLabel="Previous poster"
                                android_ripple={{
                                  color: "rgba(0,0,0,0.06)",
                                  borderless: true,
                                }}
                              >
                                <Ionicons
                                  name="chevron-back"
                                  size={20}
                                  color={ORANGE}
                                />
                              </Pressable>

                              <Pressable
                                onPress={() => nextPoster(hazard)}
                                style={({ pressed }) => [
                                  styles.carouselBtn,
                                  styles.carouselRight,
                                  pressed && { opacity: 0.9 },
                                ]}
                                accessibilityRole="button"
                                accessibilityLabel="Next poster"
                                android_ripple={{
                                  color: "rgba(0,0,0,0.06)",
                                  borderless: true,
                                }}
                              >
                                <Ionicons
                                  name="chevron-forward"
                                  size={20}
                                  color={ORANGE}
                                />
                              </Pressable>
                            </>
                          )}
                        </View>
                      )}

                      {/* Optional videos */}
                      {SHOW_VIDEOS && payload.videos?.length > 0 && (
                        <>
                          <View style={styles.videosHeaderRow}>
                            <Ionicons
                              name="videocam-outline"
                              size={16}
                              color={ORANGE}
                            />
                            <Text style={[styles.videosHeader, font600]}>
                              Watch & Learn
                            </Text>
                          </View>
                          <View style={styles.videosRow}>
                            {payload.videos.map((v) => (
                              <VideoTile
                                key={`${hazard}-${v.title}`}
                                title={v.title}
                                url={v.url}
                              />
                            ))}
                          </View>
                        </>
                      )}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </ScrollView>

        {/* Full-screen poster preview (X only, plus ‹ / › if multiple) */}
        <Modal
          visible={preview.visible}
          transparent
          animationType="fade"
          onRequestClose={closePreview}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalInner}>
              {/* Close (top-right, no title) */}
              <Pressable
                onPress={closePreview}
                style={({ pressed }) => [
                  styles.modalCloseIcon,
                  pressed && { opacity: 0.9 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Close preview"
                android_ripple={{ color: "rgba(0,0,0,0.06)", borderless: true }}
              >
                <Ionicons name="close" size={22} color={ORANGE} />
              </Pressable>

              {/* Poster */}
              {preview.hazard &&
                GUIDELINES[preview.hazard]?.posters?.length > 0 && (
                  <>
                    <Image
                      source={GUIDELINES[preview.hazard].posters[preview.index]}
                      style={styles.modalImage}
                      resizeMode="contain"
                    />

                    {/* Modal carousel arrows (only if 2+) */}
                    {GUIDELINES[preview.hazard].posters.length > 1 && (
                      <>
                        <Pressable
                          onPress={prevPreview}
                          style={({ pressed }) => [
                            styles.modalNavBtn,
                            styles.modalLeft,
                            pressed && { opacity: 0.9 },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel="Previous poster"
                        >
                          <Ionicons
                            name="chevron-back"
                            size={24}
                            color={ORANGE}
                          />
                        </Pressable>
                        <Pressable
                          onPress={nextPreview}
                          style={({ pressed }) => [
                            styles.modalNavBtn,
                            styles.modalRight,
                            pressed && { opacity: 0.9 },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel="Next poster"
                        >
                          <Ionicons
                            name="chevron-forward"
                            size={24}
                            color={ORANGE}
                          />
                        </Pressable>
                      </>
                    )}
                  </>
                )}
            </View>
          </View>
        </Modal>
      </LinearGradient>
    </SafeAreaView>
  );
}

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
  headerTitle: { color: WHITE, fontSize: 22, lineHeight: 26, flexShrink: 1 },

  // Page
  pagePad: { paddingHorizontal: 16, paddingTop: 16 },

  // Card
  card: {
    backgroundColor: PANEL,
    borderRadius: 16,
    padding: 12,
    marginBottom: 14,
    shadowColor: "#00000066",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  hazardIconWrap: {
    backgroundColor: WHITE,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  // ↑ Bigger, bolder hazard headings
  sectionTitle: { color: TEAL_TEXT, fontSize: 20 },

  expandWrap: { marginTop: 8, paddingHorizontal: 2, paddingBottom: 6 },

  // Full-width poster in card
  posterFullWrap: {
    width: "100%",
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: WHITE,
    shadowColor: "#00000022",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 3,
  },
  posterFull: { width: "100%", height: "100%" },

  // In-card carousel buttons
  carouselBtn: {
    position: "absolute",
    top: "50%",
    transform: [{ translateY: -18 }],
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: WHITE,
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
  },
  carouselLeft: { left: 8 },
  carouselRight: { right: 8 },

  // Videos
  videosHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  videosHeader: { color: TEAL_TEXT, fontSize: 14 },
  videosRow: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  videoTile: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: WHITE,
    borderRadius: 12,
    padding: 10,
    minWidth: 160,
    maxWidth: "100%",
    flexShrink: 1,
  },
  videoThumb: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: PANEL,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  videoTitle: { color: SUBTEXT, fontSize: 13, flexShrink: 1 },

  // Preview modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalInner: {
    backgroundColor: PANEL,
    borderRadius: 14,
    width: "92%",
    padding: 12,
    alignItems: "center",
  },
  // X button only (no title)
  modalCloseIcon: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: WHITE,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  modalImage: {
    width: "100%",
    height: 460,
    marginVertical: 8,
  },
  // Modal carousel arrows (only if 2+ posters)
  modalNavBtn: {
    position: "absolute",
    top: "50%",
    transform: [{ translateY: -18 }],
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: WHITE,
    alignItems: "center",
    justifyContent: "center",
  },
  modalLeft: { left: 10 },
  modalRight: { right: 10 },
});
