// views/QuizChallengeScreen.js
// Quiz Challenge mini-game with pass stamping to the Tasks progress store.
// This version adds setTaskComplete("QuizChallenge") when the user passes,
// and includes detailed comments explaining the flow.

import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  Platform,
  Animated,
  BackHandler,
} from "react-native";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import TaskResultModal from "../components/TaskResultModal";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import { Audio } from "expo-av";

// NEW: Completion stamp API — marks this task as complete in AsyncStorage
import { setTaskComplete } from "../store/completionStore";

// ✅ NEW: badge engine (same as EmergencyKitBuilder)
import { awardForTask, getBadgeMeta } from "../store/badgeStore";

// -------------------- SFX --------------------
const correctSfx = require("../assets/sounds/correct.mp3");
const wrongSfx = require("../assets/sounds/wrong.mp3");

// -------------------- Brand --------------------
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A22";
const GREEN = "#2E7D32";
const RED = "#B93A2F";

// -------------------- Game constants --------------------
// Total time per question (seconds)
const TOTAL_TIME = 15;
// Total questions per game
const TOTAL_QUESTIONS = 10;
// Score needed to pass (used for modal + stamping completion)
const PASS_MARK = 8;

// ✅ This task’s badge id (must exist in badgeStore meta)
const TASK_BADGE_ID = "risk_whiz";

// Lightweight array shuffle
const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);

// Large pool to randomly pick the 10 questions from
const fullQuestionPool = [
  {
    question: "What should you do during an earthquake?",
    options: [
      "Run outside immediately",
      "Stand under a doorway",
      "Drop, Cover, and Hold On",
      "Use the elevator to exit",
    ],
    correctAnswer: 2,
  },
  {
    question: "What is the safest place during a flood?",
    options: ["Basement", "Top floor", "Elevator", "Garage"],
    correctAnswer: 1,
  },
  {
    question: "What should you do when there's a fire?",
    options: [
      "Use the elevator",
      "Stop, drop and roll",
      "Run blindly",
      "Ignore it",
    ],
    correctAnswer: 1,
  },
  {
    question: "What is the emergency number in Pakistan?",
    options: ["999", "1122", "911", "100"],
    correctAnswer: 1,
  },
  {
    question: "What to do during a lightning storm?",
    options: [
      "Stand under a tree",
      "Stay near windows",
      "Unplug electronics",
      "Swim in open water",
    ],
    correctAnswer: 2,
  },
  {
    question: "What item is essential in an emergency kit?",
    options: ["TV", "Candle", "Flashlight", "Radioactive material"],
    correctAnswer: 2,
  },
  {
    question: "What's a safe place during a tornado?",
    options: ["Top floor", "Basement", "Car", "Near a window"],
    correctAnswer: 1,
  },
  {
    question: "How often should you check fire alarms?",
    options: ["Never", "Every 10 years", "Monthly", "Only when moving in"],
    correctAnswer: 2,
  },
  {
    question: "What’s a sign of heatstroke?",
    options: ["Cold skin", "Confusion", "Slow pulse", "Normal body temp"],
    correctAnswer: 1,
  },
  {
    question: "What to do when someone is unconscious?",
    options: [
      "Ignore them",
      "Shake them violently",
      "Check pulse and breathing",
      "Run away",
    ],
    correctAnswer: 2,
  },
  {
    question: "Best way to purify water in emergencies?",
    options: ["Add salt", "Boil it", "Shake it", "Add vinegar"],
    correctAnswer: 1,
  },
  {
    question: "During heavy smog, what should you do?",
    options: [
      "Exercise outside",
      "Wear N95 mask",
      "Open windows",
      "Drive fast",
    ],
    correctAnswer: 1,
  },
  {
    question: "If there's gas leak smell, do you?",
    options: [
      "Light a match",
      "Use phone near it",
      "Evacuate and call emergency",
      "Ignore it",
    ],
    correctAnswer: 2,
  },
  {
    question: "What is a go-bag?",
    options: ["School backpack", "Gym bag", "Emergency supply bag", "Gift bag"],
    correctAnswer: 2,
  },
  {
    question: "What does a tsunami warning mean?",
    options: ["All clear", "High tide", "Run to the beach", "Evacuate inland"],
    correctAnswer: 3,
  },
  {
    question: "Which app helps in emergencies?",
    options: ["Instagram", "Google Maps", "Safe Haven", "Netflix"],
    correctAnswer: 2,
  },
  {
    question: "What should you do in a landslide?",
    options: ["Run uphill", "Stay inside", "Drive toward it", "Evacuate area"],
    correctAnswer: 3,
  },
  {
    question: "How to stay informed during disasters?",
    options: ["Rumors", "Radio and alerts", "Facebook posts", "Guessing"],
    correctAnswer: 1,
  },
  {
    question: "What to avoid after earthquake?",
    options: [
      "Helping others",
      "Checking damage",
      "Downed power lines",
      "Calling family",
    ],
    correctAnswer: 2,
  },
  {
    question: "Most important aftershocks precaution?",
    options: [
      "Run around",
      "Stay alert & safe zones",
      "Sleep outdoors",
      "Forget it happened",
    ],
    correctAnswer: 1,
  },
];

