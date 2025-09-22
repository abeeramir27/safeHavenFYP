// views/FloodHomePrepScreen.js
// "Pre-Flood Home Prep" ordering game.
// Adds setTaskComplete("FloodHomePrep") when the player achieves a perfect order.
// All original timing, checks, UI, and logic are preserved; comments explain each piece.

import React, { useRef, useState } from "react";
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
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import TaskResultModal from "../components/TaskResultModal";

// NEW: Completion stamp API — marks this task as complete in AsyncStorage
import { setTaskComplete } from "../store/completionStore";

// ✅ NEW: badges engine (meta lookup + award flow)
import { awardForTask, getBadgeMeta } from "../store/badgeStore";

// ---------------- Palette ----------------
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A22";
const GREEN = "#2E7D32";
const RED = "#B93A2F";

// The one true correct order
const CORRECT_SEQUENCE = [
  "Clear gutters and street drains",
  "Move valuables to upper floors",
  "Seal documents in waterproof bag",
  "Stack sandbags at doors/low vents",
  "Park car on higher ground",
];

// ---------------- Game / layout constants ----------------
const TOTAL_TIME = 40; // seconds for the round
const TOTAL_CHECKS = 3; // number of "Check Order" button presses allowed
const PASS_COUNT = 5; // must have all 5 in order to pass/stamp

// ✅ This task’s badge id (matches data/badges.js)
const TASK_BADGE_ID = "flood_ready";

// layout + behavior
const FOOTER_HEIGHT = 52;
const EXTRA_GAP_ABOVE = 24;
const FOOTER_SAFE_GAP = 20; // button sits a bit higher than the safe edge
const FEEDBACK_DURATION_MS = 1000; // red/green row feedback visible for 1s

