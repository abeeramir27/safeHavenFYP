// components/TaskResultModal.js
import React, { useEffect, useMemo } from "react";
import {
  View,
  Text,
  Modal,
  Pressable,
  StyleSheet,
  Dimensions,
  ScrollView,
} from "react-native";
import { Audio } from "expo-av";
import ConfettiCannon from "react-native-confetti-cannon";
import { useIsFocused } from "@react-navigation/native";
import { MaterialIcons } from "@expo/vector-icons";
import { getBadgeMeta } from "../store/badgeStore"; // ✅ fallback meta lookup

// Use require(...) so Metro resolves native asset IDs
const successSfx = require("../assets/sounds/completion.mp3");
const tryAgainSfx = require("../assets/sounds/tryAgain.mp3");

const WHITE = "#FFFFFF";
const PANEL = "#F2ECE2";
const ORANGE = "#D96A22";
const TEAL = "#0E4B4B";
const GREEN = "#2E7D32";
const GREY = "#9AA0A6";

// ---------- helpers for robust rendering ----------
const humanizeId = (id = "") =>
  id.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const toMeta = (item) => {
  // item can be: id string, {id,...} meta, or {id,isNew,meta}
  if (!item) return null;
  if (typeof item === "string") return getBadgeMeta(item) || { id: item };
  if (item.meta) return item.meta || { id: item.id };
  return item; // assume it's already meta
};

const safeTitle = (meta, fallbackId) =>
  meta?.title || (fallbackId ? humanizeId(fallbackId) : "Badge Unlocked");

const safeDesc = (meta) =>
  meta?.description || "Unlocked by completing this achievement.";

const safeIcon = (meta) => (meta?.icon?.name ? meta.icon.name : "emoji-events");

