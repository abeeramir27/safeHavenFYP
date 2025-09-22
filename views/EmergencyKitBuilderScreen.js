// views/EmergencyKitBuilderScreen.js
// Emergency Kit Builder — pick 5 correct items.
// This version stamps completion via setTaskComplete("EmergencyKitBuilder")
// and integrates the badge system:
//  • Always show the task badge on success (even on replays)
//  • Persist/unlock each badge only once (idempotent)
//  • Surface any newly unlocked generic badges from this run in the modal

import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  Platform,
  BackHandler,
} from "react-native";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import TaskResultModal from "../components/TaskResultModal";
import { Audio } from "expo-av";

// Completion stamp API — persists to AsyncStorage
import { setTaskComplete } from "../store/completionStore";

// NEW: Badge engine imports
import { awardForTask, getBadgeMeta } from "../store/badgeStore";

// ---------------- Brand palette ----------------
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const GREEN = "#2E7D32";
const RED = "#B93A2F";

// ---------------- Grid constants ----------------
const NUM_ROWS = 5;
const NUM_COLS = 2;
const MIN_TILE_HEIGHT = 76; // minimum tap target size
const TILE_GAP = 12;
const H_GUTTER = 10;

// ---------------- Gameplay pools ----------------
const correctItemsPool = [
  "Flashlight",
  "Whistle",
  "First Aid Kit",
  "Battery Pack",
  "Multi-tool",
  "Radio",
  "Dust Mask",
  "Medications",
  "Energy Bars",
  "Water Bottles",
  "Blanket",
  "Towel",
  "Fire Extinguisher",
  "Extra Batteries",
  "Emergency Contact Card",
];

const distractorItemsPool = [
  "Stuffed Toy",
  "Camera",
  "Board Games",
  "Magazine",
  "Umbrella",
  "Sunscreen",
  "Dress Shoes",
  "Hair Gel",
  "Shampoo",
  "Laptop",
  "Jewelry",
  "Tablet",
  "Gift Box",
  "Poster",
  "Paint Kit",
];

// Lightweight shuffle
const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);

// Static sounds
const sfxCorrect = require("../assets/sounds/correct.mp3");
const sfxWrong = require("../assets/sounds/wrong.mp3");

// ---------------- Pass rule ----------------
// You already consider the round a WIN at >= 4 correct in the modal.
const PASS_MARK = 4;

// ---------------- This task’s badge ID ----------------
const TASK_BADGE_ID = "kit_master";