export default function FloodHomePrepScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  // Fonts (kept from your original)
  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  // ---------------- State ----------------
  // Randomize the 5 items at mount
  const [items, setItems] = useState(
    [...CORRECT_SEQUENCE].sort(() => Math.random() - 0.5)
  );
  const [rowFeedback, setRowFeedback] = useState({}); // per-row "ok"/"bad" after a check
  const [checksLeft, setChecksLeft] = useState(TOTAL_CHECKS); // remaining "Check Order" presses
  const [timeLeft, setTimeLeft] = useState(TOTAL_TIME); // countdown (s)
  const [showResult, setShowResult] = useState(false); // show TaskResultModal
  const [score, setScore] = useState(0); // # of rows in correct position (0..5)

  // ✅ NEW: badge payload for TaskResultModal
  // shape: { task: { id, isNew, meta }, derivedFresh: [meta, ...] } | null
  const [badgeResult, setBadgeResult] = useState(null);

  // ---------------- Timers / guards ----------------
  const timerRef = useRef(null); // setInterval handle for the countdown
  const aliveRef = useRef(true); // whether screen is active/focused
  const feedbackClearRef = useRef(null); // timeout to clear row feedback
  const stampedRef = useRef(false); // avoid double-stamping completion

  // Handle lifecycle + the per-second timer (starts on focus; stops on blur/back)
  useFocusEffect(
    React.useCallback(() => {
      aliveRef.current = true;

      // Hardware back: stop timers, close modal, go back to Tasks
      const onHWBack = () => {
        clearInterval(timerRef.current);
        clearTimeout(feedbackClearRef.current);
        aliveRef.current = false;
        setShowResult(false);
        navigation.navigate("Tasks");
        return true;
      };
      const sub = BackHandler.addEventListener("hardwareBackPress", onHWBack);

      // Start the countdown
      clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        if (!aliveRef.current) return;
        setTimeLeft((s) => {
          if (s <= 1) {
            // Time is up: finalize immediately (compute score & show modal)
            clearInterval(timerRef.current);
            finalizeRound();
            return 0;
          }
          return s - 1;
        });
      }, 1000);

      return () => {
        sub.remove();
        clearInterval(timerRef.current);
        clearTimeout(feedbackClearRef.current);
        aliveRef.current = false;
        setShowResult(false);
      };
    }, [navigation])
  );

  // ---------------- Helpers ----------------

  /**
   * moveItem(index, direction)
   * Swaps an item with its neighbor (up: -1, down: +1) to reorder the list.
   * Clears row feedback so the user sees a fresh state on the next check.
   */
  const moveItem = (index, direction) => {
    const newItems = [...items];
    const target = index + direction;
    if (target < 0 || target >= newItems.length) return;
    [newItems[index], newItems[target]] = [newItems[target], newItems[index]];
    setItems(newItems);
    setRowFeedback({});
  };

  /**
   * computeScoreAndFeedback()
   * Compares the current list to CORRECT_SEQUENCE.
   * Returns { feedback: { [rowIndex]: "ok" | "bad" }, correct: number }
   */
  const computeScoreAndFeedback = () => {
    const feedback = {};
    let correct = 0;
    items.forEach((label, i) => {
      const ok = label === CORRECT_SEQUENCE[i];
      feedback[i] = ok ? "ok" : "bad";
      if (ok) correct++;
    });
    return { feedback, correct };
  };

  /**
   * stampIfPassed(finalCorrect)
   * If the player achieved a perfect order, mark this task complete once.
   * Also award the task badge & collect any newly unlocked generic badges.
   */
  const stampIfPassed = async (finalCorrect) => {
    if (finalCorrect === PASS_COUNT && !stampedRef.current) {
      stampedRef.current = true;
      try {
        await setTaskComplete("FloodHomePrep"); // <<< STAMP HERE
      } catch (e) {
        console.log("setTaskComplete failed", e);
      }

      // ✅ Prime the modal so the task badge appears immediately
      setBadgeResult({
        task: {
          id: TASK_BADGE_ID,
          isNew: false,
          meta: getBadgeMeta(TASK_BADGE_ID),
        },
        derivedFresh: [],
      });

      // ✅ Idempotent award + collect derived/generic badges for this run
      try {
        const payload = await awardForTask(TASK_BADGE_ID);
        setBadgeResult({
          task: { ...payload.task, meta: getBadgeMeta(payload.task.id) },
          derivedFresh: payload.derivedFresh.map(getBadgeMeta),
        });
      } catch (e) {
        console.log("awardForTask error", e);
      }
    }
  };

  /**
   * finalizeRound()
   * Called when time is up OR when checks run out.
   * Computes feedback + score, stamps completion if passed, and shows the result modal.
   */
  const finalizeRound = () => {
    const { feedback, correct } = computeScoreAndFeedback();
    setRowFeedback(feedback);
    setScore(correct);

    // Mark complete + badges if perfect
    stampIfPassed(correct); // fire-and-forget; no need to await before UI update

    setShowResult(true);
  };

  /**
   * checkOrder()
   * Consumes one check (unless you have none left).
   * Shows red/green row feedback for 1 second.
   * If perfect, ends immediately and stamps completion.
   * If not perfect and no checks remain, ends after a brief delay.
   */
  const checkOrder = () => {
    if (checksLeft <= 0 || showResult) return;

    const { feedback, correct } = computeScoreAndFeedback();
    setRowFeedback(feedback);
    setScore(correct);

    // Show row feedback briefly, then clear
    clearTimeout(feedbackClearRef.current);
    feedbackClearRef.current = setTimeout(
      () => setRowFeedback({}),
      FEEDBACK_DURATION_MS
    );

    // Perfect order -> end now and stamp
    if (correct === PASS_COUNT) {
      clearInterval(timerRef.current);
      stampIfPassed(correct);
      setShowResult(true);
      return;
    }

    // Otherwise, consume a check and decide if round should end
    const next = checksLeft - 1;
    setChecksLeft(next);

    if (next === 0) {
      clearInterval(timerRef.current);
      setTimeout(() => setShowResult(true), 200);
    }
  };

  /**
   * playAgain()
   * Resets the round: shuffles items, restores checks/time, clears feedback/modal.
   * Restarts the countdown timer while the screen is active.
   */
  const playAgain = () => {
    setItems([...CORRECT_SEQUENCE].sort(() => Math.random() - 0.5));
    setRowFeedback({});
    setChecksLeft(TOTAL_CHECKS);
    setTimeLeft(TOTAL_TIME);
    setScore(0);
    setShowResult(false);
    stampedRef.current = false; // allow stamping again on a fresh play
    clearTimeout(feedbackClearRef.current);

    // ✅ reset modal badge payload
    setBadgeResult(null);

    if (aliveRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        if (!aliveRef.current) return;
        setTimeLeft((s) => {
          if (s <= 1) {
            clearInterval(timerRef.current);
            finalizeRound();
            return 0;
          }
          return s - 1;
        });
      }, 1000);
    }
  };

  /**
   * goBackToTasks()
   * Cancels timers and returns to the Tasks screen (used by header back + modal).
   */
  const goBackToTasks = () => {
    clearInterval(timerRef.current);
    clearTimeout(feedbackClearRef.current);
    aliveRef.current = false;
    setShowResult(false);
    navigation.navigate("Tasks");
  };

  /**
   * renderRow()
   * Renders one reorderable row with Up/Down buttons and conditional feedback colors.
   */
  const renderRow = ({ item, index }) => {
    const fb = rowFeedback[index];
    return (
      <View
        style={[
          styles.card,
          fb === "ok" && styles.rowOk,
          fb === "bad" && styles.rowBad,
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={styles.indexBubble}>
            <Text style={[styles.indexTxt, font600]}>{index + 1}</Text>
          </View>
          <Text style={[styles.rowText, font600]} numberOfLines={3}>
            {item}
          </Text>
        </View>

        <View style={styles.cardActions}>
          <Pressable
            onPress={() => moveItem(index, -1)}
            disabled={index === 0}
            style={({ pressed }) => [
              styles.iconBtn,
              pressed && { opacity: 0.85 },
            ]}
            android_ripple={{ color: "rgba(0,0,0,0.06)" }}
            hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
          >
            <MaterialIcons
              name="arrow-upward"
              size={22}
              color={index === 0 ? "#B0B0B0" : ORANGE}
            />
          </Pressable>

          <Pressable
            onPress={() => moveItem(index, 1)}
            disabled={index === items.length - 1}
            style={({ pressed }) => [
              styles.iconBtn,
              pressed && { opacity: 0.85 },
            ]}
            android_ripple={{ color: "rgba(0,0,0,0.06)" }}
            hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
          >
            <MaterialIcons
              name="arrow-downward"
              size={22}
              color={index === items.length - 1 ? "#B0B0B0" : ORANGE}
            />
          </Pressable>
        </View>
      </View>
    );
  };

  // Footer/button vertical positioning
  const footerBottom = FOOTER_SAFE_GAP;
  const listBottomPadding = FOOTER_HEIGHT + FOOTER_SAFE_GAP + EXTRA_GAP_ABOVE;

  // ---------------- Render ----------------
  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <LinearGradient colors={[BG_TOP, BG_BOTTOM]} style={styles.gradient}>
        {/* Header: back + chips for time & checks */}
        <View style={styles.headerWrapper}>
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
              android_ripple={{ color: "rgba(255,255,255,0.2)" }}
              hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
            >
              <MaterialIcons name="arrow-back" size={22} color={WHITE} />
            </Pressable>

            <Text style={[styles.headerTitle, font600]} numberOfLines={1}>
              Flood Home Prep
            </Text>

            <View style={styles.headerRight}>
              <View style={styles.chip}>
                <MaterialIcons name="timer" size={16} color={WHITE} />
                <Text style={[styles.chipTxt, font600]}>{timeLeft}s</Text>
              </View>
              <View style={[styles.chip, { marginTop: 6 }]}>
                <Text style={[styles.chipTxt, font600]}>
                  {checksLeft} {checksLeft === 1 ? "check" : "checks"}
                </Text>
              </View>
            </View>
          </LinearGradient>
        </View>

        {/* Prompt / instructions */}
        <View style={styles.prompt}>
          <Text style={[styles.promptTxt, font500]}>
            Reorder the five actions into the correct sequence (1–5) before a
            flood. You have 3 checks and 40 seconds.
          </Text>
        </View>

        {/* List of reorderable rows */}
        <FlatList
          data={items}
          renderItem={renderRow}
          keyExtractor={(item, i) => `${i}-${item}`}
          contentContainerStyle={{
            paddingHorizontal: 12,
            paddingTop: 10,
            paddingBottom: listBottomPadding,
          }}
          showsVerticalScrollIndicator={false}
        />

        {/* Sticky footer with "Check Order" */}
        <View
          style={[
            styles.footerBar,
            { bottom: footerBottom, height: FOOTER_HEIGHT },
          ]}
          pointerEvents="box-none"
        >
          <Pressable
            onPress={checkOrder}
            disabled={checksLeft <= 0 || showResult}
            style={({ pressed }) => [
              styles.checkBtn,
              (checksLeft <= 0 || showResult) && { opacity: 0.5 },
              pressed && checksLeft > 0 && { opacity: 0.92 },
            ]}
            android_ripple={{ color: "rgba(255,255,255,0.22)" }}
            hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
          >
            <MaterialIcons name="check-circle" size={20} color={WHITE} />
            <Text style={[styles.checkTxt, font600]}>Check Order</Text>
          </Pressable>
        </View>

        {/* Result modal: success when all 5 are correct */}
        <TaskResultModal
          visible={showResult}
          success={score === PASS_COUNT}
          score={score}
          total={PASS_COUNT}
          onPlayAgain={playAgain}
          onBackToTasks={goBackToTasks}
          // ✅ badges for this run
          badgeResult={badgeResult}
        />
      </LinearGradient>
    </SafeAreaView>
  );
}

