// views/ShelterDecisionQuizScreen.js
// Shelter vs Evacuate quiz.
// Adds completion stamp when the player PASSES (score >= PASS_MARK).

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
  useWindowDimensions,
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
import { Audio } from "expo-av";

// NEW: completion storage lives in /store
import { setTaskComplete } from "../store/completionStore";

// ✅ NEW: badges engine
import { awardForTask, getBadgeMeta } from "../store/badgeStore";
// ✅ Task badge id for this screen (matches data/badges.js)
const TASK_BADGE_ID = "shelter_sensei";

// Palette
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A2F";
const GREEN = "#2E7D32";
const RED = "#B93A2F";

// SFX
const sfxCorrect = require("../assets/sounds/correct.mp3");
const sfxWrong = require("../assets/sounds/wrong.mp3");

// Helpers
const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);

const PER_QUESTION_TIME = 10;
const TOTAL_SCENARIOS = 5;
const PASS_MARK = 4; // must match success condition in TaskResultModal

// Scenarios
const SCENARIOS = [
  {
    text: "Hazardous smog alert is in effect. Officials advise staying indoors with windows and doors shut.\n\nYour apartment has a room that seals well and a portable air purifier.",
    action: "shelter",
  },
  {
    text: "Overnight river flood is expected. Your block is low-lying and officials issued a voluntary evacuation.\n\nRoads are open now and water is forecast to rise overnight.",
    action: "evacuate",
  },
  {
    text: "Severe thunderstorm with frequent lightning begins while you’re in an open field.\n\nA hard-topped vehicle is within a minute’s reach.",
    action: "shelter",
  },
  {
    text: "Rapidly rising floodwater is entering the ground floor of your home.\n\nElectricity is still on, but the water level is increasing at the door.",
    action: "evacuate",
  },
  {
    text: "Extreme heat with rolling blackouts. A staffed cooling center two blocks away has power and water.\n\nYour apartment is 35°C/95°F inside.",
    action: "evacuate",
  },
  {
    text: "Flash-flood warning is active. You’re already on the 2nd floor of a sturdy building above street level.\n\nThe street outside is flowing with water.",
    action: "shelter",
  },
];

