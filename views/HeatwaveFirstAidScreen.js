// views/HeatwaveFirstAidScreen.js
// Heatwave First Aid (True/False).
// Adds completion stamping via setTaskComplete("HeatwaveFirstAid") when passed,
// and fixes the outline so it only appears on the tapped True/False button.

import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  Animated,
  BackHandler,
  ScrollView,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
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
import { Audio } from "expo-av";

// NEW: completion stamp API (your file lives in /store)
import { setTaskComplete } from "../store/completionStore";

// ✅ NEW: badges engine (award task badge + collect derived)
import { awardForTask, getBadgeMeta } from "../store/badgeStore";

// Brand palette
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A22";
const GREEN = "#2E7D32";
const RED = "#B93A2F";

// sfx
const sfxCorrect = require("../assets/sounds/correct.mp3");
const sfxWrong = require("../assets/sounds/wrong.mp3");

// game constants
const PER_Q_TIME = 10;
const START_LIVES = 3;
const TOTAL_QUESTIONS = 7;
// Use same pass rule as your modal (success shown for >=5)
const PASS_MARK = 5;

// ✅ This task’s badge id (matches data/badges.js)
const TASK_BADGE_ID = "heatwave_helper";

const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);

const STATEMENT_POOL = [
  {
    text: "Move a heatstroke patient to a cool, shaded area immediately.",
    answer: true,
  },
  {
    text: "Give ice-cold water quickly to someone with heat exhaustion.",
    answer: false,
  },
  {
    text: "Loosen or remove extra clothing on an overheated person.",
    answer: true,
  },
  {
    text: "If the person stops sweating and seems confused, call emergency services.",
    answer: true,
  },
  {
    text: "Rubbing alcohol on the skin is recommended to cool someone quickly.",
    answer: false,
  },
  {
    text: "Cool packs or wet cloths on neck, armpits, and groin can help.",
    answer: true,
  },
  {
    text: "If the person is unconscious, try to give them water.",
    answer: false,
  },
  {
    text: "Spraying with cool water and fanning can reduce body temperature.",
    answer: true,
  },
  { text: "Dark, tight clothing is ideal in extreme heat.", answer: false },
  {
    text: "Caffeine and energy drinks help rehydrate during heat illness.",
    answer: false,
  },
  {
    text: "Electrolyte solutions or oral rehydration salts can be useful.",
    answer: true,
  },
  {
    text: "Stop activity and rest at the first signs of heat illness.",
    answer: true,
  },
  {
    text: "Put the person in an ice bath without monitoring if they feel hot.",
    answer: false,
  },
  {
    text: "Check breathing and responsiveness; be ready for CPR if needed.",
    answer: true,
  },
  {
    text: "If symptoms persist or worsen after cooling, seek medical care.",
    answer: true,
  },
];