export default function EmergencyKitBuilderScreen() {
  const navigation = useNavigation();

  // Fonts (unchanged)
  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  // ---------------- State ----------------
  const [tiles, setTiles] = useState([]); // current 10 tiles (5 good + 5 bad)
  const [selected, setSelected] = useState({}); // labels the user has tapped
  const [feedback, setFeedback] = useState({}); // per-tile "ok"/"bad" tint
  const [livesLeft, setLivesLeft] = useState(2);
  const [timeLeft, setTimeLeft] = useState(30);
  const [score, setScore] = useState(0); // # good picks so far (0..5)

  const [finalScore, setFinalScore] = useState(0); // authoritative final for modal
  const [showResult, setShowResult] = useState(false);

  // NEW: badge payload for TaskResultModal
  // shape: { task: { id, isNew, meta }, derivedFresh: [meta, ...] } | null
  const [badgeResult, setBadgeResult] = useState(null);

  const [gridAreaH, setGridAreaH] = useState(0);

  // ---------------- Refs / guards ----------------
  const timerRef = useRef(null); // countdown interval
  const correctRef = useRef(null); // correct SFX instance
  const wrongRef = useRef(null); // wrong SFX instance
  const pressedRef = useRef(new Set()); // per-tile double-tap guard
  const gameOverRef = useRef(false); // stop state changes after end
  const stampedRef = useRef(false); // avoid double-stamping completion+badges

  // ---------------- Helpers ----------------

  /**
   * seedTiles()
   * Builds the 10 tiles (5 correct + 5 distractors) and shuffles them.
   */
  const seedTiles = () => {
    const good = shuffle(correctItemsPool).slice(0, 5);
    const bad = shuffle(distractorItemsPool).slice(0, 5);
    setTiles(shuffle([...good, ...bad]));
  };

  /**
   * stampAndAward(finalScore)
   * Robust, idempotent completion + badges:
   *  - Stamp the task complete (your store)
   *  - Immediately prime the modal with the task badge (so it's visible right away)
   *  - Then run the badge engine (idempotent) to set isNew + any derived badges
   */
  const stampAndAward = async (finalScore) => {
    if (finalScore < PASS_MARK || stampedRef.current) return;
    stampedRef.current = true;

    // (1) Stamp completion (your existing mechanism)
    try {
      await setTaskComplete("EmergencyKitBuilder");
    } catch (e) {
      console.log("setTaskComplete failed", e);
    }

    // (2) Prime modal with the task badge so user always sees it on success
    setBadgeResult({
      task: {
        id: TASK_BADGE_ID,
        isNew: false,
        meta: getBadgeMeta(TASK_BADGE_ID),
      },
      derivedFresh: [],
    });

    // (3) Now do idempotent award + derived checks; update modal with the truth
    try {
      const payload = await awardForTask(TASK_BADGE_ID);
      setBadgeResult({
        task: { ...payload.task, meta: getBadgeMeta(payload.task.id) },
        derivedFresh: payload.derivedFresh.map(getBadgeMeta),
      });
    } catch (e) {
      console.log("awardForTask error", e);
    }
  };

  /**
   * endGameNow(finalScoreOverride?)
   * Ends the round (stops timer + shows modal). If finalScoreOverride is
   * provided (e.g., immediately after the last correct pick), use it; otherwise use current `score`.
   */
  const endGameNow = (finalScoreOverride) => {
    if (gameOverRef.current) return;
    gameOverRef.current = true;
    clearInterval(timerRef.current);

    const fs =
      typeof finalScoreOverride === "number" ? finalScoreOverride : score;

    setFinalScore(fs);
    // Do completion + badges (non-blocking; modal will update as payload arrives)
    stampAndAward(fs);

    setShowResult(true);
  };

  /**
   * resetRound()
   * Resets *everything* to a fresh round and re-seeds the tiles.
   */
  const resetRound = () => {
    seedTiles();
    pressedRef.current.clear();
    gameOverRef.current = false;
    stampedRef.current = false; // allow stamping/awarding again on a new round
    setSelected({});
    setFeedback({});
    setLivesLeft(2);
    setTimeLeft(30);
    setScore(0);
    setFinalScore(0);
    setBadgeResult(null);
    setShowResult(false);
  };

  // ---------------- Setup / timers / SFX ----------------

  // Initial tiles
  useEffect(() => {
    seedTiles();
  }, []);

  // Per-second countdown; ends round on timeout
  useEffect(() => {
    if (showResult) return;
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimeLeft((s) => {
        if (gameOverRef.current) return s;
        if (s <= 1) {
          clearInterval(timerRef.current);
          endGameNow(); // use current score on timeout
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [showResult]);

  // Load + prepare SFX
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          shouldDuckAndroid: false,
          playThroughEarpieceAndroid: false,
        });
        const c = new Audio.Sound();
        const w = new Audio.Sound();
        await c.loadAsync(sfxCorrect, { volume: 1.0, isMuted: false });
        await w.loadAsync(sfxWrong, { volume: 1.0, isMuted: false });
        if (!mounted) {
          c.unloadAsync();
          w.unloadAsync();
          return;
        }
        correctRef.current = c;
        wrongRef.current = w;
      } catch (e) {
        console.log("EKB SFX preload error ❌", e);
      }
    })();
    return () => {
      mounted = false;
      correctRef.current?.unloadAsync?.();
      wrongRef.current?.unloadAsync?.();
    };
  }, []);

  // Screen focus / hardware back handling
  useFocusEffect(
    React.useCallback(() => {
      gameOverRef.current = false;
      const onBack = () => {
        clearInterval(timerRef.current);
        setShowResult(false);
        gameOverRef.current = true;
        navigation.navigate("Tasks");
        return true;
      };
      const sub = BackHandler.addEventListener("hardwareBackPress", onBack);
      return () => {
        clearInterval(timerRef.current);
        gameOverRef.current = true;
        setShowResult(false);
        sub.remove();
      };
    }, [navigation])
  );

  const goBackToTasks = () => {
    clearInterval(timerRef.current);
    gameOverRef.current = true;
    setShowResult(false);
    navigation.navigate("Tasks");
  };

  const play = async (isCorrect) => {
    try {
      const snd = isCorrect ? correctRef.current : wrongRef.current;
      if (!snd) return;
      await snd.setStatusAsync({ volume: 1.0, isMuted: false });
      await snd.replayAsync();
    } catch (e) {
      console.log("EKB play error ❌", e);
    }
  };

  const onSelect = (label) => {
    if (gameOverRef.current || showResult) return;
    if (pressedRef.current.has(label)) return; // double-tap guard
    pressedRef.current.add(label);

    const isCorrect = correctItemsPool.includes(label);
    setSelected((prev) => ({ ...prev, [label]: true }));
    setFeedback((prev) => ({ ...prev, [label]: isCorrect ? "ok" : "bad" }));

    if (isCorrect) {
      play(true);
      setScore((s) => {
        const next = Math.min(5, s + 1); // clamp to 5
        if (next === 5) {
          // All found -> end immediately with final score 'next'
          endGameNow(next);
        }
        return next;
      });
    } else {
      play(false);
      setLivesLeft((l) => {
        const nl = Math.max(0, l - 1);
        if (nl === 0) {
          // Out of lives -> end now (score will be read from state)
          endGameNow();
        }
        return nl;
      });
    }
  };

  const playAgain = () => resetRound();

  // ---------- Responsive tile sizing ----------
  const tileHeight = useMemo(() => {
    if (gridAreaH <= 0) return MIN_TILE_HEIGHT;
    const h = Math.floor((gridAreaH - TILE_GAP * NUM_ROWS) / NUM_ROWS);
    return Math.max(MIN_TILE_HEIGHT, h);
  }, [gridAreaH]);

  const tileFontSize = useMemo(
    () => Math.min(22, Math.max(17, Math.round(tileHeight * 0.2))),
    [tileHeight]
  );

  const renderItem = ({ item }) => {
    const fb = feedback[item];
    return (
      <Pressable
        onPress={() => onSelect(item)}
        style={({ pressed }) => [
          styles.tile,
          { minHeight: tileHeight },
          fb === "ok" && styles.correct,
          fb === "bad" && styles.wrong,
          pressed && { opacity: 0.96 },
        ]}
        disabled={!!selected[item] || showResult || gameOverRef.current}
        accessibilityRole="button"
        accessibilityLabel={`Item ${item}`}
        android_ripple={{ color: "rgba(0,0,0,0.06)" }}
        hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
      >
        <Text
          style={[styles.tileText, { fontSize: tileFontSize }, font500]}
          numberOfLines={2}
        >
          {item}
        </Text>
      </Pressable>
    );
  };

  // ---------------- Render ----------------
  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safeArea}>
      <LinearGradient colors={[BG_TOP, BG_BOTTOM]} style={styles.gradient}>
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
                onPress={goBackToTasks}
                style={({ pressed }) => [
                  styles.headerBack,
                  pressed && { opacity: 0.9 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Back to Tasks"
                android_ripple={{ color: "rgba(255,255,255,0.2)" }}
                hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
              >
                <MaterialIcons name="arrow-back" size={22} color={WHITE} />
              </Pressable>

              <Text style={[styles.headerTitle, font600]} numberOfLines={1}>
                Emergency Kit Builder
              </Text>

              <View style={styles.headerRight}>
                <View style={styles.chip}>
                  <MaterialIcons name="timer" size={16} color={WHITE} />
                  <Text style={[styles.chipTxt, font600]}>{timeLeft}s</Text>
                </View>
                <View style={[styles.chip, { marginTop: 6 }]}>
                  <MaterialIcons name="favorite" size={16} color={WHITE} />
                  <Text style={[styles.chipTxt, font600]}>
                    {livesLeft} {livesLeft === 1 ? "life" : "lives"}
                  </Text>
                </View>
              </View>
            </LinearGradient>
          </View>
        </View>

        {/* Prompt */}
        <View style={styles.prompt}>
          <Text style={[styles.promptTxt, font500]}>
            Select 5 items that will go into an emergency kit.
          </Text>
        </View>

        {/* Grid */}
        <View
          style={styles.gridArea}
          onLayout={(e) => setGridAreaH(e.nativeEvent.layout.height)}
        >
          <FlatList
            data={tiles}
            keyExtractor={(i, idx) => `${i}-${idx}`}
            numColumns={NUM_COLS}
            renderItem={renderItem}
            columnWrapperStyle={styles.row}
            contentContainerStyle={{
              paddingHorizontal: H_GUTTER,
              paddingBottom: 0,
            }}
            scrollEnabled={false}
            showsVerticalScrollIndicator={false}
          />
        </View>

        {/* Result modal */}
        <TaskResultModal
          visible={showResult}
          success={finalScore >= PASS_MARK} // use authoritative final
          score={finalScore} // 0..5
          onPlayAgain={playAgain}
          onBackToTasks={goBackToTasks}
          // NEW: badges payload for the modal to render
          badgeResult={badgeResult}
        />
      </LinearGradient>
    </SafeAreaView>
  );
}

// ---------------- Styles ----------------
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  gradient: { flex: 1 },

  // header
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
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  headerBack: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
    marginRight: 8,
  },
  headerTitle: { flex: 1, color: WHITE, fontSize: 20, lineHeight: 24 },
  headerRight: { alignItems: "flex-end", justifyContent: "center" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.18)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  chipTxt: { color: WHITE, fontSize: 13, marginLeft: 4 },

  // prompt
  prompt: {
    backgroundColor: PANEL,
    marginHorizontal: 10,
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  promptTxt: { color: TEAL_TEXT, fontSize: 16 },

  // grid area
  gridArea: { flex: 1, paddingBottom: 4 },

  // grid row & tile
  row: {
    justifyContent: "space-between",
    paddingHorizontal: 2,
    marginTop: TILE_GAP,
  },
  tile: {
    flex: 1,
    backgroundColor: WHITE,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 6,
    shadowColor: "#00000022",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 5,
    elevation: 3,
  },
  tileText: { color: "#222", textAlign: "center" },
  correct: { borderWidth: 2, borderColor: GREEN, backgroundColor: "#EAF6EC" },
  wrong: { borderWidth: 2, borderColor: RED, backgroundColor: "#FBEAEA" },
});