// ---------------- Styles ----------------
const CARD_MIN_HEIGHT = 88;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  gradient: { flex: 1 },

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
  headerBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  headerBack: {
    width: 36,
    height: 36,
    borderRadius: 18,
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
  chipTxt: { color: WHITE, fontSize: 12, marginLeft: 4 },

  prompt: {
    backgroundColor: PANEL,
    marginHorizontal: 12,
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  promptTxt: { color: TEAL_TEXT, fontSize: 15, lineHeight: 20 },

  card: {
    backgroundColor: WHITE,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
    minHeight: CARD_MIN_HEIGHT,
    // keep a constant border so feedback doesn't change layout
    borderWidth: 2,
    borderColor: "transparent",
    shadowColor: "#00000022",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 5,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 6,
  },
  indexBubble: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: ORANGE,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  indexTxt: { color: WHITE, fontSize: 14 },
  rowText: { flex: 1, color: "#0D0D0D", fontSize: 16, lineHeight: 22 },
  cardActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 6,
  },
  iconBtn: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8 },

  // Only change colors; do not change borderWidth to avoid layout jumps
  rowOk: { borderColor: GREEN, backgroundColor: "#EAF6EC" },
  rowBad: { borderColor: RED, backgroundColor: "#FBEAEA" },

  footerBar: {
    position: "absolute",
    left: 12,
    right: 12,
  },
  checkBtn: {
    height: FOOTER_HEIGHT,
    borderRadius: 12,
    backgroundColor: ORANGE,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    ...Platform.select({
      android: { elevation: 6 },
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.12,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
      },
    }),
  },
  checkTxt: { color: WHITE, fontSize: 16 },
});