export default function HeatwaveFirstAidScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  // ---------- session state ----------
  const [items, setItems] = useState([]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0); // correct only
  const [lives, setLives] = useState(START_LIVES);
  const [timeLeft, setTimeLeft] = useState(PER_Q_TIME);
  const [showResult, setShowResult] = useState(false);
  const [lock, setLock] = useState(false);
  const [feedback, setFeedback] = useState(null); // "ok" | "bad" | null

  // ✅ NEW: badge payload for TaskResultModal
  // shape: { task: { id, isNew, meta }, derivedFresh: [meta, ...] } | null
  const [badgeResult, setBadgeResult] = useState(null);

  // BUGFIX: track which button was tapped so the white outline appears only there
  // null | true | false
  const [lastTap, setLastTap] = useState(null);

  // ---------- guards/refs ----------
  const timerRef = useRef(null);
  const aliveRef = useRef(true);
  const gameOverRef = useRef(false);
  const stampedRef = useRef(false); // prevent double-completion stamp
  const idxRef = useRef(0); // always-current index for timer callbacks
  useEffect(() => {
    idxRef.current = idx;
  }, [idx]);

  // ---------- progress animation ----------
  const qProgress = useRef(new Animated.Value(0)).current;
  const animateProgressTo = (ratio) => {
    Animated.timing(qProgress, {
      toValue: ratio,
      duration: 350,
      useNativeDriver: false,
    }).start();
  };

  // ---------- button pulse ----------
  const pulseTrue = useRef(new Animated.Value(1)).current;
  const pulseFalse = useRef(new Animated.Value(1)).current;
  const pulse = (v) => {
    Animated.sequence([
      Animated.timing(v, {
        toValue: 1.06,
        duration: 110,
        useNativeDriver: true,
      }),
      Animated.timing(v, {
        toValue: 1.0,
        duration: 110,
        useNativeDriver: true,
      }),
    ]).start();
  };

  // ---------- sounds ----------
  const correctRef = useRef(null);
  const wrongRef = useRef(null);
  const play = async (ok) => {
    try {
      const snd = ok ? correctRef.current : wrongRef.current;
      if (!snd) return;
      await snd.replayAsync();
    } catch {}
  };

  // preload sounds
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
        await c.loadAsync(sfxCorrect);
        await w.loadAsync(sfxWrong);
        if (!mounted) {
          c.unloadAsync();
          w.unloadAsync();
          return;
        }
        correctRef.current = c;
        wrongRef.current = w;
      } catch {}
    })();
    return () => {
      mounted = false;
      correctRef.current?.unloadAsync?.();
      wrongRef.current?.unloadAsync?.();
    };
  }, []);

  // ---------- lifecycle & back button ----------
  useFocusEffect(
    React.useCallback(() => {
      aliveRef.current = true;
      gameOverRef.current = false;
      const onBack = () => {
        aliveRef.current = false;
        gameOverRef.current = true;
        clearTimer();
        setShowResult(false);
        navigation.navigate("Tasks");
        return true;
      };
      const sub = BackHandler.addEventListener("hardwareBackPress", onBack);
      return () => {
        sub.remove();
        aliveRef.current = false;
        gameOverRef.current = true;
        clearTimer();
        setShowResult(false);
      };
    }, [navigation])
  );

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  /**
   * stampIfPassed(finalScore)
   * If final score meets PASS_MARK, stamp the task as complete (once).
   * Also award the task badge & collect any newly unlocked generic badges.
   */
  const stampIfPassed = async (finalScore) => {
    if (finalScore >= PASS_MARK && !stampedRef.current) {
      stampedRef.current = true;
      try {
        await setTaskComplete("HeatwaveFirstAid"); // <<< STAMP HERE
      } catch (e) {
        // non-fatal
      }

      // ✅ Prime modal with task badge meta so it always renders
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
        // swallow; UI still shows task badge via prime above
      }
    }
  };

  /**
   * endGameNow(finalScoreOverride?)
   * Ends the session, stamps completion if passed, shows the result modal.
   * Accepts optional finalScoreOverride for accurate stamping on last tap.
   */
  const endGameNow = (finalScoreOverride) => {
    if (gameOverRef.current) return;
    gameOverRef.current = true;
    clearTimer();

    const finalScore =
      typeof finalScoreOverride === "number" ? finalScoreOverride : score;

    stampIfPassed(finalScore);
    setShowResult(true);
  };

  // ---------- Start session ----------
  const startSession = () => {
    const picked = shuffle(STATEMENT_POOL).slice(0, TOTAL_QUESTIONS);
    gameOverRef.current = false;
    stampedRef.current = false;

    setItems(picked);
    setIdx(0);
    setScore(0);
    setLives(START_LIVES);
    setShowResult(false);
    setFeedback(null);
    setLastTap(null); // BUGFIX: clear previous tap outline
    setLock(false);
    setTimeLeft(PER_Q_TIME);

    // ✅ reset badges payload for the new run
    setBadgeResult(null);

    qProgress.setValue(0);
    animateProgressTo(1 / TOTAL_QUESTIONS);

    // Start timer after items are ready
    setTimeout(() => startQuestionTimer(), 0);
  };

  useEffect(() => {
    startSession();
  }, []);

  const startQuestionTimer = () => {
    clearTimer();
    setTimeLeft(PER_Q_TIME);
    timerRef.current = setInterval(() => {
      if (!aliveRef.current || gameOverRef.current) return;
      setTimeLeft((t) => {
        if (t <= 1) {
          clearTimer();
          if (idxRef.current === TOTAL_QUESTIONS - 1) {
            // Last question timed out -> end now
            endGameNow();
          } else {
            // Timeout = skip (no life loss)
            setIdx((i) => i + 1);
            setFeedback(null);
            setLastTap(null); // BUGFIX: clear outline on next question
            setLock(false);
            setTimeLeft(PER_Q_TIME);
            startQuestionTimer();
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
  };

  // animate progress when index changes
  useEffect(() => {
    const ratio = (idx + 1) / (TOTAL_QUESTIONS || 1);
    animateProgressTo(ratio);
  }, [idx]);

  /**
   * advanceAfterAnswer(correct)
   * Moves to next question or ends game. Updates score/lives and timer.
   * When finishing on the last question, passes the true final score into endGameNow.
   */
  const advanceAfterAnswer = (correct) => {
    if (gameOverRef.current) return;

    if (correct) {
      setScore((s) => {
        const next = Math.min(TOTAL_QUESTIONS, s + 1);
        if (idxRef.current === TOTAL_QUESTIONS - 1) {
          endGameNow(next); // last question correct -> stamp with next
        } else {
          setIdx((i) => i + 1);
          setFeedback(null);
          setLastTap(null); // BUGFIX: clear outline
          setLock(false);
          setTimeLeft(PER_Q_TIME);
          startQuestionTimer();
        }
        return next;
      });
    } else {
      setLives((l) => {
        const nl = Math.max(0, l - 1);
        if (nl === 0 || idxRef.current === TOTAL_QUESTIONS - 1) {
          endGameNow(); // use current score
        } else {
          setIdx((i) => i + 1);
          setFeedback(null);
          setLastTap(null); // BUGFIX: clear outline
          setLock(false);
          setTimeLeft(PER_Q_TIME);
          startQuestionTimer();
        }
        return nl;
      });
    }
  };

  /**
   * onAnswer(value: boolean)
   * Handles a True/False tap:
   *  - locks input during feedback
   *  - plays SFX
   *  - shows outline only on the tapped button (BUGFIX via lastTap)
   *  - advances after a short delay
   */
  const onAnswer = (value) => {
    if (lock || showResult || gameOverRef.current) return;
    const cur = items[idxRef.current];
    if (!cur) return;

    const correct = cur.answer === value;

    setLock(true);
    setLastTap(value); // BUGFIX: remember which button was tapped
    setFeedback(correct ? "ok" : "bad");
    play(correct);

    // pulse the tapped button only
    const v = value ? pulseTrue : pulseFalse;
    v.setValue(1);
    pulse(v);

    clearTimer();
    setTimeout(() => advanceAfterAnswer(correct), 450);
  };

  const onBackToTasks = () => {
    aliveRef.current = false;
    gameOverRef.current = true;
    clearTimer();
    setShowResult(false);
    navigation.navigate("Tasks");
  };

  // derived
  const progWidth = qProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });
  const cur = items[idx];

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
                onPress={onBackToTasks}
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
                Heatwave First Aid
              </Text>

              <View style={styles.headerRight}>
                <View style={styles.chip}>
                  <MaterialIcons name="timer" size={16} color={WHITE} />
                  <Text style={[styles.chipTxt, font600]}>{timeLeft}s</Text>
                </View>
                <View style={[styles.chip, { marginTop: 6 }]}>
                  <Text style={[styles.chipTxt, font600]}>
                    {Math.max(0, lives)}{" "}
                    {Math.max(0, lives) === 1 ? "life" : "lives"}
                  </Text>
                </View>
              </View>
            </LinearGradient>
          </View>
        </View>

        {/* Instruction card */}
        <View style={styles.prompt}>
          <Text style={[styles.promptTxt, font500]}>
            Choose True/False. If time runs out, we move on.
          </Text>
        </View>

        {/* Progress bar */}
        <View
          style={styles.progressTrack}
          accessible
          accessibilityLabel="Question progress"
        >
          <Animated.View style={[styles.progressFill, { width: progWidth }]} />
        </View>

        {/* Content */}
        {cur && (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingHorizontal: 12,
              paddingBottom: Math.max(28, insets.bottom + 20),
              paddingTop: 14,
            }}
            showsVerticalScrollIndicator={false}
          >
            {/* Statement card */}
            <View
              style={styles.statementCard}
              accessible
              accessibilityLabel={`Statement ${idx + 1} of ${TOTAL_QUESTIONS}`}
            >
              <Text style={[styles.statementTxt, font600]}>{cur.text}</Text>
              <Text style={[styles.counterTxt, font500]}>
                {idx + 1} / {TOTAL_QUESTIONS}
              </Text>
            </View>

            {/* Answer buttons */}
            <View
              style={styles.btnArea}
              accessible
              accessibilityLabel="Answer True or False"
            >
              <Animated.View style={{ transform: [{ scale: pulseTrue }] }}>
                <Pressable
                  onPress={() => onAnswer(true)}
                  disabled={lock}
                  style={({ pressed }) => [
                    styles.answerBtn,
                    styles.trueBtn,
                    // BUGFIX: show outline only when this was the tapped button
                    lastTap === true && styles.selectedOutline,
                    pressed && { opacity: 0.96 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="True"
                  android_ripple={{ color: "rgba(255,255,255,0.2)" }}
                  hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                >
                  <MaterialIcons name="thumb-up" size={18} color={WHITE} />
                  <Text style={[styles.answerTxt, font600]}>True</Text>
                </Pressable>
              </Animated.View>

              <Animated.View style={{ transform: [{ scale: pulseFalse }] }}>
                <Pressable
                  onPress={() => onAnswer(false)}
                  disabled={lock}
                  style={({ pressed }) => [
                    styles.answerBtn,
                    styles.falseBtn,
                    // BUGFIX: show outline only when this was the tapped button
                    lastTap === false && styles.selectedOutline,
                    pressed && { opacity: 0.96 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="False"
                  android_ripple={{ color: "rgba(255,255,255,0.2)" }}
                  hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                >
                  <MaterialIcons name="thumb-down" size={18} color={WHITE} />
                  <Text style={[styles.answerTxt, font600]}>False</Text>
                </Pressable>
              </Animated.View>
            </View>

            {/* Quick feedback line (only for taps) */}
            {feedback && (
              <View
                style={styles.feedbackWrap}
                accessible
                accessibilityRole="text"
                accessibilityLabel={feedback === "ok" ? "Correct" : "Incorrect"}
              >
                <MaterialIcons
                  name={feedback === "ok" ? "check-circle" : "cancel"}
                  size={18}
                  color={feedback === "ok" ? GREEN : RED}
                />
                <Text
                  style={[
                    styles.feedbackTxt,
                    font600,
                    { color: feedback === "ok" ? GREEN : RED },
                  ]}
                >
                  {feedback === "ok" ? "Correct" : "Incorrect"}
                </Text>
              </View>
            )}
          </ScrollView>
        )}

        {/* result modal */}
        <TaskResultModal
          visible={showResult}
          success={score >= PASS_MARK}
          score={Math.min(score, TOTAL_QUESTIONS)} // clamp for safety
          total={TOTAL_QUESTIONS}
          onPlayAgain={startSession}
          onBackToTasks={onBackToTasks}
          // ✅ badges for this run
          badgeResult={badgeResult}
        />
      </LinearGradient>
    </SafeAreaView>
  );
}

const BTN_H = 56;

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
  chipTxt: { color: WHITE, fontSize: 13, marginLeft: 4 },

  prompt: {
    backgroundColor: PANEL,
    marginHorizontal: 12,
    marginTop: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  promptTxt: { color: TEAL_TEXT, fontSize: 14 },

  progressTrack: {
    height: 8,
    marginTop: 12,
    marginHorizontal: 12,
    borderRadius: 5,
    backgroundColor: "rgba(255,255,255,0.22)",
    overflow: "hidden",
  },
  progressFill: { height: "100%", backgroundColor: ORANGE, borderRadius: 5 },

  statementCard: {
    backgroundColor: WHITE,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 18,
    marginTop: 16,
    shadowColor: "#00000022",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  statementTxt: { fontSize: 20, lineHeight: 28, color: "#0D0D0D" },
  counterTxt: { marginTop: 8, fontSize: 12, color: TEAL_TEXT, opacity: 0.9 },

  btnArea: { marginTop: 16, gap: 12 },
  answerBtn: {
    height: BTN_H,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  trueBtn: { backgroundColor: GREEN },
  falseBtn: { backgroundColor: RED },
  answerTxt: { color: WHITE, fontSize: 16 },

  feedbackWrap: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: WHITE,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    elevation: 2,
    shadowColor: "#00000016",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
  },
  feedbackTxt: { fontSize: 13 },

  // BUGFIX: single outline style; applied only to the tapped button via lastTap state
  selectedOutline: { borderWidth: 2, borderColor: WHITE },
});