export default function TaskResultModal({
  visible,
  success,
  score = 0,
  total = 5,
  onPlayAgain,
  onBackToTasks,

  // badgeResult = { task: { id, isNew, meta }, derivedFresh: [metaOrId, ...] }
  badgeResult = null,
}) {
  const isFocused = useIsFocused();
  const actuallyVisible = !!visible && !!isFocused;

  // play one-shot sfx when the modal opens
  useEffect(() => {
    let mounted = true;
    let sound;

    (async () => {
      if (!actuallyVisible) return;

      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        shouldDuckAndroid: false,
        playThroughEarpieceAndroid: false,
      });

      const file = success ? successSfx : tryAgainSfx;
      const created = await Audio.Sound.createAsync(file, {
        shouldPlay: true,
        volume: 1.0,
        isMuted: false,
      });

      sound = created.sound;
      if (!mounted) return;

      await sound.setStatusAsync({ volume: 1.0, isMuted: false });
      sound.setOnPlaybackStatusUpdate(
        (st) => st.didJustFinish && sound.unloadAsync()
      );
    })();

    return () => {
      mounted = false;
      sound?.unloadAsync?.();
    };
  }, [actuallyVisible, success]);

  // confetti from bottom center only on success
  const confetti = useMemo(() => {
    if (!actuallyVisible || !success) return null;
    const { width, height } = Dimensions.get("window");
    return (
      <ConfettiCannon
        count={160}
        origin={{ x: width / 2, y: height }}
        fadeOut
        explosionSpeed={360}
        fallSpeed={2400}
      />
    );
  }, [actuallyVisible, success]);

  // Normalize derived list so it always contains meta objects
  const derivedMetaList = useMemo(() => {
    const arr = badgeResult?.derivedFresh || [];
    return arr.map((it) => toMeta(it)).filter(Boolean);
  }, [badgeResult]);

  return (
    <Modal
      visible={actuallyVisible}
      transparent
      animationType="fade"
      onRequestClose={onBackToTasks}
    >
      <View style={styles.overlay}>
        {confetti}
        <View style={styles.card} accessible accessibilityLabel="Task result">
          <Text style={[styles.title, { color: success ? TEAL : "#B93A2F" }]}>
            {success ? "Well done!" : "Try again"}
          </Text>
          <Text style={styles.subtitle}>
            Score: {score}/{total}
          </Text>

          {/* --- BADGES AREA --- */}
          {success && badgeResult && (
            <ScrollView
              style={{ maxHeight: 220, marginTop: 6, marginBottom: 12 }}
              contentContainerStyle={{ paddingBottom: 8 }}
            >
              {/* Always show the task badge (with safe fallbacks) */}
              {badgeResult.task &&
                (() => {
                  const id = badgeResult.task.id;
                  const meta = toMeta(badgeResult.task) || { id };
                  const title = safeTitle(meta, id);
                  const desc = safeDesc(meta);
                  const iconName = safeIcon(meta);
                  const isNew = !!badgeResult.task.isNew;

                  return (
                    <View style={styles.badgeRow}>
                      <MaterialIcons name={iconName} size={22} color={GREEN} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.badgeTitle}>{title}</Text>
                        <Text style={styles.badgeDesc}>{desc}</Text>
                      </View>
                      <View
                        style={[
                          styles.tag,
                          { backgroundColor: isNew ? GREEN : GREY },
                        ]}
                      >
                        <Text style={styles.tagText}>
                          {isNew ? "NEW" : "UNLOCKED"}
                        </Text>
                      </View>
                    </View>
                  );
                })()}

              {/* Any newly unlocked derived/generic badges */}
              {derivedMetaList.length > 0 && (
                <>
                  <Text style={styles.sectionHeader}>Also unlocked</Text>
                  {derivedMetaList.map((meta, i) => {
                    const title = safeTitle(meta, meta?.id);
                    const desc = safeDesc(meta);
                    const iconName = safeIcon(meta);
                    return (
                      <View
                        key={`${meta?.id || "derived"}-${i}`}
                        style={styles.badgeRow}
                      >
                        <MaterialIcons
                          name={iconName}
                          size={22}
                          color={GREEN}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.badgeTitle}>{title}</Text>
                          <Text style={styles.badgeDesc}>{desc}</Text>
                        </View>
                        <View style={[styles.tag, { backgroundColor: GREEN }]}>
                          <Text style={styles.tagText}>NEW</Text>
                        </View>
                      </View>
                    );
                  })}
                </>
              )}
            </ScrollView>
          )}

          {/* Actions */}
          <View style={styles.actions}>
            <Pressable
              onPress={onPlayAgain}
              style={({ pressed }) => [
                styles.btnGhost,
                pressed && { opacity: 0.9 },
              ]}
              android_ripple={{ color: "rgba(0,0,0,0.06)" }}
              hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Play again"
            >
              <Text style={styles.btnGhostText}>Play Again</Text>
            </Pressable>

            <Pressable
              onPress={onBackToTasks}
              style={({ pressed }) => [
                styles.btnPrimary,
                pressed && { opacity: 0.9 },
              ]}
              android_ripple={{ color: "rgba(255,255,255,0.25)" }}
              hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Back to Tasks"
            >
              <Text style={styles.btnPrimaryText}>Back to Tasks</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "92%",
    backgroundColor: PANEL,
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 18,
    maxHeight: "90%",
  },
  title: { fontSize: 22, fontWeight: "800", marginBottom: 8 },
  subtitle: { fontSize: 16, color: "#455A64", marginBottom: 10 },
  actions: { flexDirection: "row", gap: 14, marginTop: 12 },
  btnGhost: {
    flex: 1,
    backgroundColor: WHITE,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  btnGhostText: { color: TEAL, fontSize: 15, fontWeight: "700" },
  btnPrimary: {
    flex: 1,
    backgroundColor: ORANGE,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  btnPrimaryText: { color: WHITE, fontSize: 15, fontWeight: "800" },

  // badges
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: WHITE,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 8,
    gap: 10,
  },
  badgeTitle: { color: TEAL, fontWeight: "700", fontSize: 15 },
  badgeDesc: { color: TEAL, fontSize: 12, opacity: 0.8 },
  tag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  tagText: { color: WHITE, fontSize: 10, fontWeight: "700" },
  sectionHeader: {
    fontSize: 15,
    fontWeight: "700",
    color: TEAL,
    marginBottom: 6,
    marginTop: 4,
  },
});