export default function ShelterDecisionQuizScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  // ---------- State ----------
  const [deck, setDeck] = useState([]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(PER_QUESTION_TIME);
  const [showResult, setShowResult] = useState(false);
  const [lock, setLock] = useState(false);
  const [feedback, setFeedback] = useState(null); // "correct" | "wrong" | null
  const [clicked, setClicked] = useState(null); // "shelter" | "evacuate" | null
  const total = deck.length || TOTAL_SCENARIOS;

  // ✅ NEW: badge payload for TaskResultModal
  // { task: { id, isNew, meta }, derivedFresh: [meta, ...] } | null
  const [badgeResult, setBadgeResult] = useState(null);

  // ---------- Refs/guards ----------
  const timerRef = useRef(null);
  const aliveRef = useRef(true);
  const gameOverRef = useRef(false);
  const stampedRef = useRef(false); // prevent double completion stamp
  const idxRef = useRef(0);
  useEffect(() => {
    idxRef.current = idx;
  }, [idx]);

  // ---------- Sounds ----------
  const correctRef = useRef(null);
  const wrongRef = useRef(null);
  const play = async (ok) => {
    try {
      const snd = ok ? correctRef.current : wrongRef.current;
      if (!snd) return;
      await snd.replayAsync();
    } catch {}
  };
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

  // ---------- Progress bar ----------
  const qProgress = useRef(new Animated.Value(0)).current;
  const animateQ = (ratio) => {
    Animated.timing(qProgress, {
      toValue: ratio,
      duration: 360,
      useNativeDriver: false,
    }).start();
  };
  useEffect(() => {
    if (!deck.length) return;
    animateQ((idx + 1) / deck.length);
  }, [idx, deck.length]);

  // ---------- Card reveal ----------
  const cardY = useRef(new Animated.Value(8)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const revealCard = () => {
    cardY.setValue(8);
    cardOpacity.setValue(0);
    Animated.parallel([
      Animated.timing(cardY, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  };
  useEffect(() => {
    revealCard();
  }, [idx]);

  // ---------- Timers ----------
  const stopTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };
  const startTimer = () => {
    stopTimer();
    setTimeLeft(PER_QUESTION_TIME);
    timerRef.current = setInterval(() => {
      if (!aliveRef.current || gameOverRef.current) return;
      setTimeLeft((t) => {
        if (t <= 1) {
          stopTimer();
          // timeout — skip (no feedback)
          if (idxRef.current === total - 1) {
            endGameNow(); // end with current score
          } else {
            setIdx((i) => i + 1);
            setFeedback(null);
            setClicked(null);
            setLock(false);
            startTimer();
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
  };

  // ---------- Completion stamping ----------
  // Stamp once if finalScore >= PASS_MARK
  const stampIfPassed = async (finalScore) => {
    if (finalScore >= PASS_MARK && !stampedRef.current) {
      stampedRef.current = true;
      try {
        await setTaskComplete("ShelterDecisionQuiz"); // <<< STAMP HERE
      } catch (e) {
        // ignore storage errors
      }
    }
  };

  // Ends the game, stops timers, and shows modal. Optionally pass a final score
  // (useful when the last answer increments score right before ending).
  const endGameNow = (finalScoreOverride) => {
    if (gameOverRef.current) return;
    gameOverRef.current = true;
    stopTimer();

    const finalScore =
      typeof finalScoreOverride === "number" ? finalScoreOverride : score;

    stampIfPassed(finalScore);

    // ✅ If passed, wire badges (prime then award)
    if (finalScore >= PASS_MARK) {
      // Prime with safe meta so the modal always has readable content
      setBadgeResult({
        task: {
          id: TASK_BADGE_ID,
          isNew: false,
          meta: getBadgeMeta(TASK_BADGE_ID),
        },
        derivedFresh: [],
      });

      // Award task badge + compute any derived badges
      (async () => {
        try {
          const payload = await awardForTask(TASK_BADGE_ID);
          setBadgeResult({
            task: { ...payload.task, meta: getBadgeMeta(payload.task.id) },
            derivedFresh: payload.derivedFresh.map(getBadgeMeta),
          });
        } catch {
          // ignore — fallback already set
        }
      })();
    }

    setShowResult(true);
  };

  // ---------- Session ----------
  const startSession = () => {
    stopTimer();
    aliveRef.current = true;
    gameOverRef.current = false;
    setShowResult(false);
    stampedRef.current = false;
    setBadgeResult(null); // ✅ reset badges payload for a new run

    const picked = shuffle(SCENARIOS).slice(0, TOTAL_SCENARIOS);
    setDeck(picked);
    setIdx(0);
    idxRef.current = 0;
    setScore(0);
    setLock(false);
    setFeedback(null);
    setClicked(null);

    qProgress.setValue(0);
    animateQ(1 / TOTAL_SCENARIOS);
    startTimer();
  };

  // Lifecycle/back navigation + start the session on focus
  useFocusEffect(
    React.useCallback(() => {
      aliveRef.current = true;
      gameOverRef.current = false;

      const onBack = () => {
        aliveRef.current = false;
        gameOverRef.current = true;
        stopTimer();
        setShowResult(false);
        navigation.navigate("Tasks");
        return true;
      };
      const sub = BackHandler.addEventListener("hardwareBackPress", onBack);

      startSession();

      return () => {
        sub.remove();
        aliveRef.current = false;
        gameOverRef.current = true;
        stopTimer();
        setShowResult(false);
      };
    }, [navigation])
  );

  // ---------- Handle tap ----------
  const answerTapped = (choice) => {
    const cur = deck[idxRef.current];
    if (!cur || lock || showResult || gameOverRef.current) return;

    const wasCorrect = cur.action === choice;
    setClicked(choice);
    setLock(true);
    setFeedback(wasCorrect ? "correct" : "wrong");
    if (wasCorrect) {
      // If this is the last question, compute the *next* score and pass it into endGameNow
      setScore((s) => {
        const next = Math.min(total, s + 1);
        if (idxRef.current === total - 1) {
          play(true);
          endGameNow(next);
        }
        return next;
      });
      if (idxRef.current !== total - 1) play(true);
    } else {
      play(false);
    }

    stopTimer();
    setTimeout(() => {
      if (idxRef.current === total - 1) {
        // endGameNow already called for correct; if wrong, call now with current score
        if (!gameOverRef.current) endGameNow();
      } else {
        setIdx((i) => i + 1);
        setFeedback(null);
        setClicked(null);
        setLock(false);
        startTimer();
      }
    }, 650);
  };

  const goBackToTasks = () => {
    aliveRef.current = false;
    gameOverRef.current = true;
    stopTimer();
    setShowResult(false);
    navigation.navigate("Tasks");
  };

  // ---------- Derived ----------
  const qBarWidth = qProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });
  const cur = deck[idx];

  // Layout
  const CARD_W = Math.min(360, Math.max(250, width * 0.76));
  const CARD_H = Math.min(460, Math.max(250, height * 0.34)); // a bit shorter
  const pillColor = feedback === "correct" ? GREEN : RED;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safeArea}>
      <LinearGradient colors={[BG_TOP, BG_BOTTOM]} style={styles.gradient}>
        {/* Header */}
        <View style={styles.topBarWrap}>
          <LinearGradient
            colors={["#E0712D", "#D45E1B"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.topBar}
          >
            <Pressable
              onPress={goBackToTasks}
              style={({ pressed }) => [
                styles.topBack,
                pressed && { opacity: 0.9 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Back to Tasks"
              android_ripple={{ color: "rgba(255,255,255,0.2)" }}
              hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
            >
              <MaterialIcons name="arrow-back" size={22} color={WHITE} />
            </Pressable>

            <Text style={[styles.topTitle, font600]} numberOfLines={1}>
              Shelter or Evacuate
            </Text>

            <View style={styles.topRight}>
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

        {/* Prompt */}
        <View style={styles.prompt}>
          <Text style={[styles.promptTxt, font500]}>
            For each scenario, choose the safer immediate action.
          </Text>
          <View style={styles.legendRow}>
            <Text style={[styles.legendItem, font500]}>
              <Text style={{ fontWeight: "700" }}>Shelter in Place</Text> —
              safest indoor spot now.
            </Text>
            <Text style={[styles.legendItem, font500]}>
              <Text style={{ fontWeight: "700" }}>Evacuate</Text> — leave via a
              safer route/location.
            </Text>
          </View>
        </View>

        {/* Progress bar */}
        <View
          style={styles.progressTrack}
          accessible
          accessibilityLabel="Scenario progress"
        >
          <Animated.View style={[styles.progressFill, { width: qBarWidth }]} />
        </View>

        {/* Content */}
        {cur && (
          <View
            style={[
              styles.contentWrap,
              { paddingBottom: Math.max(20, insets.bottom + 12) },
            ]}
          >
            <View
              style={[styles.scenarioHeader, { width: CARD_W, marginTop: 10 }]}
            >
              <Text style={[styles.scenarioLabel, font600]}>Scenario</Text>
            </View>

            {/* Card */}
            <View
              style={[
                styles.cardShadowWrap,
                { width: CARD_W, height: CARD_H, marginTop: 6 },
              ]}
            >
              <Animated.View
                style={[
                  styles.flashCard,
                  {
                    height: "100%",
                    opacity: cardOpacity,
                    transform: [{ translateY: cardY }],
                  },
                ]}
                accessible
                accessibilityRole="summary"
                accessibilityLabel={`Scenario ${idx + 1}`}
              >
                <ScrollView
                  bounces={false}
                  showsVerticalScrollIndicator={false}
                  style={{ flex: 1 }}
                  contentContainerStyle={{ paddingVertical: 2 }}
                >
                  <Text style={[styles.cardText, font600]}>{cur.text}</Text>
                </ScrollView>
              </Animated.View>
            </View>

            {/* Buttons */}
            <View style={styles.rowButtons}>
              <Pressable
                onPress={() => answerTapped("shelter")}
                disabled={lock}
                style={({ pressed }) => [
                  styles.choiceBtn,
                  styles.btnShelter,
                  clicked === "shelter" && feedback && styles.clickedOutline,
                  pressed && { opacity: 0.96 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Shelter in Place"
                android_ripple={{ color: "rgba(255,255,255,0.25)" }}
                hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
              >
                <MaterialIcons name="home" size={18} color={WHITE} />
                <Text style={[styles.choiceTxt, font600]}>
                  Shelter in Place
                </Text>
              </Pressable>

              <Pressable
                onPress={() => answerTapped("evacuate")}
                disabled={lock}
                style={({ pressed }) => [
                  styles.choiceBtn,
                  styles.btnEvac,
                  clicked === "evacuate" && feedback && styles.clickedOutline,
                  pressed && { opacity: 0.96 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Evacuate"
                android_ripple={{ color: "rgba(255,255,255,0.25)" }}
                hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
              >
                <MaterialIcons name="directions-run" size={18} color={WHITE} />
                <Text style={[styles.choiceTxt, font600]}>Evacuate</Text>
              </Pressable>
            </View>

            {/* Feedback pill */}
            {feedback && (
              <View
                style={styles.feedbackWrap}
                accessible
                accessibilityRole="text"
                accessibilityLabel={
                  feedback === "correct" ? "Correct" : "Incorrect"
                }
              >
                <MaterialIcons
                  name={feedback === "correct" ? "check-circle" : "cancel"}
                  size={18}
                  color={feedback === "correct" ? GREEN : RED}
                />
                <Text
                  style={[
                    styles.feedbackTxt,
                    font600,
                    { color: feedback === "correct" ? GREEN : RED },
                  ]}
                >
                  {feedback === "correct" ? "Correct" : "Incorrect"}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Results */}
        <TaskResultModal
          visible={showResult}
          success={score >= PASS_MARK}
          score={Math.min(score, total)}
          total={total}
          onPlayAgain={() => startSession()}
          onBackToTasks={goBackToTasks}
          // ✅ badges for this run
          badgeResult={badgeResult}
        />
      </LinearGradient>
    </SafeAreaView>
  );
}

const BTN_H = 54;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  gradient: { flex: 1 },

  // Header
  topBarWrap: {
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
  topBar: {
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  topBack: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  topTitle: {
    flex: 1,
    color: WHITE,
    fontSize: 20,
    lineHeight: 24,
    marginLeft: 8,
  },
  topRight: { alignItems: "flex-end", justifyContent: "center" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.18)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  chipTxt: { color: WHITE, fontSize: 12, marginLeft: 4 },

  // Prompt
  prompt: {
    backgroundColor: PANEL,
    marginHorizontal: 12,
    marginTop: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  promptTxt: { color: TEAL_TEXT, fontSize: 15, lineHeight: 20 },
  legendRow: {
    marginTop: 6,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  legendItem: { color: TEAL_TEXT, fontSize: 13, lineHeight: 18 },

  // Progress
  progressTrack: {
    height: 8,
    marginTop: 10,
    marginHorizontal: 12,
    borderRadius: 5,
    backgroundColor: "rgba(255,255,255,0.22)",
    overflow: "hidden",
  },
  progressFill: { height: "100%", backgroundColor: ORANGE, borderRadius: 5 },

  // Content
  contentWrap: {
    flex: 1,
    alignItems: "center",
    paddingTop: 18,
    paddingHorizontal: 12,
  },

  scenarioHeader: { alignSelf: "center" },
  scenarioLabel: { color: WHITE, opacity: 0.9, fontSize: 13, marginLeft: 4 },

  // Card
  cardShadowWrap: {
    borderRadius: 24,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.22,
        shadowRadius: 9,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 5 },
    }),
  },
  flashCard: {
    backgroundColor: WHITE,
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 18,
    borderWidth: 2,
    borderColor: "#E7E7E7",
  },
  cardText: { fontSize: 18, lineHeight: 26, color: "#0D0D0D" },

  // Buttons
  rowButtons: {
    width: "100%",
    flexDirection: "row",
    gap: 12,
    marginTop: 14,
  },
  choiceBtn: {
    height: BTN_H,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    flex: 1,
  },
  choiceTxt: { color: WHITE, fontSize: 16 },
  btnEvac: { backgroundColor: ORANGE },
  btnShelter: { backgroundColor: GREEN },

  // White outline on the clicked button
  clickedOutline: { borderWidth: 2, borderColor: WHITE },

  // Feedback pill
  feedbackWrap: {
    marginTop: 10,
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
});