export default function QuizChallengeScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  // Fonts (optional quality-of-life — use Inter if available)
  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;

  // -------------------- Game state --------------------
  const [questions, setQuestions] = useState([]); // set of 10 questions built at start
  const [idx, setIdx] = useState(0); // current question index
  const [timeLeft, setTimeLeft] = useState(TOTAL_TIME); // countdown per question
  const [selected, setSelected] = useState(null); // which option was tapped
  const [score, setScore] = useState(0); // number correct so far
  const [showResult, setShowResult] = useState(false); // show TaskResultModal

  // ✅ NEW: badge payload for the modal
  // shape: { task: { id, isNew, meta }, derivedFresh: [meta, ...] } | null
  const [badgeResult, setBadgeResult] = useState(null);

  // -------------------- Refs (mutable flags across renders) --------------------
  const correctRef = useRef(null); // loaded sound objects (correct)
  const wrongRef = useRef(null); // loaded sound objects (wrong)
  const timerRef = useRef(null); // setInterval id
  const aliveRef = useRef(true); // screen focus/alive
  const gameOverRef = useRef(false); // prevents scoring after end
  const stampedRef = useRef(false); // prevents double setTaskComplete

  // Progress bar for "question x / total"
  const qProgress = useRef(new Animated.Value(0)).current;

  // -------------------- SFX Preload --------------------
  // Preload sounds once. Also config to allow playback in silent mode (iOS).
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
        await c.loadAsync(correctSfx);
        await w.loadAsync(wrongSfx);
        if (!mounted) {
          c.unloadAsync();
          w.unloadAsync();
          return;
        }
        correctRef.current = c;
        wrongRef.current = w;
      } catch (e) {
        console.log("SFX preload error:", e);
      }
    })();
    return () => {
      mounted = false;
      correctRef.current?.unloadAsync?.();
      wrongRef.current?.unloadAsync?.();
    };
  }, []);

  // Play tap feedback — correct or wrong based on boolean
  const playTapSfx = async (ok) => {
    try {
      const snd = ok ? correctRef.current : wrongRef.current;
      if (!snd) return;
      await snd.replayAsync();
    } catch {
      /* ignore audio errors */
    }
  };

  // -------------------- Game setup --------------------
  // Build a fresh game (10 questions, shuffled options with tracked correct index).
  useEffect(() => {
    startNewGame();
  }, []);

  const startNewGame = () => {
    // Pick exactly 10 from the pool and re-map correct indices after shuffling options
    const picked = shuffle(fullQuestionPool)
      .slice(0, TOTAL_QUESTIONS)
      .map((q) => {
        const shuffled = shuffle(q.options);
        const correctIndex = shuffled.indexOf(q.options[q.correctAnswer]);
        return {
          question: q.question,
          options: shuffled,
          correct: correctIndex,
        };
      });

    // Reset guards & timers
    clearInterval(timerRef.current);
    gameOverRef.current = false;
    stampedRef.current = false;

    // Reset UI state
    setQuestions(picked);
    setIdx(0);
    setTimeLeft(TOTAL_TIME);
    setSelected(null);
    setScore(0);
    setShowResult(false);

    // ✅ reset badges section
    setBadgeResult(null);

    // Progress bar starts at "1 / TOTAL"
    qProgress.setValue(1 / TOTAL_QUESTIONS);
  };

  // -------------------- Per-question timer --------------------
  // Starts when questions are ready and stops on advance/end.
  useEffect(() => {
    const ready = questions.length === TOTAL_QUESTIONS && !showResult;
    if (!ready) return;

    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      if (!aliveRef.current || gameOverRef.current) return;
      setTimeLeft((s) => {
        if (s <= 1) {
          // Time up: treat as wrong and advance
          clearInterval(timerRef.current);
          advance(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [idx, showResult, questions.length]);

  // Animate the visual progress bar when index changes
  useEffect(() => {
    if (questions.length !== TOTAL_QUESTIONS) return;
    const nextRatio = (idx + 1) / TOTAL_QUESTIONS;
    Animated.timing(qProgress, {
      toValue: nextRatio,
      duration: 420,
      useNativeDriver: false,
    }).start();
  }, [idx, questions.length]);

  // -------------------- Navigation / lifecycle guards --------------------
  // Handle Android hardware back: stop timers, end game, and navigate safely.
  useFocusEffect(
    React.useCallback(() => {
      aliveRef.current = true;
      const handleBack = () => {
        clearInterval(timerRef.current);
        aliveRef.current = false;
        gameOverRef.current = true;
        setShowResult(false);
        navigation.navigate("Tasks");
        return true;
      };
      const sub = BackHandler.addEventListener("hardwareBackPress", handleBack);
      return () => {
        clearInterval(timerRef.current);
        aliveRef.current = false;
        gameOverRef.current = true;
        setShowResult(false);
        sub.remove();
      };
    }, [navigation])
  );

  const goBackToTasks = () => {
    clearInterval(timerRef.current);
    aliveRef.current = false;
    gameOverRef.current = true;
    setShowResult(false);
    navigation.navigate("Tasks");
  };

  // -------------------- Badges: stamping + derived unlocks --------------------
  const stampAndAward = async (finalScore) => {
    if (finalScore < PASS_MARK || stampedRef.current) return;
    stampedRef.current = true;

    // 1) Stamp task completion
    try {
      await setTaskComplete("QuizChallenge");
    } catch (e) {
      console.log("setTaskComplete failed", e);
    }

    // 2) Prime modal so the task badge is immediately visible
    setBadgeResult({
      task: {
        id: TASK_BADGE_ID,
        isNew: false,
        meta: getBadgeMeta(TASK_BADGE_ID),
      },
      derivedFresh: [],
    });

    // 3) Idempotent award + collect any generic badges unlocked this run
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

  // -------------------- Game flow helpers --------------------
  /**
   * endGameNow(finalScoreOverride?)
   * Called once when the quiz finishes. Figures out the final score,
   * stamps completion + badges if the user passed, then opens the result modal.
   */
  const endGameNow = async (finalScoreOverride) => {
    if (gameOverRef.current) return;
    gameOverRef.current = true;
    clearInterval(timerRef.current);

    // If we know what the last question outcome was, use that score.
    const finalScore =
      typeof finalScoreOverride === "number" ? finalScoreOverride : score;

    // ✅ completion + badges (idempotent)
    stampAndAward(finalScore);

    setShowResult(true);
  };

  /**
   * advance(wasCorrect)
   * Moves to the next question OR ends the game if this was the last one.
   * Updates score first so we can pass the accurate final score into endGameNow.
   */
  const advance = (wasCorrect) => {
    if (gameOverRef.current || questions.length !== TOTAL_QUESTIONS) return;

    // Compute what the score will be after this question resolves
    const nextScore = wasCorrect ? Math.min(TOTAL_QUESTIONS, score + 1) : score;

    setScore(nextScore);

    if (idx + 1 < TOTAL_QUESTIONS) {
      // More questions remain
      setIdx((i) => i + 1);
      setSelected(null);
      setTimeLeft(TOTAL_TIME);
    } else {
      // Last question -> finalize with the true final score
      endGameNow(nextScore);
    }
  };

  /**
   * onSelect(optionIndex)
   * Handles a tap on an answer option:
   *  - locks the selection so you can't multi-tap
   *  - plays correct/wrong sound
   *  - auto-advances after a short delay
   */
  const onSelect = (optionIndex) => {
    if (selected !== null || showResult || gameOverRef.current) return;
    const isCorrect = optionIndex === questions[idx].correct;
    setSelected(optionIndex);
    playTapSfx(isCorrect);
    setTimeout(() => advance(isCorrect), 850);
  };

  // -------------------- Render --------------------
  const total = TOTAL_QUESTIONS;
  const q = questions[idx];

  const qBarWidth = qProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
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
                Quiz Challenge
              </Text>

              <View style={styles.headerRight}>
                <View style={styles.chip}>
                  <MaterialIcons name="timer" size={16} color={WHITE} />
                  <Text style={styles.chipTxt}>{timeLeft}s</Text>
                </View>
                <View style={[styles.chip, { marginTop: 6 }]}>
                  <Text style={styles.chipTxt}>
                    {Math.min(idx + 1, total)}/{total}
                  </Text>
                </View>
              </View>
            </LinearGradient>
          </View>
        </View>

        {/* Instruction + progress */}
        <View style={styles.prompt}>
          <Text style={[styles.promptTxt, font500]}>
            Pick the correct answer.
          </Text>
        </View>
        <View
          style={styles.progressTrack}
          accessible
          accessibilityLabel="Question progress"
        >
          <Animated.View style={[styles.progressFill, { width: qBarWidth }]} />
        </View>

        {/* Question + options */}
        {q && (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingHorizontal: 12,
              paddingBottom: Math.max(28, insets.bottom + 20),
              paddingTop: 14,
            }}
            showsVerticalScrollIndicator={false}
          >
            <View
              style={styles.questionCard}
              accessible
              accessibilityLabel={`Question ${idx + 1}`}
            >
              <Text style={[styles.questionText, font600]}>{`Q ${idx + 1} — ${
                q.question
              }`}</Text>
            </View>

            <View style={styles.optionsWrap}>
              {q.options.map((opt, i) => {
                const isCorrect = selected !== null && i === q.correct;
                const isWrongPick = selected === i && i !== q.correct;
                return (
                  <Pressable
                    key={`${i}-${opt}`}
                    onPress={() => onSelect(i)}
                    style={({ pressed }) => [
                      styles.optionTile,
                      isCorrect && styles.correct,
                      isWrongPick && styles.wrong,
                      pressed && { opacity: 0.96 },
                    ]}
                    disabled={
                      selected !== null || showResult || gameOverRef.current
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Option: ${opt}`}
                    android_ripple={{ color: "rgba(0,0,0,0.06)" }}
                    hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                  >
                    <Text style={[styles.optionText, font500]}>{opt}</Text>
                  </Pressable>
                );
              })}
              <View style={{ height: 12 }} />
            </View>
          </ScrollView>
        )}

        {/* Result modal */}
        <TaskResultModal
          visible={showResult}
          success={score >= PASS_MARK} // keep your existing success rule
          score={Math.min(score, total)}
          total={total}
          onPlayAgain={startNewGame}
          onBackToTasks={goBackToTasks}
          // ✅ badges for this run
          badgeResult={badgeResult}
        />
      </LinearGradient>
    </SafeAreaView>
  );
}

// -------------------- Styles --------------------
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
    paddingHorizontal: 14,
    paddingVertical: 12,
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
  promptTxt: { color: TEAL_TEXT, fontSize: 16 },

  progressTrack: {
    height: 8,
    marginTop: 16,
    marginHorizontal: 12,
    borderRadius: 5,
    backgroundColor: "rgba(255,255,255,0.22)",
    overflow: "hidden",
  },
  progressFill: { height: "100%", backgroundColor: ORANGE, borderRadius: 5 },

  questionCard: {
    backgroundColor: WHITE,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 16,
    marginTop: 16,
    marginBottom: 8,
    shadowColor: "#00000022",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  questionText: { fontSize: 20, color: "#0D0D0D" },

  optionsWrap: { marginTop: 8 },
  optionTile: {
    backgroundColor: WHITE,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 18,
    marginTop: 14,
    alignItems: "flex-start",
    justifyContent: "center",
    minHeight: 64,
    shadowColor: "#00000022",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  optionText: { fontSize: 18, lineHeight: 26, color: "#222" },

  correct: { borderWidth: 2, borderColor: GREEN, backgroundColor: "#EAF6EC" },
  wrong: { borderWidth: 2, borderColor: RED, backgroundColor: "#FBEAEA" },
});
